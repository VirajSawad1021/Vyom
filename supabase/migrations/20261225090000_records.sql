-- A business's sales records, their history, and the team that keeps them.
-- Nobody reads or writes these tables directly: every step goes through the functions below, which follow the same rules
-- as src/lib/records.ts. The history only grows. The database refuses to change or delete a line of it.

create table public.team (
  member uuid primary key references auth.users on delete cascade,
  shop uuid not null references public.shops on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  role text not null check (role in ('manager', 'staff')),
  since timestamptz not null default now()
);
create index team_shop on public.team (shop);
create table public.invites (
  code text primary key check (code ~ '^[0-9a-f]{64}$'),
  shop uuid not null references public.shops on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  role text not null check (role in ('manager', 'staff')),
  ends timestamptz not null default now() + interval '7 days'
);
create index invites_shop on public.invites (shop);
create function public.sale_ok(s jsonb) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(s) = 'object' and (s ->> 'day') ~ '^20\d\d-\d\d-\d\d$' and char_length(s ->> 'item') between 1 and 80 and char_length(s ->> 'way') <= 40
    and jsonb_typeof(s -> 'units') = 'number' and (s ->> 'units')::numeric > 0 and (s ->> 'units')::numeric <= 100000
    and jsonb_typeof(s -> 'each') = 'number' and (s ->> 'each')::numeric between 0 and 9999999 and (s ->> 'each')::numeric % 1 = 0
    and s - array['day', 'item', 'way', 'units', 'each'] = '{}'::jsonb, false);
$$;
-- The photo a sale was read from, kept as proof next to it. Like the history, it can't be changed or taken away.
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  shop uuid not null references public.shops on delete cascade,
  mark text not null,
  photo text not null check (photo like 'data:image/jpeg;base64,/9j/%' and char_length(photo) <= 1400000),
  by uuid not null,
  at timestamptz not null default now(),
  unique (shop, mark)
);
create table public.records (
  id uuid primary key default gen_random_uuid(),
  shop uuid not null references public.shops on delete cascade,
  no integer not null,
  state text not null check (state in ('waiting', 'back', 'approved', 'removed')),
  sale jsonb not null check (public.sale_ok(sale)),
  wish jsonb,
  by uuid not null,
  name text not null,
  at timestamptz not null default now(),
  step integer not null default 1,
  bill uuid references public.bills,
  unique (shop, no)
);
create index records_state on public.records (shop, state, no);
create index records_bill on public.records (bill);
create table public.history (
  id bigint generated always as identity primary key,
  shop uuid not null references public.shops on delete cascade,
  entry uuid not null,
  no integer not null,
  by uuid not null,
  name text not null,
  what text not null,
  why text not null check (char_length(why) <= 200),
  before jsonb,
  after jsonb not null,
  at timestamptz not null default now()
);
create index history_shop on public.history (shop, id);
create index history_entry on public.history (entry, id);
create function public.history_fixed() returns trigger language plpgsql set search_path = '' as $$
begin
  -- Deleting the whole business is the one thing that takes its history along.
  if tg_op = 'DELETE' and not exists (select from public.shops where id = old.shop) then return old; end if;
  raise exception 'The history can not be changed.';
end $$;
create trigger history_fixed before update or delete on public.history for each row execute function public.history_fixed();
create trigger history_whole before truncate on public.history for each statement execute function public.history_fixed();

create trigger bills_fixed before update or delete on public.bills for each row execute function public.history_fixed();
create trigger bills_whole before truncate on public.bills for each statement execute function public.history_fixed();

alter table public.bills enable row level security;
alter table public.team enable row level security;
alter table public.invites enable row level security;
alter table public.records enable row level security;
alter table public.history enable row level security;
revoke all on public.team, public.invites, public.bills, public.records, public.history from anon, authenticated;

-- Who is asking, and for which business. No row means nobody.
create function public.me() returns table (id uuid, shop uuid, role text, name text) language sql stable security definer set search_path = '' as $$
  select t.member, t.shop, t.role, t.name from public.team t where t.member = auth.uid()
  union all select s.id, s.id, 'owner', 'Owner' from public.shops s where s.id = auth.uid();
$$;
create function public.refuse(status integer, message text) returns void language plpgsql set search_path = '' as $$
begin raise exception using errcode = 'PT' || status, message = message; end $$;
create function public.entry_json(r public.records) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'no', r.no, 'state', r.state, 'sale', r.sale, 'wish', r.wish, 'by', r."by", 'name', r.name, 'at', floor(extract(epoch from r.at) * 1000)::bigint, 'step', r.step, 'bill', r.bill);
$$;
create function public.snap(r public.records) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('state', r.state, 'sale', r.sale, 'wish', r.wish);
$$;

-- A new account gets its own business, or joins the one that invited it.
create or replace function public.new_shop() returns trigger language plpgsql security definer set search_path = '' as $$
declare i public.invites;
begin
  if new.raw_user_meta_data ? 'join' then
    delete from public.invites where code = encode(sha256(convert_to(new.raw_user_meta_data ->> 'join', 'UTF8')), 'hex') and ends > now() returning * into i;
    if i.code is null then raise exception 'That code does not work.'; end if;
    insert into public.team (member, shop, name, role) values (new.id, i.shop, i.name, i.role);
    return new;
  end if;
  insert into public.shops (id, name) values (new.id, left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'shop'), ''), 'My shop'), 60));
  return new;
end $$;
-- Tells someone joining whether their code works before they sign up. A code has 50 random bits and lasts a week.
create function public.invite_ok(code text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from public.invites i where i.code = encode(sha256(convert_to(invite_ok.code, 'UTF8')), 'hex') and i.ends > now());
$$;

-- How many sales count, how varied they are, and when that last changed.
create function public.book_info(shop uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('n', count(*), 'items', count(distinct r.sale ->> 'item'), 'ways', count(distinct r.sale ->> 'way'),
    'at', (select floor(extract(epoch from h.at) * 1000)::bigint from public.history h where h.shop = book_info.shop order by h.id desc limit 1))
  from public.records r where r.shop = book_info.shop and r.state = 'approved';
$$;
create function public.sales_of(shop uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(l.sale order by l.no), '[]'::jsonb) from (select r.sale, r.no from public.records r where r.shop = sales_of.shop and r.state = 'approved' order by r.no desc limit 50000) l;
$$;
create or replace function public.home() returns jsonb language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  select * into m from public.me();
  if m.id is null then return null; end if;
  -- A removed file can be brought back for ten minutes. After that it is gone.
  delete from public.files where owner = m.id and removed < now() - interval '10 minutes';
  return (select jsonb_build_object('id', m.id, 'role', m.role, 'name', m.name, 'shop', s.name, 'book', case when m.role <> 'staff' then public.book_info(m.shop) end,
    'files', coalesce((select jsonb_agg(public.file_info(f) order by f.added desc, f.id) from public.files f where f.owner = m.id and f.removed is null), '[]'::jsonb),
    'plan', (select p.plan from public.plans p where p.owner = m.id),
    'key', (select k.ending from public.ai_keys k where k.owner = m.id)) from public.shops s where s.id = m.shop);
end $$;

create function public.book_list(state text, before integer, page integer) returns jsonb language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare m record;
begin
  select * into m from public.me();
  if m.id is null then perform public.refuse(401, 'Sign in first.'); end if;
  return (with mine as materialized (select * from public.records r where r.shop = m.shop and (m.role <> 'staff' or r.by = m.id)),
    page_of as (select r.* from mine r where r.no < coalesce(book_list.before, 2147483647) and (book_list.state is null or r.state = book_list.state or (book_list.state = 'todo' and (r.state = 'waiting' or r.wish is not null))) order by r.no desc limit least(book_list.page, 100) + 1)
    select jsonb_build_object('entries', coalesce((select jsonb_agg(public.entry_json(p::public.records) order by p.no desc) from page_of p), '[]'::jsonb),
      'counts', jsonb_build_object('waiting', count(*) filter (where c.state = 'waiting'), 'back', count(*) filter (where c.state = 'back'), 'approved', count(*) filter (where c.state = 'approved'), 'removed', count(*) filter (where c.state = 'removed'), 'todo', count(*) filter (where c.state = 'waiting' or c.wish is not null))) from mine c);
end $$;

-- The sale a photo already belongs to. A removed sale gives its photo free again.
create function public.bill_seen(mark text) returns integer language sql stable security definer set search_path = '' as $$
  select min(r.no) from public.me() m join public.bills b on b.shop = m.shop and b.mark = bill_seen.mark join public.records r on r.bill = b.id where r.state <> 'removed';
$$;
create function public.bill_photo(bill uuid) returns text language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare m record; got text;
begin
  select * into m from public.me();
  select b.photo into got from public.bills b where b.id = bill_photo.bill and exists (select from public.records r where r.bill = b.id and r.shop = m.shop and (m.role <> 'staff' or r.by = m.id));
  if got is null then perform public.refuse(404, 'That photo is not here.'); end if;
  return got;
end $$;

create function public.book_add(sales jsonb, photo text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare m record; n integer; s jsonb; r public.records; made jsonb := '[]'::jsonb; print text := encode(sha256(convert_to(book_add.photo, 'UTF8')), 'hex'); proof uuid;
begin
  select * into m from public.me();
  if m.id is null then perform public.refuse(401, 'Sign in first.'); end if;
  if jsonb_typeof(sales) <> 'array' or jsonb_array_length(sales) not between 1 and 200 then perform public.refuse(400, 'Add 200 sales at a time at most.'); end if;
  -- One at a time for each business, so the numbers have no gaps and no doubles.
  perform 1 from public.shops where id = m.shop for update;
  if book_add.photo is not null then
    n := public.bill_seen(print);
    if n is not null then perform public.refuse(409, 'This photo was already added, as sale ' || n || '.'); end if;
    insert into public.bills (shop, mark, photo, by) values (m.shop, print, book_add.photo, m.id) on conflict do nothing;
    select b.id into proof from public.bills b where b.shop = m.shop and b.mark = print;
  end if;
  select coalesce(max(x.no), 0) into n from public.records x where x.shop = m.shop;
  for s in select value from jsonb_array_elements(sales) loop
    n := n + 1;
    -- The owner decides anyway, so what they add counts at once. The history still says who added it.
    insert into public.records (shop, no, state, sale, by, name, bill) values (m.shop, n, case when m.role = 'owner' then 'approved' else 'waiting' end, s, m.id, m.name, proof) returning * into r;
    insert into public.history (shop, entry, no, by, name, what, why, after) values (m.shop, r.id, r.no, m.id, m.name, 'add', case when proof is null then '' else 'It came with a bill photo' end, public.snap(r));
    made := made || jsonb_build_array(public.entry_json(r));
  end loop;
  return made;
end $$;

create function public.book_act(entries jsonb, what text, sale jsonb, why text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare m record; o jsonb; r public.records; was jsonb; judge boolean; reason text := left(btrim(coalesce(why, '')), 200); done jsonb := '[]'::jsonb;
begin
  select * into m from public.me();
  if m.id is null then perform public.refuse(401, 'Sign in first.'); end if;
  judge := m.role <> 'staff';
  if jsonb_typeof(entries) <> 'array' or jsonb_array_length(entries) not between 1 and 200 or what not in ('edit', 'approve', 'back', 'correct', 'remove', 'reopen') then perform public.refuse(400, 'That request could not be read.'); end if;
  if what in ('edit', 'correct') and (jsonb_array_length(entries) > 1 or not public.sale_ok(sale)) then perform public.refuse(400, 'That request could not be read.'); end if;
  for o in select value from jsonb_array_elements(entries) loop
    select * into r from public.records x where x.id = (o ->> 'id')::uuid and x.shop = m.shop and (judge or x.by = m.id) for update;
    if r.id is null then perform public.refuse(404, 'That sale is not here.'); end if;
    if r.step <> (o ->> 'step')::integer then perform public.refuse(409, 'Someone else changed this a moment ago. Look at it again first.'); end if;
    was := public.snap(r);
    if what = 'edit' then
      if r.state not in ('waiting', 'back') then perform public.refuse(409, 'This is already decided. Ask for a correction instead.'); end if;
      r.sale := sale; r.state := 'waiting';
    elsif what = 'approve' then
      if not judge then perform public.refuse(403, 'Only the owner or a manager can approve.'); end if;
      if m.role <> 'owner' and coalesce((r.wish ->> 'by')::uuid, r."by") = m.id then perform public.refuse(403, 'Someone else has to approve what you added.'); end if;
      if r.wish is not null then
        if jsonb_typeof(r.wish -> 'sale') = 'object' then r.sale := r.wish -> 'sale'; else r.state := 'removed'; end if;
        r.wish := null;
      elsif r.state = 'waiting' then r.state := 'approved';
      else perform public.refuse(409, 'There is nothing to approve here.'); end if;
    elsif what = 'back' then
      if not judge then perform public.refuse(403, 'Only the owner or a manager can send it back.'); end if;
      if reason = '' then perform public.refuse(400, 'Say what needs fixing.'); end if;
      if r.wish is not null then r.wish := null;
      elsif r.state = 'waiting' then r.state := 'back';
      else perform public.refuse(409, 'There is nothing to send back here.'); end if;
    elsif what = 'reopen' then
      if not judge then perform public.refuse(403, 'Only the owner or a manager can do that.'); end if;
      if r.state = 'waiting' or r.wish is not null then perform public.refuse(409, 'This is already waiting.'); end if;
      r.state := 'waiting';
    elsif what = 'remove' and r.state in ('waiting', 'back') then r.state := 'removed';
    else
      -- Only approved sales are left: those count, so changing one needs a reason, and approval unless the owner does it.
      if r.state <> 'approved' then perform public.refuse(409, 'This sale is removed.'); end if;
      if r.wish is not null then perform public.refuse(409, 'A change to this sale is already waiting.'); end if;
      if reason = '' then perform public.refuse(400, case when what = 'remove' then 'Say why it should be removed.' else 'Say what was wrong.' end); end if;
      if m.role <> 'owner' then r.wish := jsonb_build_object('sale', case when what = 'correct' then sale end, 'why', reason, 'by', m.id, 'name', m.name);
      elsif what = 'correct' then r.sale := sale;
      else r.state := 'removed'; end if;
    end if;
    r.step := r.step + 1;
    update public.records x set state = r.state, sale = r.sale, wish = r.wish, step = r.step where x.id = r.id;
    insert into public.history (shop, entry, no, by, name, what, why, before, after) values (m.shop, r.id, r.no, m.id, m.name, what, reason, was, public.snap(r));
    done := done || jsonb_build_array(public.entry_json(r));
  end loop;
  return done;
end $$;

create function public.book_history(entry uuid, before bigint, page integer) returns jsonb language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare m record;
begin
  select * into m from public.me();
  if m.id is null then perform public.refuse(401, 'Sign in first.'); end if;
  if book_history.entry is null then
    if m.role = 'staff' then perform public.refuse(403, 'Only the owner or a manager can see the whole history.'); end if;
  elsif not exists (select from public.records r where r.id = book_history.entry and r.shop = m.shop and (m.role <> 'staff' or r.by = m.id)) then perform public.refuse(404, 'That sale is not here.'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'entry', l.entry, 'no', l.no, 'name', l.name, 'what', l.what, 'why', l.why, 'before', l.before, 'after', l.after, 'at', floor(extract(epoch from l.at) * 1000)::bigint) order by l.id desc)
    from (select h.* from public.history h where h.shop = m.shop and (book_history.entry is null or h.entry = book_history.entry) and h.id < coalesce(book_history.before, 9223372036854775807) order by h.id desc limit least(book_history.page, 100) + 1) l), '[]'::jsonb);
end $$;
create function public.book_sales() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m record;
begin
  select * into m from public.me();
  if m.id is null or m.role = 'staff' then perform public.refuse(403, 'Only the owner or a manager can see the figures.'); end if;
  return public.sales_of(m.shop);
end $$;

create function public.team_list() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select from public.shops where id = auth.uid()) then perform public.refuse(403, 'Only the owner can do that.'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.member, 'email', u.email, 'name', t.name, 'role', t.role, 'since', floor(extract(epoch from t.since) * 1000)::bigint) order by t.since) from public.team t join auth.users u on u.id = t.member where t.shop = auth.uid()), '[]'::jsonb);
end $$;
create function public.team_ask(code text, name text, role text) returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform 1 from public.shops where id = auth.uid() for update;
  if not found then perform public.refuse(403, 'Only the owner can do that.'); end if;
  delete from public.invites where ends < now();
  if (select count(*) from public.team where shop = auth.uid()) + (select count(*) from public.invites where shop = auth.uid()) >= 50 then perform public.refuse(400, 'A team can have 50 people.'); end if;
  insert into public.invites (code, shop, name, role) values (team_ask.code, auth.uid(), team_ask.name, team_ask.role);
end $$;
-- Takes away someone's sign-in. What they added and did stays.
create function public.team_drop(person uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select from public.shops where id = auth.uid()) then perform public.refuse(403, 'Only the owner can do that.'); end if;
  if not exists (select from public.team where member = person and shop = auth.uid()) then return false; end if;
  delete from auth.users where id = person;
  return true;
end $$;

-- An AI with the business's key can read approved sales as well. It can change nothing.
create or replace function public.shop_by_key(key text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('shop', s.name, 'book', public.book_info(s.id),
    'files', coalesce((select jsonb_agg(public.file_info(f) order by f.added desc, f.id) from public.files f where f.owner = s.id and f.removed is null), '[]'::jsonb),
    'plan', (select p.plan from public.plans p where p.owner = s.id))
  from public.ai_keys k join public.shops s on s.id = k.owner where k.hash = encode(sha256(convert_to(key, 'UTF8')), 'hex');
$$;
create function public.sales_by_key(key text) returns jsonb language sql stable security definer set search_path = '' as $$
  select public.sales_of(k.owner) from public.ai_keys k where k.hash = encode(sha256(convert_to(key, 'UTF8')), 'hex');
$$;

-- Deleting the owner's account takes the team's sign-ins with it.
create or replace function public.leave() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select from jsonb_array_elements(case jsonb_typeof(auth.jwt() -> 'amr') when 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end) a
    where a ->> 'method' = 'password' and (a ->> 'timestamp')::bigint > extract(epoch from now()) - 300) then
    raise sqlstate 'PT403' using message = 'Type your password again first.';
  end if;
  delete from auth.users where id in (select member from public.team where shop = auth.uid());
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.file_info(public.files), public.home(), public.add_file(text, integer, text), public.read_file(uuid), public.rename_file(uuid, text), public.remove_file(uuid), public.restore_file(uuid), public.save_plan(jsonb), public.set_key(text, text), public.drop_key(), public.leave(),
  public.book_list(text, integer, integer), public.book_add(jsonb, text), public.bill_seen(text), public.bill_photo(uuid), public.book_act(jsonb, text, jsonb, text), public.book_history(uuid, bigint, integer), public.book_sales(), public.team_list(), public.team_ask(text, text, text), public.team_drop(uuid) to authenticated;
grant execute on function public.shop_by_key(text), public.file_by_key(text, uuid), public.sales_by_key(text), public.invite_ok(text) to anon;

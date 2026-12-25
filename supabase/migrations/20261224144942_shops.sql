-- Everything a shop keeps. Row level security limits every read and write to the signed-in shop,
-- and the app only ever holds the publishable key, so the database itself is the lock.

create table public.shops (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created timestamptz not null default now()
);
create table public.files (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.shops on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  rows integer not null check (rows > 0),
  csv text not null check (char_length(csv) <= 10000000),
  added timestamptz not null default now(),
  removed timestamptz
);
create index files_owner on public.files (owner, added desc);
create table public.plans (
  owner uuid primary key default auth.uid() references public.shops on delete cascade,
  plan jsonb not null check (octet_length(plan::text) <= 20000000),
  saved timestamptz not null default now()
);
create table public.ai_keys (
  owner uuid primary key default auth.uid() references public.shops on delete cascade,
  hash text not null unique check (hash ~ '^[0-9a-f]{64}$'),
  ending text not null check (char_length(ending) = 4),
  made timestamptz not null default now()
);

alter table public.shops enable row level security;
alter table public.files enable row level security;
alter table public.plans enable row level security;
alter table public.ai_keys enable row level security;
create policy "own shop" on public.shops for select to authenticated using (id = (select auth.uid()));
create policy "own files" on public.files for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "own plan" on public.plans for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "own key" on public.ai_keys for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

revoke all on public.shops, public.files, public.plans, public.ai_keys from anon, authenticated;
grant select on public.shops to authenticated;
grant select, insert, update, delete on public.files, public.plans, public.ai_keys to authenticated;

-- A new account gets its shop at once.
create function public.new_shop() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.shops (id, name) values (new.id, left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'shop'), ''), 'My shop'), 60));
  return new;
end $$;
create trigger new_shop after insert on auth.users for each row execute function public.new_shop();

-- Fifty files and fifty million letters for each shop, so one shop can't fill the database.
create function public.room_for_file() returns trigger language plpgsql set search_path = '' as $$
declare n integer; size bigint;
begin
  select count(*), coalesce(sum(char_length(f.csv)), 0) into n, size from public.files f where f.owner = new.owner and f.removed is null and f.id <> new.id;
  if n >= 50 then raise sqlstate 'PT400' using message = 'You have 50 files saved. Delete one to make room.'; end if;
  if size + char_length(new.csv) > 50000000 then raise sqlstate 'PT400' using message = 'Your saved files are full, at 50 MB. Delete one to make room.'; end if;
  return new;
end $$;
create trigger room_for_file before insert or update of csv, removed, owner on public.files for each row when (new.removed is null) execute function public.room_for_file();

-- What the app calls. Each runs as the person asking, so the policies above still apply.
create function public.file_info(f public.files) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', f.id, 'name', f.name, 'rows', f.rows, 'added', floor(extract(epoch from f.added) * 1000)::bigint);
$$;
create function public.home() returns jsonb language plpgsql set search_path = '' as $$
begin
  -- A removed file can be brought back for ten minutes. After that it is gone.
  delete from public.files where owner = auth.uid() and removed < now() - interval '10 minutes';
  return (select jsonb_build_object('shop', s.name,
    'files', coalesce((select jsonb_agg(public.file_info(f) order by f.added desc, f.id) from public.files f where f.owner = s.id and f.removed is null), '[]'::jsonb),
    'plan', (select p.plan from public.plans p where p.owner = s.id),
    'key', (select k.ending from public.ai_keys k where k.owner = s.id)) from public.shops s where s.id = auth.uid());
end $$;
create function public.add_file(name text, rows integer, csv text) returns jsonb language sql set search_path = '' as $$
  insert into public.files as f (name, rows, csv) values (add_file.name, add_file.rows, add_file.csv) returning public.file_info(f);
$$;
create function public.read_file(file uuid) returns jsonb language sql stable set search_path = '' as $$
  select public.file_info(f) || jsonb_build_object('csv', f.csv) from public.files f where f.id = file and f.owner = auth.uid() and f.removed is null;
$$;
create function public.rename_file(file uuid, name text) returns boolean language sql set search_path = '' as $$
  with done as (update public.files f set name = rename_file.name where f.id = file and f.owner = auth.uid() and f.removed is null returning 1) select exists (select from done);
$$;
create function public.remove_file(file uuid) returns boolean language sql set search_path = '' as $$
  with done as (update public.files f set removed = now() where f.id = file and f.owner = auth.uid() and f.removed is null returning 1) select exists (select from done);
$$;
create function public.restore_file(file uuid) returns boolean language sql set search_path = '' as $$
  with done as (update public.files f set removed = null where f.id = file and f.owner = auth.uid() and (f.removed is null or f.removed >= now() - interval '10 minutes') returning 1) select exists (select from done);
$$;
create function public.save_plan(plan jsonb) returns void language sql set search_path = '' as $$
  insert into public.plans as p (plan) values (save_plan.plan) on conflict (owner) do update set plan = excluded.plan, saved = now();
$$;
create function public.set_key(hash text, ending text) returns void language sql set search_path = '' as $$
  insert into public.ai_keys as k (hash, ending) values (set_key.hash, set_key.ending) on conflict (owner) do update set hash = excluded.hash, ending = excluded.ending, made = now();
$$;
create function public.drop_key() returns void language sql set search_path = '' as $$
  delete from public.ai_keys where owner = auth.uid();
$$;

-- The three that step outside those policies, each for one narrow reason.
-- An AI has a shop's key and no sign-in. The key is 256 random bits, and only its hash is kept.
create function public.shop_by_key(key text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('shop', s.name,
    'files', coalesce((select jsonb_agg(public.file_info(f) order by f.added desc, f.id) from public.files f where f.owner = s.id and f.removed is null), '[]'::jsonb),
    'plan', (select p.plan from public.plans p where p.owner = s.id))
  from public.ai_keys k join public.shops s on s.id = k.owner where k.hash = encode(sha256(convert_to(key, 'UTF8')), 'hex');
$$;
create function public.file_by_key(key text, file uuid) returns text language sql stable security definer set search_path = '' as $$
  select f.csv from public.ai_keys k join public.files f on f.owner = k.owner where k.hash = encode(sha256(convert_to(key, 'UTF8')), 'hex') and f.id = file and f.removed is null;
$$;
-- Deleting an account takes everything in it. It needs a password typed in the last five minutes, not just an open session.
create function public.leave() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select from jsonb_array_elements(case jsonb_typeof(auth.jwt() -> 'amr') when 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end) a
    where a ->> 'method' = 'password' and (a ->> 'timestamp')::bigint > extract(epoch from now()) - 300) then
    raise sqlstate 'PT403' using message = 'Type your password again first.';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.file_info(public.files), public.home(), public.add_file(text, integer, text), public.read_file(uuid), public.rename_file(uuid, text), public.remove_file(uuid), public.restore_file(uuid), public.save_plan(jsonb), public.set_key(text, text), public.drop_key(), public.leave() to authenticated;
grant execute on function public.shop_by_key(text), public.file_by_key(text, uuid) to anon;

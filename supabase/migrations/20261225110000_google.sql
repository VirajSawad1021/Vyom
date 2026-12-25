-- Signing in with Google. Such an account has no password and starts without a business name.

create function public.rename_shop(name text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if char_length(btrim(rename_shop.name)) not between 1 and 60 then perform public.refuse(400, 'Give your business a name.'); end if;
  update public.shops s set name = btrim(rename_shop.name) where s.id = auth.uid();
  return found;
end $$;

-- Deleting an account needs a sign-in from the last five minutes: a password typed again, or Google again.
create or replace function public.leave() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select from jsonb_array_elements(case jsonb_typeof(auth.jwt() -> 'amr') when 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end) a
    where a ->> 'method' in ('password', 'oauth') and (a ->> 'timestamp')::bigint > extract(epoch from now()) - 300) then
    raise sqlstate 'PT403' using message = 'Sign out, sign in again, and delete the account within five minutes. That shows it is really you.';
  end if;
  delete from auth.users where id in (select member from public.team where shop = auth.uid());
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.rename_shop(text) from public, anon;
grant execute on function public.rename_shop(text) to authenticated;

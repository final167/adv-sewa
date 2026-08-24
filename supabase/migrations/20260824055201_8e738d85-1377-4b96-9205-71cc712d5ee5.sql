create or replace function public.get_login_email_for_phone(p_phone text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.email
  from public.profiles p
  where p.email is not null
    and (
      regexp_replace(coalesce(p.phone_number,''), '\D', '', 'g') = regexp_replace(coalesce(p_phone,''), '\D', '', 'g')
      or regexp_replace(coalesce(p.contact_number,''), '\D', '', 'g') = regexp_replace(coalesce(p_phone,''), '\D', '', 'g')
    )
    and length(regexp_replace(coalesce(p_phone,''), '\D', '', 'g')) >= 10
  order by p.created_at desc
  limit 1
$$;

revoke all on function public.get_login_email_for_phone(text) from public;
grant execute on function public.get_login_email_for_phone(text) to anon, authenticated, service_role;
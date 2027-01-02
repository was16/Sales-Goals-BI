-- Changes the name of the caller in all their organizations, or in none.
-- SG044: invalid name.
create function public.set_my_name(display_name text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  new_name text := btrim(set_my_name.display_name);
  membership record;
begin
  if auth.uid() is null then
    raise exception 'Only signed-in people can do this' using errcode = '42501';
  end if;
  if new_name is null or char_length(new_name) not between 2 and 80 then
    raise exception 'The name must have from 2 to 80 characters' using errcode = 'SG044';
  end if;

  for membership in
    select m.id, m.organization_id, m.display_name as old_name
    from public.memberships m
    where m.user_id = auth.uid() and m.display_name <> new_name
    -- Always in the same order, so that two changes at once wait instead of blocking each other.
    order by m.id
    for no key update
  loop
    update public.memberships m set display_name = new_name where m.id = membership.id;
    perform private.write_audit(
      membership.organization_id, 'member.name_changed', 'membership', membership.id,
      jsonb_build_object('old', membership.old_name, 'new', new_name)
    );
  end loop;
end;
$$;

revoke all on function public.set_my_name(text) from public, anon;
grant execute on function public.set_my_name(text) to authenticated;

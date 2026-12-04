-- Admin-only permanent deletion from Archive -> Accounts. Applying this migration deletes no data.
-- Existing FKs remove the login's profile, bookings, events, check-ins, reports and messages.
-- Independent student records and class schedules remain.
begin;

create or replace function public.bind_class_instructor() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- FK cleanup must not transfer a deleted teacher's classes to a same-name account.
  if tg_op = 'UPDATE' and old.instructor_id is not null and new.instructor_id is null
     and not exists (select 1 from public.profiles p where p.id = old.instructor_id) then
    return new;
  end if;
  if current_setting('comlab.restoring', true) = 'on' and new.instructor_id is not null then return new; end if;
  if tg_op = 'UPDATE' and new.instructor is distinct from old.instructor
     and new.instructor_id is not distinct from old.instructor_id then
    new.instructor_id := null;
  end if;
  if new.instructor_id is null then
    select (array_agg(p.id))[1] into new.instructor_id from public.profiles p
    where p.role = 'teacher' and p.approved and p.archived_at is null
      and lower(trim(p.full_name)) = lower(trim(new.instructor))
    having count(*) = 1;
  elsif not exists (select 1 from public.profiles p where p.id = new.instructor_id
    and p.role = 'teacher' and p.approved and p.archived_at is null) then
    raise exception 'Choose an approved teacher account.';
  end if;
  return new;
end $$;

create or replace function public.class_change_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c public.class_schedules; clash text;
begin
  -- Only FK cleanup may clear a deleted author's ID without editing the historical change.
  if tg_op = 'UPDATE' and old.created_by is not null and new.created_by is null
     and not exists (select 1 from public.profiles p where p.id = old.created_by)
     and (to_jsonb(new) - 'created_by') = (to_jsonb(old) - 'created_by') then
    return new;
  end if;
  select * into c from public.class_schedules where id = new.schedule_id;
  if c.id is null then raise exception 'Class not found.'; end if;
  if not (public.has_role('admin', 'staff') or (public.has_role('teacher') and coalesce(c.instructor_id = auth.uid(), false))) then
    raise exception 'Only the admin, staff or this class''s teacher can change it.' using errcode = '42501';
  end if;
  if current_setting('comlab.restoring', true) = 'on' and public.has_role('admin') then return new; end if;
  if new.date < (now() at time zone 'Asia/Manila')::date then raise exception 'That class meeting has already passed.'; end if;
  if not (c.day_of_week = extract(isodow from new.date) and new.date between c.starts_on and c.ends_on) then
    raise exception 'This class doesn''t meet on that date.';
  end if;
  new.created_by := auth.uid();
  new.created_by_name := (select full_name from public.profiles where id = auth.uid());
  if new.kind <> 'moved' then
    new.new_date := null; new.new_start := null; new.new_end := null; new.new_lab := null;
    return new;
  end if;
  if new.new_date < (now() at time zone 'Asia/Manila')::date then raise exception 'Pick a date that hasn''t passed.'; end if;
  if new.new_start < time '08:00' or new.new_end > time '20:00' then
    raise exception 'The labs are open 8:00 AM to 8:00 PM. Pick a time inside those hours.';
  end if;
  select s.label into clash from public.class_sessions(new.new_date) s
   where s.lab_id = new.new_lab and s.start_time < new.new_end and new.new_start < s.end_time
     and not (s.schedule_id = new.schedule_id and s.class_date = new.date)
   limit 1;
  if clash is not null then raise exception 'Can''t move it there: it clashes with % in that lab.', clash; end if;
  select r.title into clash from public.reservations r
   where r.status = 'approved' and r.lab_id = new.new_lab and r.date = new.new_date
     and r.start_time < new.new_end and new.new_start < r.end_time limit 1;
  if clash is not null then raise exception 'Can''t move it there: it clashes with the approved booking "%".', clash; end if;
  return new;
end $$;

create or replace function public.delete_archived_accounts(profile_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'Not allowed for your role.' using errcode = '42501';
  end if;
  if profile_ids is null or cardinality(profile_ids) = 0 or array_position(profile_ids, null) is not null then
    raise exception 'Select at least one archived account.';
  end if;
  if auth.uid() = any(profile_ids) then
    raise exception 'You cannot delete your own account.';
  end if;

  -- Prevent restore/delete races and validate the entire batch before erasing anything.
  perform id from public.profiles where id = any(profile_ids) order by id for update;
  if exists (
    select 1 from unnest(profile_ids) as requested(id)
    left join public.profiles p on p.id = requested.id
    where p.id is null or p.archived_at is null
  ) then
    raise exception 'Only archived accounts can be permanently deleted. Refresh the Archive and try again.';
  end if;

  delete from auth.users where id = any(profile_ids);
end $$;

revoke all on function public.delete_archived_accounts(uuid[]) from public, anon;
grant execute on function public.delete_archived_accounts(uuid[]) to authenticated;

commit;

-- Audit repairs. Run after 0021; changes and restores are atomic.
begin;

-- Identity fields are admin-controlled. Contact details remain self-service.
create or replace function public.protect_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if not public.has_role('admin') and
     (to_jsonb(new) - 'phone' - 'address') is distinct from (to_jsonb(old) - 'phone' - 'address') then
    raise exception 'Not allowed for your role.' using errcode = '42501';
  end if;
  if (new.role, new.approved, new.email) is distinct from (old.role, old.approved, old.email)
     and (not public.has_role('admin') or new.id = auth.uid()) then
    raise exception 'Not allowed for your role.' using errcode = '42501';
  end if;
  return new;
end $$;

alter table public.class_schedules add column if not exists instructor_id uuid references public.profiles on delete set null;

-- Names only link accounts during admin-controlled schedule edits or account approval.
-- Ambiguous names stay unlinked; an admin can explicitly assign instructor_id.
create or replace function public.bind_class_instructor() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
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
create trigger bind_class_instructor before insert or update of instructor, instructor_id on public.class_schedules
  for each row execute function public.bind_class_instructor();

create or replace function public.link_approved_instructor() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'teacher' and new.approved and new.archived_at is null and
     (select count(*) from public.profiles p where p.role = 'teacher' and p.approved and p.archived_at is null
      and lower(trim(p.full_name)) = lower(trim(new.full_name))) = 1 then
    update public.class_schedules set instructor_id = new.id
    where instructor_id is null and lower(trim(instructor)) = lower(trim(new.full_name));
  end if;
  return new;
end $$;
create trigger link_approved_instructor after insert or update of full_name, role, approved, archived_at on public.profiles
  for each row execute function public.link_approved_instructor();

update public.class_schedules c set instructor_id = p.id from public.profiles p
where c.instructor_id is null and p.role = 'teacher' and p.approved and p.archived_at is null
  and lower(trim(c.instructor)) = lower(trim(p.full_name))
  and (select count(*) from public.profiles q where q.role = 'teacher' and q.approved and q.archived_at is null
       and lower(trim(q.full_name)) = lower(trim(p.full_name))) = 1;

-- Serialize calendar writes across the three labs, including moves and archive cascades.
create or replace function public.lock_lab_calendar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('comlab-calendar'));
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger a_calendar_lock before insert or update or delete on public.reservations
  for each row execute function public.lock_lab_calendar();
create trigger a_calendar_lock before insert or update or delete on public.class_schedules
  for each row execute function public.lock_lab_calendar();
create trigger a_calendar_lock before insert or update or delete on public.class_changes
  for each row execute function public.lock_lab_calendar();

-- Keep each meeting's original date so only that meeting is excluded when it moves.
drop function public.class_sessions(date);
create function public.class_sessions(d date)
returns table (schedule_id uuid, lab_id text, start_time time, end_time time, label text, class_date date)
language sql stable security definer set search_path = '' as $$
  select c.id, c.lab_id, c.start_time, c.end_time, c.section || ' ' || c.subject, d
  from public.class_schedules c
  where c.day_of_week = extract(isodow from d) and d between c.starts_on and c.ends_on
    and not exists (select 1 from public.class_changes x where x.schedule_id = c.id and x.date = d)
  union all
  select c.id, x.new_lab, x.new_start, x.new_end, c.section || ' ' || c.subject, x.date
  from public.class_changes x join public.class_schedules c on c.id = x.schedule_id
  where x.kind = 'moved' and x.new_date = d
$$;

create or replace function public.class_change_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c public.class_schedules; clash text;
begin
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

drop policy "change own class" on public.class_changes;
create policy "change own class" on public.class_changes for all
  using (public.has_role('admin', 'staff') or (public.has_role('teacher') and exists (
    select 1 from public.class_schedules c where c.id = schedule_id and c.instructor_id = auth.uid())))
  with check (public.has_role('admin', 'staff') or (public.has_role('teacher') and exists (
    select 1 from public.class_schedules c where c.id = schedule_id and c.instructor_id = auth.uid())));

-- Validate both adding a class and undoing a one-day change against the resulting calendar.
create or replace function public.assert_class_calendar(class_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d date;
begin
  for d in
    select r.date from public.reservations r where r.status = 'approved'
    union select x.date from public.class_changes x
    union select x.new_date from public.class_changes x where x.kind = 'moved'
  loop
    if exists (select 1 from public.class_sessions(d) s join public.reservations r
      on r.lab_id = s.lab_id and r.date = d and r.status = 'approved'
        and r.start_time < s.end_time and s.start_time < r.end_time where s.schedule_id = class_id) then
      raise exception 'This class overlaps an approved booking.';
    end if;
    if exists (select 1 from public.class_sessions(d) s join public.class_sessions(d) o
      on o.lab_id = s.lab_id and o.start_time < s.end_time and s.start_time < o.end_time
        and (o.schedule_id, o.class_date) is distinct from (s.schedule_id, s.class_date)
      where s.schedule_id = class_id) then
      raise exception 'This class overlaps another class in the same lab.';
    end if;
  end loop;
end $$;
revoke all on function public.assert_class_calendar(uuid) from public, anon, authenticated;

create or replace function public.guard_class_calendar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'class_schedules' then
    perform public.assert_class_calendar(new.id);
  else
    if tg_op <> 'INSERT' then perform public.assert_class_calendar(old.schedule_id); end if;
    if tg_op <> 'DELETE' then perform public.assert_class_calendar(new.schedule_id); end if;
  end if;
  return null;
end $$;
create constraint trigger class_calendar_guard after insert or update on public.class_schedules
  deferrable initially immediate for each row execute function public.guard_class_calendar();
create constraint trigger class_calendar_guard after insert or update or delete on public.class_changes
  deferrable initially immediate for each row execute function public.guard_class_calendar();

create or replace function public.reservation_pc_available() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.pcs;
begin
  if new.pc_id is not null and new.status in ('pending', 'approved') then
    select * into p from public.pcs where id = new.pc_id for update;
    if p.status in ('broken', 'maintenance') then
      raise exception '% is % and can''t be booked. Pick another PC.', p.label,
        case when p.status = 'maintenance' then 'under maintenance' else 'broken' end;
    end if;
  end if;
  return new;
end $$;
-- Run after reservation_rules has normalized the requester and status.
create trigger zz_reservation_pc_available before insert or update on public.reservations
  for each row execute function public.reservation_pc_available();

create or replace function public.checkin_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.pcs; local timestamp := now() at time zone 'Asia/Manila';
begin
  if tg_op = 'UPDATE' then
    if (new.pc_id, new.user_id, new.checked_in_at) is distinct from (old.pc_id, old.user_id, old.checked_in_at) then
      raise exception 'Not allowed for your role.';
    end if;
    return new;
  end if;
  if public.my_role() is distinct from 'student' then raise exception 'Only student accounts check in to a PC.'; end if;
  select * into p from public.pcs where id = new.pc_id for update;
  if p.id is null then raise exception 'PC not found.'; end if;
  new.lab_id := p.lab_id; new.user_id := auth.uid();
  new.user_name := (select full_name from public.profiles where id = auth.uid());
  new.checked_in_at := now(); new.checked_out_at := null;
  if p.status in ('broken', 'maintenance') then
    raise exception '% is %. Please use another PC and tell the lab staff.', p.label,
      case when p.status = 'maintenance' then 'under maintenance' else 'broken' end;
  end if;
  if not exists (select 1 from public.class_sessions(local::date) s where s.lab_id = p.lab_id
      and s.start_time - interval '10 minutes' <= local::time and local::time < s.end_time)
    and not exists (select 1 from public.reservations r where r.status = 'approved'
      and r.requester_id = auth.uid() and r.lab_id = p.lab_id and (r.pc_id is null or r.pc_id = p.id)
      and r.date = local::date and r.start_time <= local::time and local::time < r.end_time) then
    raise exception 'You can only check in during a class in this lab or your approved booking.';
  end if;
  perform pg_advisory_xact_lock(hashtext('checkin' || p.id));
  if exists (select 1 from public.checkins c where c.pc_id = p.id and c.checked_out_at is null
      and c.user_id <> auth.uid() and c.checked_in_at >= date_trunc('day', local) at time zone 'Asia/Manila') then
    raise exception '% is already checked in by another student.', p.label;
  end if;
  update public.checkins set checked_out_at = now() where user_id = auth.uid() and checked_out_at is null;
  return new;
end $$;

create or replace function public.archive_row(kind text, row_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare t text := public.archive_table(kind); d jsonb;
begin
  if t is null then raise exception 'Unknown kind.'; end if;
  perform pg_advisory_xact_lock(hashtext('comlab-calendar'));
  execute format('select to_jsonb(x) from public.%I x where x.id::text = $1 for update', t) into d using row_id;
  if d is null then raise exception 'Not found.'; end if;
  if not public.has_role('admin') and not (
       (kind = 'reservation' and d->>'requester_id' = auth.uid()::text and d->>'status' = 'pending')
    or (kind = 'event' and d->>'owner_id' = auth.uid()::text and public.is_approved())) then
    raise exception 'Not allowed for your role.';
  end if;
  if kind = 'class' then
    d := d || jsonb_build_object('changes', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb)
      from public.class_changes x where x.schedule_id::text = row_id));
  end if;
  insert into public.archive (kind, row_id, label, data, archived_by, archived_by_name)
  values (kind, row_id,
    case kind when 'student' then concat(d->>'student_id', ' · ', d->>'full_name')
      when 'reservation' then concat(d->>'title', ' · ', d->>'date', ' ', left(d->>'start_time', 5))
      when 'event' then concat(d->>'title', ' · ', d->>'event_date')
      else concat(d->>'section', ' · ', d->>'subject') end,
    d, auth.uid(), (select full_name from public.profiles where id = auth.uid()));
  execute format('delete from public.%I where id::text = $1', t) using row_id;
end $$;

create or replace function public.restore_row(archive_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.archive; t text; restoring text := current_setting('comlab.restoring', true);
begin
  if not public.has_role('admin') then raise exception 'Not allowed for your role.'; end if;
  perform pg_advisory_xact_lock(hashtext('comlab-calendar'));
  select * into a from public.archive where id = archive_id for update;
  if a.id is null then raise exception 'Not found.'; end if;
  t := public.archive_table(a.kind);
  -- Check only after both the class and its cancellations/moves are back in place.
  set constraints public.class_calendar_guard deferred;
  perform set_config('comlab.restoring', 'on', true);
  execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I, $1)', t, t) using a.data;
  if a.kind = 'class' then
    insert into public.class_changes select * from jsonb_populate_recordset(null::public.class_changes, coalesce(a.data->'changes', '[]'::jsonb));
  end if;
  perform set_config('comlab.restoring', coalesce(restoring, 'off'), true);
  set constraints public.class_calendar_guard immediate;
  delete from public.archive where id = archive_id;
end $$;

commit;

create table public.app_activity (
  account_id uuid not null references public.profiles(id) on delete cascade,
  installation_id uuid not null,
  model text not null check (char_length(model) between 1 and 120),
  android_version text not null check (char_length(android_version) between 1 and 32),
  app_version text not null check (char_length(app_version) between 1 and 32),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (account_id, installation_id)
);

create index app_activity_recent on public.app_activity (last_seen_at desc, account_id, installation_id);

alter table public.app_activity enable row level security;
revoke all on public.app_activity from public, anon, authenticated;
grant select on public.app_activity to authenticated;
create policy "approved admins read app activity" on public.app_activity for select to authenticated
  using (public.is_approved() and public.has_role('admin'));

create function public.record_app_activity(
  p_account_id uuid, p_installation_id uuid, p_model text, p_android_version text, p_app_version text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is distinct from p_account_id or not public.is_approved() then
    raise exception 'Not allowed to record activity for this account.' using errcode = '42501';
  end if;
  insert into public.app_activity (account_id, installation_id, model, android_version, app_version)
  values (p_account_id, p_installation_id, p_model, p_android_version, p_app_version)
  on conflict (account_id, installation_id) do update
    set model = excluded.model, android_version = excluded.android_version, app_version = excluded.app_version,
        last_seen_at = greatest(public.app_activity.last_seen_at, excluded.last_seen_at);
end;
$$;

revoke all on function public.record_app_activity(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.record_app_activity(uuid, uuid, text, text, text) to authenticated;

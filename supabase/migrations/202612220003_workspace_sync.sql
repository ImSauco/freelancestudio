create table public.synced_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  snapshot text not null check (octet_length(snapshot) <= 5242880),
  changed_at timestamptz not null default now()
);
alter table public.synced_workspaces enable row level security;
revoke all on public.synced_workspaces from public, anon, authenticated;

-- One workspace per account. The caller never supplies an account identifier.
create function public.sync_workspace(expected bigint, incoming text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  item public.synced_workspaces%rowtype;
  applied boolean := false;
begin
  if owner_id is null or not exists (
    select 1 from public.billing_customers
    where user_id = owner_id and subscription_state in ('active','ending')
      and checked_at > now() - interval '5 minutes'
  ) then
    raise insufficient_privilege using message = 'subscription_required';
  end if;
  if expected is null or expected < 0 then raise exception 'invalid_revision'; end if;
  if incoming is not null then
    if octet_length(incoming) > 5242880 then raise exception 'snapshot_too_large'; end if;
    if coalesce(incoming::jsonb #>> '{profile,name}', '') = '' then raise exception 'invalid_workspace'; end if;
    if expected = 0 then
      insert into public.synced_workspaces(user_id, revision, snapshot)
        values(owner_id, 1, incoming) on conflict (user_id) do nothing returning * into item;
    else
      update public.synced_workspaces set snapshot = incoming, revision = revision + 1, changed_at = now()
        where user_id = owner_id and revision = expected returning * into item;
    end if;
    applied := found;
  end if;
  if not applied then
    select * into item from public.synced_workspaces where user_id = owner_id;
  end if;
  return jsonb_build_object('revision',coalesce(item.revision,0), 'applied', applied,
    'changedAt',item.changed_at, 'snapshot',case when not applied and item.revision <> expected then item.snapshot end);
end;
$$;
revoke all on function public.sync_workspace(bigint,text) from public, anon;
grant execute on function public.sync_workspace(bigint,text) to authenticated;

alter table public.billing_customers
  add column pro boolean not null default false,
  add column subscription_state text not null default 'none'
    check (subscription_state in ('none','active','ending','pending')),
  add column checked_at timestamptz,
  add column revision bigint not null default 0;

grant update (pro, subscription_state, checked_at, revision) on public.billing_customers to service_role;

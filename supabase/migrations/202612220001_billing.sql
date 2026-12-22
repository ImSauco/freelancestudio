create table public.billing_customers (
  user_id uuid primary key references auth.users(id) on delete restrict,
  customer_id text unique not null check (customer_id like 'cus_%')
);
alter table public.billing_customers enable row level security;
revoke all on public.billing_customers from anon, authenticated, public;
grant select, insert on public.billing_customers to service_role;

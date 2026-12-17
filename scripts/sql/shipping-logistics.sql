begin;
alter table public.admin_module_permissions drop constraint admin_module_permissions_role_check;
alter table public.admin_module_permissions add constraint admin_module_permissions_role_check check(role in ('sales_agent','manager','marketing_agent','support_agent','purchase_agent','owner','logistics'));
create table public.shipping_preparations (
 id uuid primary key default gen_random_uuid(),
 quote_id uuid not null unique references public.shipping_quotes(id),
 seller_id uuid not null references auth.users(id), submitted_by uuid not null references auth.users(id),
 order_name text, seller_email text, destination jsonb not null,
 proposal jsonb not null,
 status text not null default 'PENDING' check(status in ('PENDING','PREPARING','CONFIRMED','DISPATCHED')),
 responsible_id uuid references auth.users(id), responsible_email text,
 actual_packages jsonb not null default '[]', notes text not null default '',
 confirmed_at timestamptz, dispatched_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index shipping_preparations_status_created on public.shipping_preparations(status,created_at desc);
alter table public.shipping_preparations enable row level security;
-- Operations pass through shipping-quote, which authenticates and authorizes
-- the actor. No browser role can directly mutate snapshots or workflow states.
revoke all on public.shipping_preparations from anon,authenticated;
grant all on public.shipping_preparations to service_role;
create table public.shipping_preparation_events (
 id uuid primary key default gen_random_uuid(),
 preparation_id uuid not null references public.shipping_preparations(id),
 actor_id uuid not null references auth.users(id), actor_email text,
 action text not null, previous_value jsonb, new_value jsonb,
 created_at timestamptz not null default now()
);
alter table public.shipping_preparation_events enable row level security;
revoke all on public.shipping_preparation_events from anon,authenticated;
grant all on public.shipping_preparation_events to service_role;
create index shipping_preparation_events_preparation on public.shipping_preparation_events(preparation_id,created_at);
-- Audit is transactional: failure to insert an event rolls back the mutation.
create function public.audit_shipping_preparation() returns trigger
language plpgsql security invoker set search_path=public as $$
begin
 insert into shipping_preparation_events(preparation_id,actor_id,actor_email,action,previous_value,new_value)
 values(new.id,coalesce(new.responsible_id,new.submitted_by),coalesce(new.responsible_email,new.seller_email),
 case when TG_OP='INSERT' then 'SUBMITTED' else new.status end,
 case when TG_OP='UPDATE' then to_jsonb(old) else null end,to_jsonb(new));
 return new;
end; $$;
revoke all on function public.audit_shipping_preparation() from public,anon,authenticated;
create trigger shipping_preparation_audit after insert or update on public.shipping_preparations for each row execute function public.audit_shipping_preparation();
commit;

begin;
alter table public.shipping_preparations add column actual_quote_id uuid references public.shipping_quotes(id);
alter table public.shipping_preparations add column submitted_email text;
create or replace function public.audit_shipping_preparation() returns trigger
language plpgsql security invoker set search_path=public as $$
begin
 insert into shipping_preparation_events(preparation_id,actor_id,actor_email,action,previous_value,new_value)
 values(new.id,coalesce(new.responsible_id,new.submitted_by),coalesce(new.responsible_email,new.submitted_email,new.seller_email),
 case when TG_OP='INSERT' then 'SUBMITTED' when new.actual_quote_id is distinct from old.actual_quote_id then 'REQUOTED' else new.status end,
 case when TG_OP='UPDATE' then to_jsonb(old) else null end,to_jsonb(new));
 return new;
end; $$;
create table public.shipping_preparation_evidence (
 id uuid primary key default gen_random_uuid(),
 preparation_id uuid not null references public.shipping_preparations(id),
 actor_id uuid not null references auth.users(id),actor_email text,
 path text not null unique,file_name text not null,mime_type text not null,
 created_at timestamptz not null default now()
);
create index shipping_preparation_evidence_preparation on public.shipping_preparation_evidence(preparation_id,created_at);
alter table public.shipping_preparation_evidence enable row level security;
revoke all on public.shipping_preparation_evidence from anon,authenticated;
grant all on public.shipping_preparation_evidence to service_role;
create function public.audit_shipping_evidence() returns trigger
language plpgsql security invoker set search_path=public as $$
begin
 insert into shipping_preparation_events(preparation_id,actor_id,actor_email,action,new_value)
 values(new.preparation_id,new.actor_id,new.actor_email,'PHOTO_ADDED',to_jsonb(new));
 return new;
end; $$;
revoke all on function public.audit_shipping_evidence() from public,anon,authenticated;
create trigger shipping_evidence_audit after insert on public.shipping_preparation_evidence for each row execute function public.audit_shipping_evidence();
commit;

begin;
alter table public.shipping_preparations
 add column quoted_shipping_cost numeric(14,2),
 add column actual_shipping_cost numeric(14,2),
 add column cost_currency text not null default 'MXN',
 add column actual_cost_confirmed_at timestamptz,
 add column actual_cost_confirmed_by uuid references auth.users(id),
 add column actual_cost_confirmed_email text;

-- Initialization from the immutable quote is not a warehouse confirmation.
-- The transaction's table lock prevents concurrent writes during initialization.
alter table public.shipping_preparations disable trigger shipping_preparation_audit;
with amounts as materialized (
 select id,case when proposal#>>'{rate,total_amount}' ~ '^[0-9]+([.][0-9]+)?$'
 then (proposal#>>'{rate,total_amount}')::numeric end as amount from public.shipping_preparations
), valid as (
 select id,case when amount between 0 and 999999999999.99 then round(amount,2) end as amount from amounts
)
update public.shipping_preparations p set quoted_shipping_cost=v.amount,actual_shipping_cost=v.amount,
 cost_currency=case when upper(coalesce(p.proposal#>>'{rate,currency}','')) ~ '^[A-Z]{3}$'
 then upper(p.proposal#>>'{rate,currency}') else 'MXN' end from valid v where p.id=v.id;
alter table public.shipping_preparations enable trigger shipping_preparation_audit;
alter table public.shipping_preparations
 add constraint shipping_preparations_quoted_cost_check check(quoted_shipping_cost between 0 and 999999999999.99),
 add constraint shipping_preparations_actual_cost_check check(actual_shipping_cost between 0 and 999999999999.99),
 add constraint shipping_preparations_currency_check check(cost_currency ~ '^[A-Z]{3}$');
create index shipping_preparations_cost_history on public.shipping_preparations(cost_currency,dispatched_at desc) where status='DISPATCHED';

create or replace function public.audit_shipping_preparation() returns trigger
language plpgsql security invoker set search_path=public as $$
declare cost_changed boolean;
begin
 cost_changed:=TG_OP='UPDATE' and new.actual_cost_confirmed_at is distinct from old.actual_cost_confirmed_at;
 insert into shipping_preparation_events(preparation_id,actor_id,actor_email,action,previous_value,new_value)
 values(new.id,
 case when cost_changed then new.actual_cost_confirmed_by else coalesce(new.responsible_id,new.submitted_by) end,
 case when cost_changed then new.actual_cost_confirmed_email else coalesce(new.responsible_email,new.submitted_email,new.seller_email) end,
 case when TG_OP='INSERT' then 'SUBMITTED' when cost_changed then 'COST_UPDATED'
 when new.actual_quote_id is distinct from old.actual_quote_id then 'REQUOTED' else new.status end,
 case when TG_OP='UPDATE' then to_jsonb(old) else null end,to_jsonb(new));
 return new;
end; $$;

create function public.shipping_preparation_cost_report(
 p_currency text default 'MXN',p_date_from text default null,p_date_to text default null,
 p_search text default '',p_page integer default 1,p_page_size integer default 20
) returns jsonb language sql stable security invoker set search_path=public as $$
with filtered as materialized (
 select id,quote_id,order_name,seller_email,responsible_email,status,created_at,updated_at,dispatched_at,
 quoted_shipping_cost,actual_shipping_cost,cost_currency,actual_cost_confirmed_at,
 proposal#>>'{rate,service_name}' as service_name,proposal->>'quoteNumber' as quote_number
 from shipping_preparations
 where status='DISPATCHED' and cost_currency=p_currency
 and (p_date_from is null or coalesce(dispatched_at,updated_at)>=(p_date_from::date::timestamp at time zone 'America/Mexico_City'))
 and (p_date_to is null or coalesce(dispatched_at,updated_at)<((p_date_to::date+1)::timestamp at time zone 'America/Mexico_City'))
 and (coalesce(p_search,'')='' or coalesce(order_name,'') ilike '%'||p_search||'%'
 or coalesce(seller_email,'') ilike '%'||p_search||'%' or coalesce(proposal->>'quoteNumber','') ilike '%'||p_search||'%')
), paired as materialized (
 select * from filtered where actual_cost_confirmed_at is not null and quoted_shipping_cost is not null and actual_shipping_cost is not null
), monthly as (
 select to_char(coalesce(dispatched_at,updated_at) at time zone 'America/Mexico_City','YYYY-MM') as month,
 sum(quoted_shipping_cost) as quoted,sum(actual_shipping_cost) as actual,count(*) as count
 from paired group by 1 order by 1 desc limit 12
), paged as (
 select * from filtered order by coalesce(dispatched_at,updated_at) desc,id desc
 limit least(greatest(p_page_size,1),50) offset (greatest(p_page,1)-1)*least(greatest(p_page_size,1),50)
)
select jsonb_build_object(
 'rows',coalesce((select jsonb_agg(to_jsonb(paged)) from paged),'[]'::jsonb),
 'total',(select count(*) from filtered),
 'summary',jsonb_build_object('shippedCount',(select count(*) from filtered),'comparableCount',(select count(*) from paired),
 'pendingCount',(select count(*) from filtered where actual_cost_confirmed_at is null),
 'quotedTotal',coalesce((select sum(quoted_shipping_cost) from paired),0),
 'actualTotal',coalesce((select sum(actual_shipping_cost) from paired),0),
 'difference',coalesce((select sum(actual_shipping_cost-quoted_shipping_cost) from paired),0)),
 'monthly',coalesce((select jsonb_agg(to_jsonb(monthly) order by month) from monthly),'[]'::jsonb),
 'currencies',coalesce((select jsonb_agg(c order by c) from (select distinct cost_currency c from shipping_preparations where status='DISPATCHED') currencies),'[]'::jsonb)
);
$$;
revoke all on function public.shipping_preparation_cost_report(text,text,text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.shipping_preparation_cost_report(text,text,text,text,integer,integer) to service_role;
commit;

begin;
create or replace function public.shipping_preparation_cost_report(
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

), daily_totals as (
 select (coalesce(dispatched_at,updated_at) at time zone 'America/Mexico_City')::date as day,
 sum(quoted_shipping_cost) as quoted,sum(actual_shipping_cost) as actual,count(*) as count
 from paired group by 1
), daily as (
 select to_char(d.day,'YYYY-MM-DD') as day,coalesce(t.quoted,0) as quoted,
 coalesce(t.actual,0) as actual,coalesce(t.count,0) as count
 from generate_series((select min(day) from daily_totals)::timestamp,
 (select max(day) from daily_totals)::timestamp,interval '1 day') d(day)
 left join daily_totals t on t.day=d.day::date
), accuracy as (
 select case when count(*)=0 then null
 when sum(actual_shipping_cost)=0 then case when sum(abs(actual_shipping_cost-quoted_shipping_cost))=0 then 100 else 0 end
 else round(greatest(0,100*(1-sum(abs(actual_shipping_cost-quoted_shipping_cost))/sum(actual_shipping_cost))),1) end as percentage,
 coalesce(sum(abs(actual_shipping_cost-quoted_shipping_cost)),0) as absolute_error,
 round(avg(abs(actual_shipping_cost-quoted_shipping_cost)),2) as mean_error
 from paired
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
 'difference',coalesce((select sum(actual_shipping_cost-quoted_shipping_cost) from paired),0),
 'accuracyPct',(select percentage from accuracy),'absoluteErrorTotal',(select absolute_error from accuracy),'meanAbsoluteError',(select mean_error from accuracy)),
 'daily',coalesce((select jsonb_agg(to_jsonb(daily) order by day) from daily),'[]'::jsonb),
 'monthly',coalesce((select jsonb_agg(to_jsonb(monthly) order by month) from monthly),'[]'::jsonb),
 'currencies',coalesce((select jsonb_agg(c order by c) from (select distinct cost_currency c from shipping_preparations where status='DISPATCHED') currencies),'[]'::jsonb)
);
$$;
revoke all on function public.shipping_preparation_cost_report(text,text,text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.shipping_preparation_cost_report(text,text,text,text,integer,integer) to service_role;
commit;

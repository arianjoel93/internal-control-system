-- Keep packing snapshots in the detail endpoint, not in aggregate map pages.
create or replace function public.shipping_submitted_quote_history(p_user_id uuid,p_all boolean default false,p_search text default '',
 p_date_from date default null,p_date_to date default null,p_page integer default 1,p_page_size integer default 20)
returns jsonb language sql stable security invoker set search_path=public as $$
 with filtered as (
  select q.*,p.status logistics_status,p.created_at submitted_at,p.dispatched_at,p.id preparation_id,
   p.quoted_shipping_cost submitted_cost_mxn,p.proposal->'rate' submitted_rate,
   coalesce(nullif(trim(person.full_name),''),'Usuario sin nombre') user_name
  from public.shipping_quotes q join public.shipping_preparations p on p.quote_id=q.id
  left join public.admin_module_permissions person on person.user_id=q.user_id
  where (p_all or q.user_id=p_user_id)
   and (p_date_from is null or p.created_at >= (p_date_from::timestamp at time zone 'America/Mexico_City'))
   and (p_date_to is null or p.created_at < ((p_date_to+1)::timestamp at time zone 'America/Mexico_City'))
   and (coalesce(p_search,'')='' or q.quote_number ilike '%'||p_search||'%' or q.odoo_order_name ilike '%'||p_search||'%'
     or person.full_name ilike '%'||p_search||'%' or p.proposal#>>'{rate,service_name}' ilike '%'||p_search||'%')
 ), page_rows as (
  select * from filtered order by submitted_at desc,id
  limit least(50,greatest(5,p_page_size)) offset (greatest(1,p_page)-1)*least(50,greatest(5,p_page_size))
 ) select jsonb_build_object('rows',coalesce((select jsonb_agg((to_jsonb(r)-'selected_packing_plan'-'technical_error') order by submitted_at desc,id) from page_rows r),'[]'::jsonb),
  'total',(select count(*) from filtered));
$$;
revoke all on function public.shipping_submitted_quote_history(uuid,boolean,text,date,date,integer,integer) from public,anon,authenticated;
grant execute on function public.shipping_submitted_quote_history(uuid,boolean,text,date,date,integer,integer) to service_role;

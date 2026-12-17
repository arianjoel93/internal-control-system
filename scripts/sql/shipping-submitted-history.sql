-- Save a trusted signed quote and its Logistics preparation in a single transaction.
create or replace function public.submit_shipping_quote_snapshot(p_quote jsonb,p_preparation jsonb)
returns jsonb language plpgsql security invoker set search_path=public as $$
declare q public.shipping_quotes; saved public.shipping_preparations; qid uuid=(p_preparation->>'quote_id')::uuid; best uuid;
begin
 if p_quote is not null then
  if (p_quote->>'id')::uuid<>qid or p_quote->>'status'<>'SUCCESS'
     or p_quote->>'user_id'<>p_preparation->>'seller_id' or p_quote->>'user_id'<>p_preparation->>'submitted_by'
     or jsonb_array_length(p_quote->'rates')=0 or jsonb_array_length(p_quote->'packages')=0 then
   raise exception 'Invalid quotation snapshot';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(qid::text,0));
  select * into saved from public.shipping_preparations where quote_id=qid;
  if found then return to_jsonb(saved); end if;
  best=(p_quote->>'best_rate_id')::uuid;
  insert into public.shipping_quotes select r.* from jsonb_populate_record(null::public.shipping_quotes,
    p_quote||jsonb_build_object('best_rate_id',null,'quote_number',public.next_shipping_quote_number())) r returning * into q;
  if exists(select 1 from jsonb_array_elements(p_quote->'packages') v where (v->>'quote_id')::uuid<>qid)
     or exists(select 1 from jsonb_array_elements(p_quote->'rates') v where (v->>'quote_id')::uuid<>qid) then
   raise exception 'Invalid quote children';
  end if;
  insert into public.shipping_quote_packages select * from jsonb_populate_recordset(null::public.shipping_quote_packages,p_quote->'packages');
  insert into public.shipping_quote_rates select * from jsonb_populate_recordset(null::public.shipping_quote_rates,p_quote->'rates');
  update public.shipping_quotes set best_rate_id=best where id=qid;
 else
  select * into q from public.shipping_quotes where id=qid;
  if not found then raise exception 'Quotation not found'; end if;
 end if;
 if q.user_id<>(p_preparation->>'seller_id')::uuid or q.status<>'SUCCESS'
    or not exists(select 1 from public.shipping_quote_rates where quote_id=qid and id=(p_preparation#>>'{proposal,rate,id}')::uuid) then
   raise exception 'Invalid selected service';
 end if;
 insert into public.shipping_preparations(quote_id,seller_id,seller_email,submitted_by,submitted_email,order_name,destination,
   quoted_shipping_cost,actual_shipping_cost,cost_currency,cost_conversion,proposal)
 values(qid,q.user_id,q.user_email,(p_preparation->>'submitted_by')::uuid,p_preparation->>'submitted_email',q.odoo_order_name,q.destination,
   (p_preparation->>'quoted_shipping_cost')::numeric,(p_preparation->>'actual_shipping_cost')::numeric,'MXN',nullif(p_preparation->'cost_conversion','null'::jsonb),
   (p_preparation->'proposal')||jsonb_build_object('quoteNumber',q.quote_number)) returning * into saved;
 return to_jsonb(saved);
end $$;
revoke all on function public.submit_shipping_quote_snapshot(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.submit_shipping_quote_snapshot(jsonb,jsonb) to service_role;

-- A server-only read model. Client identity and admin scope are supplied by the verified Edge handler.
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
 ) select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(r) order by submitted_at desc,id) from page_rows r),'[]'::jsonb),
  'total',(select count(*) from filtered));
$$;
revoke all on function public.shipping_submitted_quote_history(uuid,boolean,text,date,date,integer,integer) from public,anon,authenticated;
grant execute on function public.shipping_submitted_quote_history(uuid,boolean,text,date,date,integer,integer) to service_role;

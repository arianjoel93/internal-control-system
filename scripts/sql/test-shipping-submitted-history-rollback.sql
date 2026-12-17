begin;
do $$
declare base public.shipping_quotes; q jsonb; packages jsonb; rates jsonb; prep jsonb; saved jsonb; hist jsonb; qid uuid=gen_random_uuid(); bad uuid=gen_random_uuid(); first_rate uuid; other_id uuid;
begin
 select * into base from public.shipping_quotes x where x.status='SUCCESS'
  and exists(select 1 from public.shipping_quote_packages where quote_id=x.id)
  and exists(select 1 from public.shipping_quote_rates where quote_id=x.id) limit 1;
 if base.id is null then raise exception 'A successful quote fixture is required';end if;
 select jsonb_agg(to_jsonb(p)||jsonb_build_object('id',gen_random_uuid(),'quote_id',qid)) into packages from public.shipping_quote_packages p where quote_id=base.id;
 select jsonb_agg(to_jsonb(r)||jsonb_build_object('id',gen_random_uuid(),'quote_id',qid)) into rates from public.shipping_quote_rates r where quote_id=base.id;
 first_rate=(rates->0->>'id')::uuid;
 q=to_jsonb(base)||jsonb_build_object('id',qid,'quote_number','PREV-TEST','created_at',now(),'updated_at',now(),'packages',packages,'rates',rates,'best_rate_id',first_rate);
 prep=jsonb_build_object('quote_id',qid,'seller_id',base.user_id,'submitted_by',base.user_id,'quoted_shipping_cost',100,'actual_shipping_cost',100,'proposal',jsonb_build_object('rate',rates->0,'plan',base.selected_packing_plan,'packages',packages));
 saved=public.submit_shipping_quote_snapshot(q,prep);
 if saved->>'status'<>'PENDING' then raise exception 'Initial state';end if;
 if saved#>>'{proposal,quoteNumber}'='PREV-TEST' then raise exception 'Permanent folio not assigned';end if;
 if public.submit_shipping_quote_snapshot(q,prep)->>'id'<>saved->>'id' then raise exception 'Idempotency';end if;
 hist=public.shipping_submitted_quote_history(base.user_id,false,'',null,null,1,50);
 if not exists(select 1 from jsonb_array_elements(hist->'rows') v where (v->>'id')::uuid=qid and v->>'logistics_status'='PENDING') then raise exception 'Submitted history missing';end if;
 update public.shipping_preparations set status='DISPATCHED',dispatched_at=now() where quote_id=qid;
 hist=public.shipping_submitted_quote_history(base.user_id,false,'',null,null,1,50);
 if not exists(select 1 from jsonb_array_elements(hist->'rows') v where (v->>'id')::uuid=qid and v->>'logistics_status'='DISPATCHED') then raise exception 'Dispatched record must stay in history';end if;
 select id into other_id from auth.users where id<>base.user_id limit 1;
 hist=public.shipping_submitted_quote_history(other_id,false,'',null,null,1,50);
 if exists(select 1 from jsonb_array_elements(hist->'rows') v where (v->>'id')::uuid=qid) then raise exception 'Cross account history leak';end if;
 update public.shipping_preparations set created_at='2026-11-01 05:59:59+00' where quote_id=qid;
 hist=public.shipping_submitted_quote_history(base.user_id,false,'',date '2026-11-01',date '2026-11-30',1,50);
 if exists(select 1 from jsonb_array_elements(hist->'rows') v where (v->>'id')::uuid=qid) then raise exception 'Mexico midnight filter';end if;
 -- A missing selected rate rolls back the quote, children and preparation together.
 q=q||jsonb_build_object('id',bad,'packages',(select jsonb_agg(v||jsonb_build_object('id',gen_random_uuid(),'quote_id',bad)) from jsonb_array_elements(packages) v),
  'rates',(select jsonb_agg(v||jsonb_build_object('id',gen_random_uuid(),'quote_id',bad)) from jsonb_array_elements(rates) v),'best_rate_id',null);
 prep=prep||jsonb_build_object('quote_id',bad);
 begin
  perform public.submit_shipping_quote_snapshot(q,prep);
  raise exception 'Expected invalid rate rejection';
 exception when others then
  if sqlerrm='Expected invalid rate rejection' then raise;end if;
 end;
 if exists(select 1 from public.shipping_quotes where id=bad) then raise exception 'Orphan quotation persisted';end if;
 if has_function_privilege('anon','public.shipping_submitted_quote_history(uuid,boolean,text,date,date,integer,integer)','EXECUTE')
  or has_function_privilege('authenticated','public.submit_shipping_quote_snapshot(jsonb,jsonb)','EXECUTE') then raise exception 'Public RPC access';end if;
end $$;
rollback;

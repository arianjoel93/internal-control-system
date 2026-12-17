begin;
set local role service_role;
do $$
declare ids uuid[];r jsonb;marker text:='__DAILY_COST_VERIFY__';
begin
 select array_agg(id) into ids from (select id from public.shipping_preparations order by created_at limit 2) p;
 if cardinality(ids)<2 then raise exception 'Two existing preparations required for rollback fixture';end if;
 update public.shipping_preparations set order_name=marker,status='DISPATCHED',dispatched_at='2026-11-14T05:59:00Z',
 quoted_shipping_cost=100,actual_shipping_cost=case when id=ids[1] then 120 else 80 end,cost_currency='MXN',
 actual_cost_confirmed_at=clock_timestamp(),actual_cost_confirmed_by=submitted_by where id=any(ids);
 r:=public.shipping_preparation_cost_report('MXN',null,null,marker,1,1);
 if jsonb_array_length(r->'rows')<>1 or (r#>>'{summary,comparableCount}')::int<>2 then raise exception 'Pagination changed aggregates';end if;
 if (r#>>'{daily,0,day}')<>'2026-11-13' or (r#>>'{daily,0,quoted}')::numeric<>200 or (r#>>'{daily,0,actual}')::numeric<>200 then raise exception 'Daily sums or timezone failed';end if;
 if (r#>>'{summary,accuracyPct}')::numeric<>80 or (r#>>'{summary,absoluteErrorTotal}')::numeric<>40 or (r#>>'{summary,meanAbsoluteError}')::numeric<>20 then raise exception 'Opposite errors cancelled';end if;
 update public.shipping_preparations set dispatched_at='2026-11-15T18:00:00Z' where id=ids[2];
 r:=public.shipping_preparation_cost_report('MXN',null,null,marker,1,20);
 if jsonb_array_length(r->'daily')<>3 or r#>>'{daily,1,day}'<>'2026-11-14' or (r#>>'{daily,1,actual}')::numeric<>0 or (r#>>'{daily,1,count}')::int<>0 then raise exception 'Empty intermediate day not zero-filled';end if;
 r:=public.shipping_preparation_cost_report('MXN','2026-11-13','2026-11-13',marker,1,20);
 if jsonb_array_length(r->'daily')<>1 or (r#>>'{summary,accuracyPct}')::numeric<>83.3 then raise exception 'Date filter or weighted accuracy failed';end if;
 update public.shipping_preparations set cost_currency='USD' where id=ids[2];
 r:=public.shipping_preparation_cost_report('MXN',null,null,marker,1,20);
 if (r#>>'{summary,comparableCount}')::int<>1 then raise exception 'Currency mixed';end if;
 update public.shipping_preparations set actual_shipping_cost=0 where id=ids[1];
 r:=public.shipping_preparation_cost_report('MXN',null,null,marker,1,20);
 if (r#>>'{summary,accuracyPct}')::numeric<>0 then raise exception 'Zero actual with error failed';end if;
 update public.shipping_preparations set quoted_shipping_cost=0 where id=ids[1];
 r:=public.shipping_preparation_cost_report('MXN',null,null,marker,1,20);
 if (r#>>'{summary,accuracyPct}')::numeric<>100 then raise exception 'Perfect zero failed';end if;
 update public.shipping_preparations set actual_cost_confirmed_at=null where id=ids[1];
 r:=public.shipping_preparation_cost_report('MXN',null,null,marker,1,20);
 if r#>'{summary,accuracyPct}'<>'null'::jsonb or jsonb_array_length(r->'daily')<>0 then raise exception 'Unconfirmed expense included';end if;
end $$;
rollback;
select 'PASS: daily sums, Mexico dates, zero-fill, pagination independence, currency, non-cancelling accuracy, empty and zero costs. All test changes rolled back.' as verification;

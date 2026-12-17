begin;
set local role service_role;
do $$
declare p public.shipping_preparations%rowtype;q public.shipping_quotes%rowtype;r jsonb;marker text:='__COST_REPORT_VERIFY__';
begin
 select * into p from public.shipping_preparations limit 1;
 if not found then
  select * into q from public.shipping_quotes limit 1;
  if not found then raise exception 'No fixture available';end if;
  insert into public.shipping_preparations(quote_id,seller_id,submitted_by,seller_email,destination,proposal)
  values(q.id,q.user_id,q.user_id,q.user_email,q.destination,'{}') returning * into p;
 end if;
 update public.shipping_preparations set order_name=marker,status='DISPATCHED',dispatched_at='2026-11-13T18:00:00Z',
 quoted_shipping_cost=100,actual_shipping_cost=100,cost_currency='MXN',actual_cost_confirmed_at=null,actual_cost_confirmed_by=p.submitted_by where id=p.id;
 r:=public.shipping_preparation_cost_report('MXN',null,null,marker,1,20);
 if (r#>>'{summary,pendingCount}')::int<>1 or (r#>>'{summary,comparableCount}')::int<>0 then raise exception 'Unverified defaults included';end if;
 update public.shipping_preparations set actual_shipping_cost=120,actual_cost_confirmed_at=clock_timestamp(),actual_cost_confirmed_by=p.submitted_by where id=p.id;
 r:=public.shipping_preparation_cost_report('MXN',null,null,marker,1,20);
 if (r#>>'{summary,quotedTotal}')::numeric<>100 or (r#>>'{summary,actualTotal}')::numeric<>120 or (r#>>'{summary,difference}')::numeric<>20 then raise exception 'Cost comparison failed';end if;
 if (r#>>'{monthly,0,quoted}')::numeric<>100 or (r#>>'{monthly,0,actual}')::numeric<>120 then raise exception 'Monthly series failed';end if;
 update public.shipping_preparations set actual_shipping_cost=90,actual_cost_confirmed_at=clock_timestamp() where id=p.id;
 r:=public.shipping_preparation_cost_report('MXN',null,null,marker,1,20);
 if (r#>>'{summary,difference}')::numeric<>-10 then raise exception 'Negative difference failed';end if;
 update public.shipping_preparations set actual_shipping_cost=0,cost_currency='USD',actual_cost_confirmed_at=clock_timestamp() where id=p.id;
 r:=public.shipping_preparation_cost_report('USD',null,null,marker,1,20);
 if (r#>>'{summary,actualTotal}')::numeric<>0 or (r#>>'{summary,difference}')::numeric<>-100 then raise exception 'Zero cost failed';end if;
 r:=public.shipping_preparation_cost_report('MXN',null,null,marker,1,20);
 if (r->>'total')::int<>0 then raise exception 'Currencies mixed';end if;
 update public.shipping_preparations set dispatched_at='2026-11-14T05:59:00Z' where id=p.id;
 r:=public.shipping_preparation_cost_report('USD','2026-11-13','2026-11-13',marker,1,20);
 if (r->>'total')::int<>1 then raise exception 'Mexico date boundary failed';end if;
 update public.shipping_preparations set dispatched_at='2026-11-14T06:01:00Z' where id=p.id;
 r:=public.shipping_preparation_cost_report('USD','2026-11-13','2026-11-13',marker,1,20);
 if (r->>'total')::int<>0 then raise exception 'Exclusive end date failed';end if;
 if (select count(*) from public.shipping_preparation_events where preparation_id=p.id and action='COST_UPDATED')<3 then raise exception 'Cost audit failed';end if;
end $$;
rollback;
select 'Cost report, zero amounts, currency isolation, Mexico date boundaries and audit passed; all test changes rolled back' as verification;

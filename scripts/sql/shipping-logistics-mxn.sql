begin;
alter table public.shipping_preparations add column cost_conversion jsonb;
update public.shipping_preparations set
cost_conversion=jsonb_build_object('rate',18.6116,'date','2026-11-13','source','Frankfurter','originalCurrency',cost_currency,'originalQuoted',quoted_shipping_cost,'originalActual',actual_shipping_cost,'convertedAt',now()),
quoted_shipping_cost=round(coalesce((proposal#>>'{rate,raw_summary,fedexTotalAmount}')::numeric,quoted_shipping_cost)*18.6116+greatest(coalesce((proposal#>>'{rate,raw_summary,finalPackagingMaterialCost}')::numeric,0),coalesce((proposal#>>'{rate,raw_summary,finalPackagingMaterialCostPendingMxn}')::numeric,0)),2),
actual_shipping_cost=case when actual_cost_confirmed_at is null then round(coalesce((proposal#>>'{rate,raw_summary,fedexTotalAmount}')::numeric,quoted_shipping_cost)*18.6116+greatest(coalesce((proposal#>>'{rate,raw_summary,finalPackagingMaterialCost}')::numeric,0),coalesce((proposal#>>'{rate,raw_summary,finalPackagingMaterialCostPendingMxn}')::numeric,0)),2) else round(actual_shipping_cost*18.6116,2) end,
cost_currency='MXN',updated_at=now()
where cost_currency='USD';
commit;
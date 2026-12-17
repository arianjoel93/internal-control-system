-- Preserve the currently active legacy behavior until an administrator selects Sol.
alter table public.shipping_carrier_settings
  add column if not exists packing_engine text not null default 'LUNA_1_0';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.shipping_carrier_settings'::regclass
      and conname = 'shipping_carrier_settings_packing_engine_check'
  ) then
    alter table public.shipping_carrier_settings
      add constraint shipping_carrier_settings_packing_engine_check
      check (packing_engine in ('LUNA_1_0', 'SOL_1_1'));
  end if;
end $$;

comment on column public.shipping_carrier_settings.packing_engine is
  'Global packing algorithm for new quotes; existing quote snapshots remain unchanged.';

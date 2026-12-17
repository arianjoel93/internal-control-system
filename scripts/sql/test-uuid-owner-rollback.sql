begin;

do $$
declare owners uuid[];sample_user uuid;owner_uuid uuid;old_email text;blocked boolean:=false;r public.admin_module_permissions%rowtype;
begin
 select array_agg(id) into owners from public.admin_module_permissions where role='owner' and is_active;
 if cardinality(owners)<2 then raise exception 'Two active owners required for rollback test';end if;
 select user_id,email into owner_uuid,old_email from public.admin_module_permissions where id=owners[1];
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_uuid,'role','authenticated','email','unrelated@example.test')::text,true);
 if not private.is_tectronic_owner() then raise exception 'Active owner denied by UUID';end if;
 update public.admin_module_permissions set is_active=false where id=owners[1];
 if private.is_tectronic_owner() then raise exception 'Inactive owner bypassed UUID role check';end if;
 begin
  update public.admin_module_permissions set is_active=false where id=owners[2];
 exception when others then
  if sqlerrm not ilike '%Propietario activo%' then raise;end if;blocked:=true;
 end;
 if not blocked then raise exception 'Last active owner was not protected';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',gen_random_uuid(),'role','authenticated','email',old_email)::text,true);
 if private.is_tectronic_owner() then raise exception 'Matching email granted ownership to another UUID';end if;
 update public.admin_module_permissions set is_active=true where id=owners[1];
 create temporary table owner_auth_probe(id uuid,email text) on commit drop;
 create trigger owner_probe_sync after insert or update of email on owner_auth_probe for each row execute function public.sync_admin_module_permission_for_user();
 insert into owner_auth_probe values(owner_uuid,'owner-role-probe@example.test');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_uuid,'role','authenticated','email','owner-role-probe@example.test')::text,true);
 if not private.is_tectronic_owner() then raise exception 'Changing email lost owner role';end if;
 select p.user_id into sample_user from public.admin_module_permissions p where p.role not in ('owner','manager') limit 1;
 if sample_user is null then raise exception 'Operational user required for rollback test';end if;
 delete from public.admin_module_permission_items where user_id=sample_user;
 delete from public.admin_module_permissions where user_id=sample_user;
 insert into owner_auth_probe values(sample_user,'new-role-probe@example.test');
 select * into r from public.admin_module_permissions where user_id=sample_user;
 if r.role<>'sales_agent' or r.user_type<>'user' or r.can_access_supports then raise exception 'New identity inherited administrative access';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',sample_user,'role','authenticated','email',old_email)::text,true);
 if private.is_tectronic_owner() then raise exception 'Operational role inherited owner email privilege';end if;
end $$;
rollback;
select 'PASS UUID owners, inactive owner rejection, last-owner protection, email independence and least-privilege signup synchronization; all changes rolled back.' as verification;

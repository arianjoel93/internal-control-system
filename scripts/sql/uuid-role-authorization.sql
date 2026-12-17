begin;
-- Narrow authorization change: no new roles, ACL grants, policies, or triggers.
do $$ begin
 if not exists(select 1 from public.admin_module_permissions p join auth.users u on u.id=p.user_id where p.role='owner' and p.is_active) then raise exception 'An active owner linked to an Auth UUID is required';end if;
end $$;
create or replace function private.is_tectronic_owner() returns boolean language sql stable security definer set search_path=public,auth as $$
 select exists(select 1 from public.admin_module_permissions p where p.user_id=(select auth.uid()) and p.role='owner' and p.is_active is true);
$$;
create or replace function private.enforce_owner_permission_summary() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.role='owner' then
  new.user_type:='owner';new.can_access_supports:=true;new.can_access_inventory:=true;new.can_access_policies:=true;
  new.can_access_reports:=true;new.can_access_marketing:=true;new.can_access_forms:=true;new.can_access_shipping_quotes:=true;
 end if;
 new.can_access_purchases:=false;new.can_access_quoting:=false;new.can_access_calculator:=false;
 return new;
end;$$;
create or replace function public.sync_admin_module_permission_for_user() returns trigger language plpgsql security definer set search_path=public,auth as $$
declare target_permission_id uuid;
begin
 insert into public.admin_module_permissions(user_id,email,role,user_type,can_access_supports,can_access_inventory,can_access_policies,can_access_calculator,can_access_meeting_room)
 values(new.id,new.email,'sales_agent','user',false,false,false,false,false)
 on conflict(user_id) do update set email=excluded.email,updated_at=now()
 returning id into target_permission_id;
 insert into public.admin_module_permission_items(permission_id,user_id,module_key,can_access,visibility_scope)
 select target_permission_id,new.id,module_key,false,'own' from (values('supports'),('inventory'),('policies'),('calculator'),('meeting_room')) modules(module_key)
 on conflict(user_id,module_key) do update set permission_id=excluded.permission_id,updated_at=now();
 return new;
end;$$;
alter policy "owners can read all module permissions" on public.admin_module_permissions using ((select private.is_tectronic_owner()) or user_id=(select auth.uid()));
-- Retain module visibility/public published branches; replace only owner/admin predicates.
alter policy "shipping admins manage fedex zone matrix" on "public"."fedex_zone_matrix" using ((EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role in ('owner','manager')))) with check ((EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role in ('owner','manager'))));
alter policy "owners can read shipping quote settings" on "public"."shipping_quote_settings" using ((EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner')));
alter policy "owners can insert shipping quote settings" on "public"."shipping_quote_settings" with check ((EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner')));
alter policy "owners can update shipping quote settings" on "public"."shipping_quote_settings" using ((EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner'))) with check ((EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner')));
alter policy "shipping admins can manage product dimensions" on "public"."shipping_product_dimensions" using ((EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role in ('owner','manager')))) with check ((EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role in ('owner','manager'))));
alter policy "marketing reports read own or owner" on "public"."marketing_report_exports" using (((created_by = ( SELECT auth.uid() AS uid)) OR (EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner'))));
alter policy "forms read with module access or public published" on "public"."forms" using (((status = 'published'::text) OR (EXISTS ( SELECT 1
   FROM admin_module_permission_items items
  WHERE ((items.user_id = ( SELECT auth.uid() AS uid)) AND (items.module_key = 'forms'::text) AND items.can_access AND ((items.visibility_scope = 'all'::text) OR (forms.owner_user_id = ( SELECT auth.uid() AS uid)))))) OR (EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner'))));
alter policy "forms create with module access" on "public"."forms" with check (((owner_user_id = ( SELECT auth.uid() AS uid)) AND ((EXISTS ( SELECT 1
   FROM admin_module_permission_items items
  WHERE ((items.user_id = ( SELECT auth.uid() AS uid)) AND (items.module_key = 'forms'::text) AND items.can_access))) OR (EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner')))));
alter policy "forms update with module access" on "public"."forms" using (((EXISTS ( SELECT 1
   FROM admin_module_permission_items items
  WHERE ((items.user_id = ( SELECT auth.uid() AS uid)) AND (items.module_key = 'forms'::text) AND items.can_access AND ((items.visibility_scope = 'all'::text) OR (forms.owner_user_id = ( SELECT auth.uid() AS uid)))))) OR (EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner')))) with check ((owner_user_id = owner_user_id));
alter policy "shipping admins manage fedex postal ranges" on "public"."fedex_postal_ranges" using ((EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role in ('owner','manager')))) with check ((EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role in ('owner','manager'))));
alter policy "forms delete with module access" on "public"."forms" using (((owner_user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner'))));
alter policy "responses read with parent form access" on "public"."form_responses" using ((EXISTS ( SELECT 1
   FROM forms forms
  WHERE ((forms.id = form_responses.form_id) AND ((forms.owner_user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
           FROM admin_module_permission_items items
          WHERE ((items.user_id = ( SELECT auth.uid() AS uid)) AND (items.module_key = 'forms'::text) AND items.can_access AND (items.visibility_scope = 'all'::text)))) OR (EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner')))))));
alter policy "form notifications read visible" on "public"."form_notifications" using (((user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM forms forms
  WHERE ((forms.id = form_notifications.form_id) AND ((forms.owner_user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
           FROM admin_module_permission_items items
          WHERE ((items.user_id = ( SELECT auth.uid() AS uid)) AND (items.module_key = 'forms'::text) AND items.can_access AND (items.visibility_scope = 'all'::text)))) OR (EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner'))))))));
alter policy "form notifications update visible" on "public"."form_notifications" using (((user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM forms forms
  WHERE ((forms.id = form_notifications.form_id) AND ((forms.owner_user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
           FROM admin_module_permission_items items
          WHERE ((items.user_id = ( SELECT auth.uid() AS uid)) AND (items.module_key = 'forms'::text) AND items.can_access AND (items.visibility_scope = 'all'::text)))) OR (EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner')))))))) with check ((user_id = user_id));
alter policy "questions insert with parent form access" on "public"."form_questions" with check ((EXISTS ( SELECT 1
   FROM forms forms
  WHERE ((forms.id = form_questions.form_id) AND ((forms.owner_user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
           FROM admin_module_permission_items items
          WHERE ((items.user_id = ( SELECT auth.uid() AS uid)) AND (items.module_key = 'forms'::text) AND items.can_access AND (items.visibility_scope = 'all'::text)))) OR (EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner')))))));
alter policy "questions update with parent form access" on "public"."form_questions" using ((EXISTS ( SELECT 1
   FROM forms forms
  WHERE ((forms.id = form_questions.form_id) AND ((forms.owner_user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
           FROM admin_module_permission_items items
          WHERE ((items.user_id = ( SELECT auth.uid() AS uid)) AND (items.module_key = 'forms'::text) AND items.can_access AND (items.visibility_scope = 'all'::text)))) OR (EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner'))))))) with check ((EXISTS ( SELECT 1
   FROM forms forms
  WHERE ((forms.id = form_questions.form_id) AND ((forms.owner_user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
           FROM admin_module_permission_items items
          WHERE ((items.user_id = ( SELECT auth.uid() AS uid)) AND (items.module_key = 'forms'::text) AND items.can_access AND (items.visibility_scope = 'all'::text)))) OR (EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner')))))));
alter policy "questions delete with parent form access" on "public"."form_questions" using ((EXISTS ( SELECT 1
   FROM forms forms
  WHERE ((forms.id = form_questions.form_id) AND ((forms.owner_user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
           FROM admin_module_permission_items items
          WHERE ((items.user_id = ( SELECT auth.uid() AS uid)) AND (items.module_key = 'forms'::text) AND items.can_access AND (items.visibility_scope = 'all'::text)))) OR (EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role='owner')))))));
alter policy "shipping users can read product dimensions" on "public"."shipping_product_dimensions" using (((EXISTS ( SELECT 1
   FROM (admin_module_permission_items items
     JOIN admin_module_permissions permissions ON ((permissions.id = items.permission_id)))
  WHERE ((permissions.user_id = ( SELECT auth.uid() AS uid)) AND (permissions.is_active IS NOT FALSE) AND (items.module_key = 'shipping_quotes'::text) AND (items.can_access IS TRUE)))) OR (EXISTS (SELECT 1 FROM public.admin_module_permissions permissions WHERE permissions.user_id=(select auth.uid()) AND permissions.is_active is true AND permissions.role in ('owner','manager')))));
commit;

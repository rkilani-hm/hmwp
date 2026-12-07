CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  initial_status     text;
  v_phone            text;
  v_company          text;
  v_unit             text;
  v_floor            text;
  tenant_role_id     uuid;
  v_admin_created    boolean;
BEGIN
  -- Only server-set app metadata can mark an account as admin-provisioned;
  -- user metadata is supplied by whoever signs up and is never trusted here.
  v_admin_created := COALESCE(NEW.raw_app_meta_data->>'admin_created', '') = 'true';
  IF v_admin_created THEN
    initial_status := 'approved';
  ELSE
    initial_status := 'pending';
  END IF;

  v_phone   := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'phone',        '')), '');
  v_company := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'company_name', '')), '');
  v_unit    := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'unit',         '')), '');
  v_floor   := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'floor',        '')), '');

  INSERT INTO public.profiles (
    id, email, full_name, phone, company_name, unit, floor,
    account_status, account_approved_at
  )
  VALUES (
    NEW.id, NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.email),
    v_phone, v_company, v_unit, v_floor,
    initial_status,
    CASE WHEN initial_status = 'approved' THEN now() ELSE NULL END
  );

  IF NOT v_admin_created THEN
    SELECT id INTO tenant_role_id FROM public.roles WHERE name = 'tenant' LIMIT 1;
    IF tenant_role_id IS NULL THEN
      RAISE WARNING 'handle_new_user: tenant role missing from public.roles; user % has no role assigned', NEW.id;
    ELSE
      INSERT INTO public.user_roles (user_id, role_id)
      VALUES (NEW.id, tenant_role_id)
      ON CONFLICT (user_id, role_id) DO NOTHING;
    END IF;
  END IF;

  BEGIN
    IF NEW.raw_user_meta_data ? 'units'
       AND jsonb_typeof(NEW.raw_user_meta_data->'units') = 'array' THEN
      INSERT INTO public.tenant_units (tenant_id, unit, floor)
      SELECT NEW.id, NULLIF(TRIM(elem->>'unit'), ''), COALESCE(NULLIF(TRIM(elem->>'floor'), ''), '')
      FROM jsonb_array_elements(NEW.raw_user_meta_data->'units') AS elem
      WHERE NULLIF(TRIM(elem->>'unit'), '') IS NOT NULL
      ON CONFLICT (tenant_id, unit, floor) DO NOTHING;
    ELSIF v_unit IS NOT NULL THEN
      INSERT INTO public.tenant_units (tenant_id, unit, floor)
      VALUES (NEW.id, v_unit, COALESCE(v_floor, ''))
      ON CONFLICT (tenant_id, unit, floor) DO NOTHING;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'handle_new_user: failed to seed tenant_units for %: %', NEW.id, SQLERRM;
  END;

  RETURN NEW;
END;
$function$;

-- Internal lookup helpers: only SECURITY DEFINER callers and the service role use them.
REVOKE EXECUTE ON FUNCTION public.active_delegation_for(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.active_forward_for(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_delegation_origin(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_forward_origin(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.authorize_permit_approval(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.authorize_permit_approval(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.authorize_gate_pass_approval(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.active_delegation_for(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.active_forward_for(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_delegation_origin(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_forward_origin(uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.authorize_permit_approval(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.authorize_permit_approval(uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.authorize_gate_pass_approval(uuid, uuid, text) TO service_role;

-- Role checks answer only for the caller (admins / server may check anyone).
CREATE OR REPLACE FUNCTION public.can_approve_amendment(p_user uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (auth.uid() IS NULL OR p_user = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role))
    AND EXISTS (SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.user_id = p_user AND (r.name = 'admin' OR r.name ILIKE '%health_safety%' OR r.name ILIKE '%health%safety%'));
$function$;

CREATE OR REPLACE FUNCTION public.can_submit_on_behalf(p_user uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select (auth.uid() is null or p_user = auth.uid() or public.has_role(auth.uid(), 'admin'::app_role))
    and exists (
      select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
      where ur.user_id = p_user
        and (r.name = 'admin' or r.name ilike '%client_relations%' or r.name ilike '%customer_service%'
             or r.name = 'on_behalf_requester'));
$function$;
REVOKE EXECUTE ON FUNCTION public.can_approve_amendment(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_submit_on_behalf(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_approve_amendment(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_submit_on_behalf(uuid) TO authenticated, service_role;

-- New permits / gate passes cannot be created in a decided state.
DROP POLICY IF EXISTS "Users can create permits" ON public.work_permits;
CREATE POLICY "Users can create permits" ON public.work_permits FOR INSERT TO authenticated
WITH CHECK (
  (current_user_account_status() = 'approved'::text)
  AND ((requester_id = auth.uid()) OR (can_submit_on_behalf(auth.uid()) AND (created_on_behalf_by = auth.uid())))
  AND status NOT IN ('approved'::permit_status, 'rejected'::permit_status, 'closed'::permit_status,
                     'cancelled'::permit_status, 'superseded'::permit_status)
);

DROP POLICY IF EXISTS "Users can create gate passes" ON public.gate_passes;
CREATE POLICY "Users can create gate passes" ON public.gate_passes FOR INSERT TO authenticated
WITH CHECK (
  (current_user_account_status() = 'approved'::text)
  AND ((requester_id = auth.uid()) OR (can_submit_on_behalf(auth.uid()) AND (created_on_behalf_by = auth.uid())))
  AND status NOT IN ('approved', 'rejected', 'completed', 'cancelled', 'closed')
);

-- Workflow audit rows: written by the server; admins may only write as themselves.
DROP POLICY IF EXISTS "Authenticated can insert audit" ON public.permit_workflow_audit;
CREATE POLICY "Admins can insert own audit" ON public.permit_workflow_audit FOR INSERT TO authenticated
WITH CHECK (modified_by = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'admin'::app_role)));
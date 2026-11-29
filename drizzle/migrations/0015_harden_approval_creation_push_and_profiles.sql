-- Ad-hoc requests start unsigned and unresolved. The RPC already derives the
-- caller's active role; repeat that invariant for any direct client insert.
DROP POLICY IF EXISTS "Requester inserts own adhoc request" ON public.permit_adhoc_approvals;
CREATE POLICY "Requester inserts own adhoc request"
ON public.permit_adhoc_approvals FOR INSERT TO authenticated
WITH CHECK (
  requested_by_user_id = (select auth.uid())
  AND status = 'pending'
  AND comments IS NULL
  AND signature IS NULL
  AND signature_hash IS NULL
  AND auth_method IS NULL
  AND approved_at IS NULL
  AND public.get_my_action_role(permit_id) IS NOT NULL
  AND requested_by_role = public.get_my_action_role(permit_id)
);

-- Amendments likewise start pending; only the trusted resolver can resolve them.
DROP POLICY IF EXISTS "amendments_insert" ON public.permit_amendments;
CREATE POLICY "amendments_insert"
ON public.permit_amendments FOR INSERT TO authenticated
WITH CHECK (
  requested_by = (select auth.uid())
  AND status = 'pending'
  AND resolved_by IS NULL
  AND resolved_by_name IS NULL
  AND resolved_at IS NULL
  AND resolution_comment IS NULL
  AND (
    public.is_non_tenant_staff((select auth.uid()))
    OR EXISTS (
      SELECT 1 FROM public.work_permits wp
      WHERE wp.id = permit_amendments.permit_id
        AND wp.requester_id = (select auth.uid())
    )
  )
);

-- Push endpoints are outbound request destinations, so accept only HTTPS URLs
-- on the browser vendors' documented push-service hosts (optionally port 443).
CREATE OR REPLACE FUNCTION public.validate_push_subscription_endpoint()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
BEGIN
  NEW.endpoint := trim(NEW.endpoint);
  IF lower(NEW.endpoint) !~ '^https://(([a-z0-9-]+\.)+googleapis\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com|([a-z0-9-]+\.)+push\.services\.mozilla\.com)(:443)?/' THEN
    RAISE EXCEPTION 'Unsupported web push endpoint';
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.validate_push_subscription_endpoint() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS validate_push_subscription_endpoint ON public.push_subscriptions;
CREATE TRIGGER validate_push_subscription_endpoint
BEFORE INSERT OR UPDATE ON public.push_subscriptions
FOR EACH ROW EXECUTE FUNCTION public.validate_push_subscription_endpoint();

-- RLS cannot reference OLD directly. This narrowly scoped helper compares the
-- proposed values with the caller's current row, bypassing RLS only for that
-- comparison and returning no profile data.
CREATE OR REPLACE FUNCTION public.self_profile_privileged_fields_unchanged(
  p_id uuid,
  p_account_status text,
  p_is_active boolean,
  p_is_vip boolean,
  p_company_id uuid,
  p_company_name text,
  p_department_id uuid,
  p_actor_type text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT p_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = p_id
        AND p.account_status IS NOT DISTINCT FROM p_account_status
        AND p.is_active IS NOT DISTINCT FROM p_is_active
        AND p.is_vip IS NOT DISTINCT FROM p_is_vip
        AND p.company_id IS NOT DISTINCT FROM p_company_id
        AND p.company_name IS NOT DISTINCT FROM p_company_name
        AND p.department_id IS NOT DISTINCT FROM p_department_id
        AND p.actor_type IS NOT DISTINCT FROM p_actor_type
    );
$function$;
REVOKE ALL ON FUNCTION public.self_profile_privileged_fields_unchanged(uuid, text, boolean, boolean, uuid, text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.self_profile_privileged_fields_unchanged(uuid, text, boolean, boolean, uuid, text, uuid, text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE TO authenticated
USING (id = (select auth.uid()))
WITH CHECK (
  id = (select auth.uid())
  AND (
    (select public.has_role((select auth.uid()), 'admin'::public.app_role))
    OR public.self_profile_privileged_fields_unchanged(
      id, account_status, is_active, is_vip, company_id, company_name, department_id, actor_type
    )
  )
);

-- Tenant activity report (admin screen: "Tenant Activity").
--
-- Admins need one view of every TENANT user with their real last-activity
-- signal. The only reliable recorded signal is auth.users.last_sign_in_at,
-- which the browser client cannot read under RLS — hence a SECURITY DEFINER
-- RPC, gated to admins via has_role(), mirroring get_user_activation_status().
--
-- "Tenant" = user_roles → roles.name = 'tenant' (staff/approvers excluded).
-- Status is derived on the client from the returned fields:
--   disabled  = is_active = false
--   never     = last_sign_in_at IS NULL (invited, never signed in)
--   active    = signed in within the last 30 days
--   dormant   = signed in, but longer ago than that
--
-- The owner's two personal TEST tenant accounts are excluded from this list
-- by request (they remain in the database; this only hides them from the
-- Tenant Activity screen / exports).

CREATE OR REPLACE FUNCTION public.get_tenant_activity()
RETURNS TABLE (
  id                 uuid,
  full_name          text,
  email              text,
  company_name       text,
  unit               text,
  is_active          boolean,
  created_at         timestamptz,
  last_sign_in_at    timestamptz,
  invitation_sent_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p.id,
         p.full_name,
         p.email,
         p.company_name,
         p.unit,
         p.is_active,
         p.created_at,
         u.last_sign_in_at,
         p.invitation_sent_at
  FROM public.profiles p
  JOIN public.user_roles ur ON ur.user_id = p.id
  JOIN public.roles r        ON r.id = ur.role_id AND r.name = 'tenant'
  LEFT JOIN auth.users u      ON u.id = p.id
  WHERE public.has_role(auth.uid(), 'admin')
    -- Owner's personal test accounts — hidden from the report by request.
    AND lower(p.email) NOT IN ('rkilani2005@gmail.com', 'rkilani@gmail.com')
  ORDER BY u.last_sign_in_at DESC NULLS LAST, p.full_name;
$$;

GRANT EXECUTE ON FUNCTION public.get_tenant_activity() TO authenticated;

COMMENT ON FUNCTION public.get_tenant_activity() IS
  'Admin-only tenant activity report: every tenant-role user with '
  'last_sign_in_at (from auth.users), is_active, company/unit and invite '
  'timestamp. Status (active/dormant/never/disabled) is derived client-side. '
  'Excludes the owner''s two personal test accounts.';

NOTIFY pgrst, 'reload schema';

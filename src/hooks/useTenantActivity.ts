import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export interface TenantActivityRow {
  id: string;
  full_name: string | null;
  email: string;
  company_name: string | null;
  unit: string | null;
  is_active: boolean;
  created_at: string;
  last_sign_in_at: string | null;
  invitation_sent_at: string | null;
}

export type TenantStatus = 'active' | 'dormant' | 'never' | 'disabled';

/** Number of days since last sign-in within which a tenant counts as "Active". */
export const ACTIVE_WITHIN_DAYS = 30;

/**
 * Derive an activity status from a tenant row.
 *   disabled → account deactivated (is_active = false)
 *   never    → invited but never signed in (last_sign_in_at IS NULL)
 *   active   → signed in within ACTIVE_WITHIN_DAYS
 *   dormant  → signed in, but longer ago than that
 */
export function tenantStatus(r: TenantActivityRow): TenantStatus {
  if (!r.is_active) return 'disabled';
  if (!r.last_sign_in_at) return 'never';
  const days = (Date.now() - new Date(r.last_sign_in_at).getTime()) / 86_400_000;
  return days <= ACTIVE_WITHIN_DAYS ? 'active' : 'dormant';
}

/**
 * Admin-only tenant activity roster. Backed by get_tenant_activity(), which
 * reads auth.users.last_sign_in_at (not reachable from the client under RLS)
 * and excludes the owner's two personal test accounts.
 */
export function useTenantActivity() {
  const { user, hasRole } = useAuth();
  return useQuery({
    queryKey: ['tenant-activity'],
    enabled: !!user && hasRole('admin'),
    queryFn: async (): Promise<TenantActivityRow[]> => {
      const { data, error } = await supabase.rpc('get_tenant_activity' as any);
      if (error) throw error;
      return (data ?? []) as TenantActivityRow[];
    },
  });
}

import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { applyPermitFilters, type PermitListFilters } from './useWorkPermits/listQuery';

// RLS-scoped exact counts for the All Permits header + tabs. Applies the same
// filters as the list (via the shared applyPermitFilters) so the Active /
// Archived totals always match what the list query returns, past the 1000-row
// page cap.
export function usePermitListCounts(filters: PermitListFilters) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['work-permits', 'list-counts', filters],
    enabled: !!user,
    queryFn: async () => {
      const count = async (archived: boolean) => {
        const base = supabase.from('work_permits').select('id', { count: 'exact', head: true });
        const q = applyPermitFilters(base, filters, archived);
        const { count: c, error } = await q;
        if (error) throw error;
        return c ?? 0;
      };
      const [active, archived] = await Promise.all([count(false), count(true)]);
      return { active, archived };
    },
  });
}

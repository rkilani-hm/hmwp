import { supabase } from '@/integrations/supabase/client';
import { NON_PENDING_PERMIT_STATUSES } from '@/lib/pendingPermitFilter';
import type { WorkPermit } from './_shared';

/**
 * Filter set for the All Permits list. Shared by the paged list query
 * (useWorkPermitsPage), the tab/header count query (usePermitListCounts) and
 * the "export everything that matches" helper (fetchAllMatchingPermits) so all
 * three apply IDENTICAL server-side predicates and never drift.
 *
 * - search           : case-insensitive contains over permit_no / contractor_name / work_description
 * - status           : 'all' | 'pending' (all non-terminal) | a specific permit_status
 * - company / unit    : free-text, case-insensitive contains ('' = no constraint)
 * - workTypeId        : 'all' | work_types.id
 * - purpose           : 'all' | request_category
 * - scope             : 'all' | 'internal' (is_internal = true) | 'external' (is_internal NULL/false)
 * - dateFrom / dateTo : permits whose work window overlaps [dateFrom, dateTo]
 */
export interface PermitListFilters {
  search: string;
  status: string;
  company: string;
  unit: string;
  workTypeId: string;
  purpose: string;
  scope: 'all' | 'internal' | 'external';
  dateFrom: string;
  dateTo: string;
}

export const DEFAULT_PERMIT_FILTERS: PermitListFilters = {
  search: '',
  status: 'all',
  company: '',
  unit: '',
  workTypeId: 'all',
  purpose: 'all',
  scope: 'all',
  dateFrom: '',
  dateTo: '',
};

// Strip PostgREST filter-tree metacharacters so free-text input can't break
// the generated query string or inject wildcards.
const sanitize = (v: string) => v.trim().replace(/[,()*%\\]/g, ' ').trim();

/**
 * Applies the shared WHERE predicates to a PostgREST query builder and returns
 * it. Typed loosely because the supabase-js builder's column-name unions make a
 * precise generic impractical here; every call site keeps its own typing on the
 * awaited result.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyPermitFilters(query: any, f: PermitListFilters, archived: boolean) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q: any = archived ? query.eq('is_archived', true) : query.not('is_archived', 'is', true);

  const s = sanitize(f.search);
  if (s) {
    const p = `%${s}%`;
    q = q.or(`permit_no.ilike.${p},contractor_name.ilike.${p},work_description.ilike.${p}`);
  }

  if (f.status === 'pending') {
    q = q.not('status', 'in', `(${NON_PENDING_PERMIT_STATUSES.join(',')})`);
  } else if (f.status !== 'all') {
    q = q.eq('status', f.status);
  }

  const company = sanitize(f.company);
  if (company) q = q.ilike('contractor_name', `%${company}%`);
  const unit = sanitize(f.unit);
  if (unit) q = q.ilike('unit', `%${unit}%`);

  if (f.workTypeId !== 'all') q = q.eq('work_type_id', f.workTypeId);
  if (f.purpose !== 'all') q = q.eq('request_category', f.purpose);

  if (f.scope === 'internal') q = q.eq('is_internal', true);
  else if (f.scope === 'external') q = q.or('is_internal.is.null,is_internal.eq.false');

  // work_date_from / work_date_to are NOT NULL, so range-overlap is exact:
  // permit overlaps [from, to] iff work_date_to >= from AND work_date_from <= to.
  if (f.dateFrom) q = q.gte('work_date_to', f.dateFrom);
  if (f.dateTo) q = q.lte('work_date_from', f.dateTo);

  return q;
}

// Minimal column set needed by the CSV export (keeps the payload small).
const EXPORT_SELECT =
  'permit_no,status,contractor_name,requester_name,work_location,unit,floor,work_date_from,work_date_to,work_description,created_at,work_types(name)';

/**
 * Fetches EVERY permit matching the filters (looping past the 1000-row
 * PostgREST page cap), newest first, up to `cap` rows — used for CSV export so
 * the download reflects the full result set, not just the current page.
 */
export async function fetchAllMatchingPermits(
  f: PermitListFilters,
  archived: boolean,
  cap = 5000,
): Promise<WorkPermit[]> {
  const pageSize = 1000;
  const out: WorkPermit[] = [];
  for (let page = 0; out.length < cap; page++) {
    const from = page * pageSize;
    const to = from + pageSize - 1;
    const base = supabase.from('work_permits').select(EXPORT_SELECT);
    const q = applyPermitFilters(base, f, archived)
      .order('created_at', { ascending: false })
      .range(from, to);
    const { data, error } = await q;
    if (error) throw error;
    const batch = (data ?? []) as unknown as WorkPermit[];
    out.push(...batch);
    if (batch.length < pageSize) break;
  }
  return out.slice(0, cap);
}

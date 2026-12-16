import { useState, useEffect, useMemo } from 'react';
import { PermitCard } from '@/components/PermitCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  useWorkPermitsPage,
  useWorkTypes,
  fetchAllMatchingPermits,
  type PermitListFilters,
} from '@/hooks/useWorkPermits';
import { usePermitListCounts } from '@/hooks/usePermitListCounts';
import { useDebounce } from '@/hooks/useDebounce';
import {
  useArchiveWorkPermit,
  useRestoreWorkPermit,
  useHardDeleteWorkPermit,
  useBulkArchiveWorkPermits,
  useBulkHardDeleteWorkPermits,
} from '@/hooks/useDeleteWorkPermit';
import { AdminDeleteDialog } from '@/components/AdminDeleteDialog';
import { PermitStatus, statusLabels } from '@/types/workPermit';
import { Search, Filter, Plus, LayoutGrid, List, Loader2, Archive, Download, X } from 'lucide-react';
import { exportRowsToCsv } from '@/utils/csvExport';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

interface PermitsListProps {
  currentRole: string;
}

// request_category (the "purpose" chosen in the request wizard) -> display label.
// Mirrors the purpose cards in PurposeSelection; 'work_permit'/'other' are legacy.
const PURPOSE_LABELS: Record<string, string> = {
  gate_pass: 'Material Gate Pass',
  maintenance: 'Maintenance & Repairs',
  unit_modification: 'Unit Modifications',
  tenant_fitout: 'New Tenant Fit-out',
  photoshoot: 'Photo Shoot',
  work_permit: 'Work Permit',
  other: 'Other',
};
const PURPOSE_ORDER = [
  'gate_pass',
  'maintenance',
  'unit_modification',
  'tenant_fitout',
  'photoshoot',
  'work_permit',
  'other',
];

const PAGE_SIZE = 24;
const EXPORT_CAP = 5000;

const CSV_COLUMNS = [
  { header: 'Permit No', accessor: 'permit_no' },
  { header: 'Status', accessor: 'status' },
  { header: 'Contractor', accessor: 'contractor_name' },
  { header: 'Requester', accessor: (p: any) => p.requester_name || '' },
  { header: 'Work Type', accessor: (p: any) => p.work_types?.name || '' },
  { header: 'Location', accessor: 'work_location' },
  { header: 'Unit', accessor: 'unit' },
  { header: 'Floor', accessor: 'floor' },
  { header: 'Date From', accessor: 'work_date_from' },
  { header: 'Date To', accessor: 'work_date_to' },
  { header: 'Description', accessor: 'work_description' },
  { header: 'Created', accessor: 'created_at' },
];

export default function PermitsList({ currentRole }: PermitsListProps) {
  const navigate = useNavigate();
  const { roles } = useAuth();
  const isAdmin = roles.includes('admin');
  const [searchParams, setSearchParams] = useSearchParams();

  // Raw input state (debounced before hitting the server for text filters).
  const [searchInput, setSearchInput] = useState('');
  const [companyInput, setCompanyInput] = useState('');
  const [unitInput, setUnitInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, 300);
  const debouncedCompany = useDebounce(companyInput, 300);
  const debouncedUnit = useDebounce(unitInput, 300);

  // Immediate (dropdown / date) filters.
  const [statusFilter, setStatusFilter] = useState<PermitStatus | 'all' | 'pending'>('all');
  const [workTypeFilter, setWorkTypeFilter] = useState<string>('all');
  const [purposeFilter, setPurposeFilter] = useState<string>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'internal' | 'external'>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<'active' | 'archived'>('active');
  const [page, setPage] = useState(1);
  const [isExporting, setIsExporting] = useState(false);

  const { data: workTypes } = useWorkTypes();

  // Initialize status filter from URL params.
  useEffect(() => {
    const statusParam = searchParams.get('status');
    if (
      statusParam === 'pending' ||
      statusParam === 'approved' ||
      statusParam === 'rejected' ||
      statusParam === 'closed'
    ) {
      setStatusFilter(statusParam);
    }
  }, [searchParams]);

  const handleStatusChange = (value: string) => {
    setStatusFilter(value as PermitStatus | 'all' | 'pending');
    if (value === 'all') {
      searchParams.delete('status');
    } else {
      searchParams.set('status', value);
    }
    setSearchParams(searchParams);
  };

  const filters: PermitListFilters = useMemo(
    () => ({
      search: debouncedSearch,
      status: statusFilter,
      company: debouncedCompany,
      unit: debouncedUnit,
      workTypeId: workTypeFilter,
      purpose: purposeFilter,
      scope: scopeFilter,
      dateFrom,
      dateTo,
    }),
    [
      debouncedSearch,
      statusFilter,
      debouncedCompany,
      debouncedUnit,
      workTypeFilter,
      purposeFilter,
      scopeFilter,
      dateFrom,
      dateTo,
    ],
  );

  // Any filter change resets to page 1 and clears the (page-scoped) selection.
  useEffect(() => {
    setPage(1);
    setSelectedIds(new Set());
  }, [filters]);

  const { data: serverCounts } = usePermitListCounts(filters);

  // The Archived tab only renders while it has matches; if a filter empties it
  // while the user is viewing it, snap back to Active so they aren't stranded.
  useEffect(() => {
    if (activeTab === 'archived' && serverCounts && serverCounts.archived === 0) {
      setActiveTab('active');
      setPage(1);
    }
  }, [serverCounts, activeTab]);

  const {
    data: pageData,
    isLoading,
    isError,
    isFetching,
  } = useWorkPermitsPage(filters, activeTab === 'archived', page, PAGE_SIZE);

  const rows = pageData?.rows ?? [];
  const activeTotal =
    serverCounts?.active ?? (activeTab === 'active' ? pageData?.count ?? 0 : 0);
  const archivedTotal =
    serverCounts?.archived ?? (activeTab === 'archived' ? pageData?.count ?? 0 : 0);
  const currentTotal = activeTab === 'archived' ? archivedTotal : activeTotal;
  const totalPages = Math.max(1, Math.ceil(currentTotal / PAGE_SIZE));

  const anyFilterActive =
    !!searchInput ||
    statusFilter !== 'all' ||
    !!companyInput ||
    !!unitInput ||
    workTypeFilter !== 'all' ||
    purposeFilter !== 'all' ||
    scopeFilter !== 'all' ||
    !!dateFrom ||
    !!dateTo;

  const clearFilters = () => {
    setSearchInput('');
    setCompanyInput('');
    setUnitInput('');
    setStatusFilter('all');
    setWorkTypeFilter('all');
    setPurposeFilter('all');
    setScopeFilter('all');
    setDateFrom('');
    setDateTo('');
    searchParams.delete('status');
    setSearchParams(searchParams);
  };

  const goToPage = (n: number) => {
    setSelectedIds(new Set());
    setPage(Math.min(Math.max(1, n), totalPages));
  };

  const handleTabChange = (value: string) => {
    setActiveTab(value as 'active' | 'archived');
    setSelectedIds(new Set());
    setPage(1);
  };

  const handleExport = async () => {
    try {
      setIsExporting(true);
      const all = await fetchAllMatchingPermits(filters, activeTab === 'archived', EXPORT_CAP);
      if (currentTotal > EXPORT_CAP) {
        toast.warning(
          `Export limited to the first ${EXPORT_CAP.toLocaleString()} of ${currentTotal.toLocaleString()} matching permits.`,
        );
      }
      exportRowsToCsv(`permits-${format(new Date(), 'yyyy-MM-dd')}.csv`, all, CSV_COLUMNS);
    } catch {
      toast.error('Export failed. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = (list: any[]) => {
    const ids = list.map((p) => p.id);
    const allSelected = ids.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (allSelected ? next.delete(id) : next.add(id)));
      return next;
    });
  };

  const getSelectedPermits = (list: any[]) =>
    list
      .filter((p) => selectedIds.has(p.id))
      .map((p) => ({
        id: p.id,
        permit_no: p.permit_no,
        requester_name: p.requester_name || p.contractor_name,
      }));

  const archivePermit = useArchiveWorkPermit();
  const restorePermit = useRestoreWorkPermit();
  const hardDeletePermit = useHardDeleteWorkPermit();
  const bulkArchive = useBulkArchiveWorkPermits();
  const bulkHardDelete = useBulkHardDeleteWorkPermits();

  const handleBulkArchive = (list: any[]) => {
    const selected = getSelectedPermits(list);
    bulkArchive.mutate(selected, { onSuccess: () => setSelectedIds(new Set()) });
  };

  const handleBulkHardDelete = (list: any[]) => {
    const selected = getSelectedPermits(list);
    bulkHardDelete.mutate(selected, { onSuccess: () => setSelectedIds(new Set()) });
  };

  const statusOptions: (PermitStatus | 'all' | 'pending')[] = [
    'all', 'pending', 'draft', 'submitted', 'under_review',
    'pending_pm', 'pending_it', 'approved', 'rejected', 'closed',
  ];

  const renderPagination = () => {
    if (currentTotal === 0) return null;
    const start = (page - 1) * PAGE_SIZE + 1;
    const end = Math.min(page * PAGE_SIZE, currentTotal);
    return (
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 mt-4 border-t">
        <p className="text-sm text-muted-foreground">
          Showing {start}–{end} of {currentTotal}
          {isFetching && <Loader2 className="inline w-3.5 h-3.5 ml-2 animate-spin" />}
        </p>
        {totalPages > 1 && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || isFetching}
              onClick={() => goToPage(page - 1)}
            >
              Previous
            </Button>
            <span className="text-sm text-muted-foreground">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || isFetching}
              onClick={() => goToPage(page + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </div>
    );
  };

  const renderPermitGrid = (list: any[], isArchivedView = false) => {
    if (list.length === 0) {
      return (
        <div className="text-center py-12">
          <p className="text-muted-foreground">
            {isArchivedView ? 'No archived permits.' : 'No permits found matching your criteria.'}
          </p>
        </div>
      );
    }

    return (
      <>
        {/* Bulk actions bar */}
        {isAdmin && selectedIds.size > 0 && (
          <div className="flex items-center gap-3 p-3 bg-muted rounded-lg mb-4">
            <span className="text-sm font-medium">{selectedIds.size} selected</span>
            {!isArchivedView && (
              <AdminDeleteDialog
                title="Archive Selected Permits"
                description={`Are you sure you want to archive ${selectedIds.size} permit(s)? They can be restored later.`}
                onConfirm={() => handleBulkArchive(list)}
                isPending={bulkArchive.isPending}
                actionLabel={`Archive ${selectedIds.size} Selected`}
                actionIcon="archive"
                destructive={false}
              />
            )}
            {isArchivedView && (
              <AdminDeleteDialog
                title="Permanently Delete Selected"
                description={`Are you sure you want to permanently delete ${selectedIds.size} permit(s)? This action cannot be undone.`}
                onConfirm={() => handleBulkHardDelete(list)}
                isPending={bulkHardDelete.isPending}
                actionLabel={`Delete ${selectedIds.size} Permanently`}
                actionIcon="delete"
              />
            )}
            <Button variant="ghost" size="sm" onClick={() => setSelectedIds(new Set())}>
              Clear Selection
            </Button>
          </div>
        )}

        {/* Select all on this page */}
        {isAdmin && list.length > 0 && (
          <div className="flex items-center gap-2 mb-3">
            <Checkbox
              checked={list.every((p) => selectedIds.has(p.id))}
              onCheckedChange={() => toggleSelectAll(list)}
            />
            <span className="text-sm text-muted-foreground">Select all on this page</span>
          </div>
        )}

        <div
          className={cn(
            viewMode === 'grid' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'space-y-3',
          )}
        >
          {list.map((permit: any) => (
            <div key={permit.id} className="relative">
              {isAdmin && (
                <div className="absolute top-2 left-2 z-10" onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    checked={selectedIds.has(permit.id)}
                    onCheckedChange={() => toggleSelect(permit.id)}
                  />
                </div>
              )}
              <PermitCard
                permit={{
                  id: permit.id,
                  permitNo: permit.permit_no,
                  status: permit.status as PermitStatus,
                  contractorName: permit.contractor_name,
                  workDescription: permit.work_description,
                  workTypeName: permit.work_types?.name || 'General',
                  workDateFrom: permit.work_date_from,
                  workDateTo: permit.work_date_to,
                  createdAt: permit.created_at,
                  unit: permit.unit,
                  floor: permit.floor,
                  workLocation: permit.work_location,
                  workTimeFrom: permit.work_time_from,
                  workTimeTo: permit.work_time_to,
                  attachments: permit.attachments || [],
                }}
                onClick={() => navigate(`/permits/${permit.id}`)}
              />
              {isAdmin && (
                <div
                  className="absolute top-2 right-2 z-10 flex gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  {!isArchivedView ? (
                    <AdminDeleteDialog
                      title="Archive Work Permit"
                      description={`Archive permit ${permit.permit_no}? It can be restored later.`}
                      onConfirm={() =>
                        archivePermit.mutate({
                          id: permit.id,
                          permit_no: permit.permit_no,
                          requester_name: permit.requester_name || permit.contractor_name,
                        })
                      }
                      isPending={archivePermit.isPending}
                      variant="icon"
                      actionIcon="archive"
                      destructive={false}
                    />
                  ) : (
                    <>
                      <AdminDeleteDialog
                        title="Restore Work Permit"
                        description={`Restore permit ${permit.permit_no} back to active?`}
                        onConfirm={() =>
                          restorePermit.mutate({
                            id: permit.id,
                            permit_no: permit.permit_no,
                            requester_name: permit.requester_name || permit.contractor_name,
                          })
                        }
                        isPending={restorePermit.isPending}
                        variant="icon"
                        actionLabel="Restore"
                        actionIcon="restore"
                        destructive={false}
                      />
                      <AdminDeleteDialog
                        title="Permanently Delete"
                        description={`Permanently delete permit ${permit.permit_no}? This cannot be undone.`}
                        onConfirm={() =>
                          hardDeletePermit.mutate({
                            id: permit.id,
                            permit_no: permit.permit_no,
                            requester_name: permit.requester_name || permit.contractor_name,
                          })
                        }
                        isPending={hardDeletePermit.isPending}
                        variant="icon"
                        actionIcon="delete"
                      />
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </>
    );
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-bold">
            {currentRole === 'tenant' ? 'My Permits' : 'All Permits'}
          </h1>
          <p className="text-muted-foreground mt-1">
            {activeTotal} active permit{activeTotal !== 1 ? 's' : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleExport} disabled={currentTotal === 0 || isExporting}>
            {isExporting ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Download className="w-4 h-4 mr-2" />
            )}
            Export CSV
          </Button>
          {currentRole === 'tenant' && (
            <Button asChild className="bg-accent text-accent-foreground hover:bg-accent/90">
              <Link to="/new-permit">
                <Plus className="w-4 h-4 mr-2" />
                New Permit
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Search + view toggle */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search permits..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex border rounded-lg p-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setViewMode('grid')}
            className={cn('px-3', viewMode === 'grid' && 'bg-muted')}
          >
            <LayoutGrid className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setViewMode('list')}
            className={cn('px-3', viewMode === 'list' && 'bg-muted')}
          >
            <List className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Advanced filters: status, company, unit, work type, purpose, internal/external, date range */}
      <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3">
        <div className="flex flex-wrap items-center gap-3">
          <Select value={statusFilter} onValueChange={handleStatusChange}>
            <SelectTrigger className="w-full sm:w-48">
              <Filter className="w-4 h-4 mr-2" />
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="pending">All Pending</SelectItem>
              {statusOptions.slice(2).map((status) => (
                <SelectItem key={status} value={status}>
                  {statusLabels[status as PermitStatus]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            placeholder="Company…"
            value={companyInput}
            onChange={(e) => setCompanyInput(e.target.value)}
            className="w-full sm:w-48"
            aria-label="Filter by company"
          />

          <Input
            placeholder="Unit…"
            value={unitInput}
            onChange={(e) => setUnitInput(e.target.value)}
            className="w-full sm:w-32"
            aria-label="Filter by unit"
          />

          <Select value={workTypeFilter} onValueChange={setWorkTypeFilter}>
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue placeholder="Work Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Work Types</SelectItem>
              {(workTypes ?? []).map((wt) => (
                <SelectItem key={wt.id} value={wt.id}>
                  {wt.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={purposeFilter} onValueChange={setPurposeFilter}>
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue placeholder="Purpose" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Purposes</SelectItem>
              {PURPOSE_ORDER.map((p) => (
                <SelectItem key={p} value={p}>
                  {PURPOSE_LABELS[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={scopeFilter}
            onValueChange={(v) => setScopeFilter(v as 'all' | 'internal' | 'external')}
          >
            <SelectTrigger className="w-full sm:w-44">
              <SelectValue placeholder="Internal / External" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Internal &amp; External</SelectItem>
              <SelectItem value="external">External (Tenant)</SelectItem>
              <SelectItem value="internal">Internal (Al Hamra)</SelectItem>
            </SelectContent>
          </Select>

          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full sm:w-40"
              aria-label="Work date from"
            />
            <span className="text-sm text-muted-foreground">to</span>
            <Input
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full sm:w-40"
              aria-label="Work date to"
            />
          </div>

          {anyFilterActive && (
            <Button variant="ghost" size="sm" onClick={clearFilters} className="ml-auto">
              <X className="w-4 h-4 mr-1.5" />
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {/* Results */}
      {isError ? (
        <div className="text-center py-12">
          <p className="text-destructive">Failed to load permits</p>
        </div>
      ) : isLoading ? (
        <div className="flex items-center justify-center min-h-[300px]">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          {isAdmin && archivedTotal > 0 && (
            <Tabs value={activeTab} onValueChange={handleTabChange}>
              <TabsList>
                <TabsTrigger value="active">Active ({activeTotal})</TabsTrigger>
                <TabsTrigger value="archived">
                  <Archive className="w-3.5 h-3.5 mr-1.5" />
                  Archived ({archivedTotal})
                </TabsTrigger>
              </TabsList>
            </Tabs>
          )}
          {renderPermitGrid(rows, activeTab === 'archived')}
          {renderPagination()}
        </>
      )}
    </motion.div>
  );
}

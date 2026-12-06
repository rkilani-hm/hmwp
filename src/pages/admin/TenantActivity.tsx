import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Users,
  CheckCircle,
  Clock,
  MailWarning,
  Ban,
  Search,
  Download,
  Send,
} from 'lucide-react';
import {
  useTenantActivity,
  tenantStatus,
  ACTIVE_WITHIN_DAYS,
  type TenantActivityRow,
  type TenantStatus,
} from '@/hooks/useTenantActivity';
import { useResendInvite } from '@/hooks/useUserActivation';
import { StatsCard } from '@/components/ui/StatsCard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type StatusFilter = 'all' | TenantStatus;

const STATUS_META: Record<
  TenantStatus,
  { label: string; className: string }
> = {
  active: { label: 'Active', className: 'bg-success/15 text-success border-success/30' },
  dormant: { label: 'Dormant', className: 'bg-warning/15 text-warning border-warning/30' },
  never: { label: 'Never logged in', className: 'bg-muted text-muted-foreground border-border' },
  disabled: { label: 'Disabled', className: 'bg-destructive/15 text-destructive border-destructive/30' },
};

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function relativeDays(iso: string | null): string {
  if (!iso) return '';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return '1 day ago';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? '1 month ago' : `${months} months ago`;
}

export default function TenantActivity() {
  const { data: rows, isLoading } = useTenantActivity();
  const resendInvite = useResendInvite();
  const [status, setStatus] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');

  const counts = useMemo(() => {
    const c = { total: 0, active: 0, dormant: 0, never: 0, disabled: 0 };
    for (const r of rows ?? []) {
      c.total++;
      c[tenantStatus(r)]++;
    }
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter((r) => {
      if (status !== 'all' && tenantStatus(r) !== status) return false;
      if (!q) return true;
      return (
        (r.full_name ?? '').toLowerCase().includes(q) ||
        (r.company_name ?? '').toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        (r.unit ?? '').toLowerCase().includes(q)
      );
    });
  }, [rows, status, search]);

  const exportCsv = () => {
    const header = ['Name', 'Company', 'Unit', 'Email', 'Created', 'Last login', 'Status'];
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = [header.map(esc).join(',')];
    for (const r of filtered) {
      lines.push(
        [
          r.full_name ?? '',
          r.company_name ?? '',
          r.unit ?? '',
          r.email,
          r.created_at ? r.created_at.slice(0, 10) : '',
          r.last_sign_in_at ? r.last_sign_in_at.slice(0, 10) : '',
          STATUS_META[tenantStatus(r)].label,
        ]
          .map((v) => esc(String(v)))
          .join(','),
      );
    }
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tenant-activity-${status}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) {
    return (
      <div className="space-y-8">
        <Skeleton className="h-12 w-64" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-8"
    >
      <div>
        <h1 className="text-2xl md:text-3xl font-display font-bold">Tenant Activity</h1>
        <p className="text-muted-foreground mt-1">
          Every tenant user and whether they are active, based on their last sign-in.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatsCard
          title="Total Tenants"
          value={counts.total}
          icon={Users}
          variant="primary"
        />
        <StatsCard
          title="Active"
          value={counts.active}
          icon={CheckCircle}
          variant="success"
          info={{
            description: `Signed in within the last ${ACTIVE_WITHIN_DAYS} days.`,
            descriptionAr: `سجّلوا الدخول خلال آخر ${ACTIVE_WITHIN_DAYS} يوماً.`,
          }}
        />
        <StatsCard
          title="Dormant"
          value={counts.dormant}
          icon={Clock}
          variant="warning"
          info={{
            description: `Has an account and has signed in, but not in the last ${ACTIVE_WITHIN_DAYS} days.`,
            descriptionAr: `لديهم حساب وسبق أن سجّلوا الدخول، لكن ليس خلال آخر ${ACTIVE_WITHIN_DAYS} يوماً.`,
          }}
        />
        <StatsCard
          title="Never Logged In"
          value={counts.never}
          icon={MailWarning}
          variant="default"
          info={{
            description: 'Invited but never signed in — the follow-up / re-invite list.',
            descriptionAr: 'تمت دعوتهم ولم يسجّلوا الدخول مطلقاً — قائمة المتابعة وإعادة الدعوة.',
          }}
        />
        <StatsCard
          title="Disabled"
          value={counts.disabled}
          icon={Ban}
          variant="destructive"
          info={{
            description: 'Accounts that have been deactivated.',
            descriptionAr: 'حسابات تم إيقافها.',
          }}
        />
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg font-display">Tenant Users</CardTitle>
              <CardDescription>
                Showing {filtered.length} of {counts.total} tenants
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, company, email…"
                  className="h-9 w-[240px] pl-8"
                />
              </div>
              <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
                <SelectTrigger className="h-9 w-[170px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="dormant">Dormant</SelectItem>
                  <SelectItem value="never">Never logged in</SelectItem>
                  <SelectItem value="disabled">Disabled</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" className="h-9" onClick={exportCsv}>
                <Download className="h-4 w-4 mr-1.5" />
                Export CSV
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead className="text-center">Unit</TableHead>
                  <TableHead className="text-center">Created</TableHead>
                  <TableHead className="text-center">Last login</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-10">
                      No tenants match the current filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((r: TenantActivityRow) => {
                    const st = tenantStatus(r);
                    const meta = STATUS_META[st];
                    const canReinvite = st === 'never' || st === 'dormant';
                    return (
                      <TableRow key={r.id}>
                        <TableCell>
                          <p className="font-medium">{r.full_name || '—'}</p>
                          <p className="text-xs text-muted-foreground">{r.email}</p>
                        </TableCell>
                        <TableCell>{r.company_name || '—'}</TableCell>
                        <TableCell className="text-center">{r.unit || '—'}</TableCell>
                        <TableCell className="text-center text-sm">{fmtDate(r.created_at)}</TableCell>
                        <TableCell className="text-center text-sm">
                          {r.last_sign_in_at ? (
                            <div>
                              <div>{fmtDate(r.last_sign_in_at)}</div>
                              <div className="text-xs text-muted-foreground">
                                {relativeDays(r.last_sign_in_at)}
                              </div>
                            </div>
                          ) : (
                            '—'
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant="outline" className={meta.className}>
                            {meta.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {canReinvite ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8"
                              disabled={resendInvite.isPending}
                              onClick={() => resendInvite.mutate(r.email)}
                            >
                              <Send className="h-3.5 w-3.5 mr-1.5" />
                              Resend invite
                            </Button>
                          ) : (
                            <span className="text-muted-foreground text-xs">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

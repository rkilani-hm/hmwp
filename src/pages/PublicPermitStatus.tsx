import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { QrCode, Search, XCircle, Loader2, LogIn, Camera, CameraOff, ShieldCheck, ShieldX, ShieldAlert, Calendar } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { toast } from 'sonner';
import { useNavigate, useSearchParams } from 'react-router-dom';
import alHamraLogo from '@/assets/al-hamra-logo.jpg';

interface LimitedPermitInfo {
  permit_no: string;
  status: string;
  work_date_from: string;
  work_date_to: string;
  /** Archived = soft-deleted by an admin. See the archive rules in getVerdict. */
  is_archived?: boolean;
}

/** Statuses that are a refusal in their own right. */
const REFUSED = new Set(['cancelled', 'rejected']);

/**
 * Whether a permit should be reported as "does not exist" rather than showing
 * its status.
 *
 * Archiving is the system's soft-delete. An archived permit must never read as
 * valid at the gate — so anything archived is hidden, EXCEPT a cancelled or
 * rejected one. Those are always a negative verdict, and naming them is more
 * useful to security than "not found", which reads like a mis-scan and prompts
 * a phone call rather than a refusal.
 *
 * get_public_permit_status already applies this rule, so an archived permit
 * never reaches us — a direct call to the RPC must not reveal more than this
 * page does. Repeated here so the page stays correct on its own terms.
 */
const isHidden = (p: LimitedPermitInfo) =>
  !!p.is_archived && !REFUSED.has((p.status || '').toLowerCase());

// Full permit view returned only after the edge function validates the QR token
// or Kuwait geofence.
interface PermitFullDetails {
  permit: {
    permit_no: string; status: string; urgency: string | null; created_at: string;
    requester_name: string | null; requester_email: string | null;
    contractor_name: string | null; contact_mobile: string | null;
    work_description: string | null; work_location: string | null;
    unit: string | null; floor: string | null; building_zone: string | null; back_of_house: boolean | null;
    work_date_from: string; work_date_to: string; work_time_from: string | null; work_time_to: string | null;
    work_types: { name: string } | null;
  };
  approvals: { role: string; status: string; approver: string | null; date: string | null }[];
  attachments: { name: string; type: string; mime: string | null; url: string | null }[];
}

const roleLabel = (r: string) =>
  r.replace(/[_‑]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const PublicPermitStatus = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [manualPermitNo, setManualPermitNo] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [permitInfo, setPermitInfo] = useState<LimitedPermitInfo | null>(null);
  const [details, setDetails] = useState<PermitFullDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [restricted, setRestricted] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scannerContainerId = 'public-status-scanner-container';

  const extractScan = (scannedText: string): { permitNo: string; token?: string } => {
    try { const u = new URL(scannedText); const p = u.searchParams.get('permit'); const t = u.searchParams.get('t') || undefined; if (p) return { permitNo: p, token: t }; } catch {}
    return { permitNo: scannedText };
  };

  const getGeo = (): Promise<{lat:number,lng:number}|null> => new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 });
  });

  const searchPermit = async (permitNo: string, token?: string) => {
    setRestricted(false);
    const trimmed = permitNo.trim().toUpperCase();
    if (!trimmed) {
      toast.error('Please enter a permit number');
      return;
    }

    setIsSearching(true);
    setPermitInfo(null);
    setDetails(null);
    setNotFound(false);

    try {
      // Public QR checks expose only status, validity dates, and archive state.
      const { data, error } = await supabase
        .rpc('get_public_permit_status', { _permit_no: trimmed });

      if (error) throw error;

      const row = (Array.isArray(data) ? data[0] : data) as LimitedPermitInfo | undefined;
      if (row && !isHidden(row)) {
        setPermitInfo(row);
        toast.success('Permit found!');
        // Keep archived permits limited to their negative verdict card.
        if (!row.is_archived) void fetchDetails(row.permit_no, token);
      } else {
        // Never existed, or archived (soft-deleted) — both are "does not exist".
        setNotFound(true);
        toast.error('Permit not found');
      }
    } catch (error) {
      console.error('Error searching permit:', error);
      toast.error('Error searching for permit');
    } finally {
      setIsSearching(false);
    }
  };

  const fetchDetails = async (permitNo: string, token?: string) => {
    setDetailsLoading(true); setRestricted(false);
    try {
      const payload: Record<string, unknown> = { permitNo };
      if (token) payload.token = token;
      else { const geo = await getGeo(); if (geo) { payload.lat = geo.lat; payload.lng = geo.lng; } }
      const { data, error } = await supabase.functions.invoke('public-permit-details', { body: payload });
      if (!error && data?.full && data?.permit) setDetails(data as PermitFullDetails);
      else setRestricted(true);
    } catch (err) { console.error('Details fetch failed:', err); setRestricted(true); }
    finally { setDetailsLoading(false); }
  };

  const startCamera = async () => {
    setCameraError(null);
    setIsCameraLoading(true);
    setIsCameraActive(true);
    
    await new Promise(resolve => setTimeout(resolve, 100));
    
    try {
      const scanner = new Html5Qrcode(scannerContainerId);
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1,
        },
        (decodedText) => {
          stopCamera();
          const { permitNo, token } = extractScan(decodedText);
          setManualPermitNo(permitNo);
          searchPermit(permitNo, token);
        },
        () => {}
      );
    } catch (err: any) {
      console.error('Camera error:', err);
      setCameraError(err?.message || 'Failed to access camera. Please ensure camera permissions are granted.');
      setIsCameraActive(false);
    } finally {
      setIsCameraLoading(false);
    }
  };

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch (err) {
        console.error('Error stopping camera:', err);
      }
      scannerRef.current = null;
    }
    setIsCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    const p = searchParams.get('permit');
    if (p) {
      const t = searchParams.get('t') || undefined;
      setManualPermitNo(p);
      searchPermit(p, t);
    }
  }, [searchParams]);

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  // Single combined verdict from BOTH the approval status and the date window.
  // Approval alone isn't enough — an approved permit whose dates have passed is
  // "Expired", and a not-yet-approved permit is "In Approval" regardless of date.
  const getVerdict = (permit: LimitedPermitInfo) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const fromDate = new Date(permit.work_date_from);
    const toDate = new Date(permit.work_date_to);
    fromDate.setHours(0, 0, 0, 0);
    toDate.setHours(0, 0, 0, 0);

    const status = (permit.status || '').toLowerCase();
    const isApproved = status === 'approved';
    const isClosed = status === 'closed';

    const tones = {
      success:     { color: 'text-success',          bgColor: 'bg-success/10 border-success/30',        badge: 'bg-success' },
      warning:     { color: 'text-warning',          bgColor: 'bg-warning/10 border-warning/30',        badge: 'bg-warning' },
      destructive: { color: 'text-destructive',      bgColor: 'bg-destructive/10 border-destructive/30', badge: 'bg-destructive' },
      muted:       { color: 'text-muted-foreground', bgColor: 'bg-muted border-border',                 badge: 'bg-muted-foreground' },
    } as const;

    // Refused outright. Named explicitly — "cancelled" and "rejected" mean
    // different things to the requester, and both are shown even when the
    // permit has since been archived.
    if (status === 'cancelled') {
      return { icon: ShieldX, ...tones.destructive, label: 'CANCELLED',
        description: 'This work permit was cancelled and is not valid. Do not allow work to proceed.' };
    }
    if (status === 'rejected') {
      return { icon: ShieldX, ...tones.destructive, label: 'REJECTED',
        description: 'This work permit was rejected and is not valid. Do not allow work to proceed.' };
    }

    // Completed and signed off.
    if (isClosed) {
      return { icon: ShieldCheck, ...tones.muted, label: 'CLOSED',
        description: 'This work permit has been completed and closed.' };
    }

    // Date window has passed. Checked before the approval state so a permit
    // that never finished approval still reads as EXPIRED rather than sitting
    // on "IN APPROVAL" forever.
    if (today > toDate) {
      return {
        icon: ShieldX, ...tones.destructive, label: 'EXPIRED',
        description: isApproved
          ? 'This work permit was approved but its work dates have passed — it is no longer valid.'
          : 'This work permit\'s dates have passed and it was never fully approved — it is not valid.',
      };
    }

    // Still moving through approval (submitted / pending_* / draft / in progress).
    if (!isApproved) {
      return { icon: ShieldAlert, ...tones.warning, label: 'IN APPROVAL',
        description: 'This work permit is still going through approval and is not yet valid for work.' };
    }

    if (today < fromDate) {
      return { icon: ShieldAlert, ...tones.warning, label: 'APPROVED — NOT YET VALID',
        description: 'This work permit is approved, but its start date has not arrived yet.' };
    }
    return { icon: ShieldCheck, ...tones.success, label: 'APPROVED & VALID',
      description: 'This work permit is fully approved and valid for work today.' };
  };

  return (
    <div className="min-h-screen bg-background p-4 sm:p-6 lg:p-8">
      <div className="max-w-md mx-auto space-y-6">
        {/* Header */}
        <div className="text-center space-y-4">
          <img 
            src={alHamraLogo} 
            alt="Al Hamra Logo" 
            className="h-16 mx-auto"
          />
          <div>
            <h1 className="text-2xl font-bold text-foreground">Quick Permit Check</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              Verify permit status and validity
            </p>
          </div>
        </div>

        {/* QR Scanner Card */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Camera className="h-4 w-4" />
              Scan QR Code
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!isCameraActive && !isCameraLoading && !cameraError && (
              <div className="w-full aspect-square bg-muted rounded-lg flex items-center justify-center max-h-[200px]">
                <div className="text-center text-muted-foreground p-4">
                  <Camera className="h-10 w-10 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">Tap to scan</p>
                </div>
              </div>
            )}
            
            {isCameraLoading && (
              <div className="w-full aspect-square bg-muted rounded-lg flex items-center justify-center max-h-[200px]">
                <div className="text-center text-muted-foreground p-4">
                  <Loader2 className="h-10 w-10 mx-auto mb-2 animate-spin" />
                  <p className="text-sm">Initializing camera...</p>
                </div>
              </div>
            )}
            
            <div 
              id={scannerContainerId}
              style={{ display: isCameraActive ? 'block' : 'none', minHeight: isCameraActive ? '200px' : '0' }}
              className="w-full rounded-lg overflow-hidden"
            />
            
            {cameraError && (
              <div className="p-3 bg-destructive/10 border border-destructive/30 rounded-lg text-center">
                <p className="text-destructive text-sm">{cameraError}</p>
              </div>
            )}

            <Button
              onClick={isCameraActive ? stopCamera : startCamera}
              variant={isCameraActive ? 'destructive' : 'default'}
              className="w-full"
              size="sm"
            >
              {isCameraActive ? (
                <>
                  <CameraOff className="h-4 w-4 mr-2" />
                  Stop Camera
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4 mr-2" />
                  Start Camera
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Manual Search */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <QrCode className="h-4 w-4" />
              Enter Permit Number
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              placeholder="e.g., WP-2025-0001"
              value={manualPermitNo}
              onChange={(e) => setManualPermitNo(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && searchPermit(manualPermitNo)}
            />
            <Button
              onClick={() => searchPermit(manualPermitNo)}
              disabled={isSearching || !manualPermitNo.trim()}
              className="w-full"
              size="sm"
            >
              {isSearching ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Checking...
                </>
              ) : (
                <>
                  <Search className="h-4 w-4 mr-2" />
                  Check Status
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Results - Limited Info */}
        {permitInfo && (() => {
          const verdict = getVerdict(permitInfo);
          const StatusIcon = verdict.icon;

          return (
            <Card className={`border-2 ${verdict.bgColor}`}>
              <CardContent className="pt-6 text-center space-y-4">
                <StatusIcon className={`h-16 w-16 mx-auto ${verdict.color}`} />

                <div>
                  <Badge className={`text-base px-4 py-1 ${verdict.badge}`}>
                    {verdict.label}
                  </Badge>
                </div>

                <div>
                  <p className="text-sm text-muted-foreground">Permit Number</p>
                  <p className="font-bold text-lg">{permitInfo.permit_no}</p>
                </div>

                <div className="flex items-center justify-center gap-2 text-sm">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span>
                    {formatDate(permitInfo.work_date_from)} - {formatDate(permitInfo.work_date_to)}
                  </span>
                </div>

                <p className={`text-sm font-medium ${verdict.color}`}>
                  {verdict.description}
                </p>
              </CardContent>
            </Card>
          );
        })()}

        {/* Full permit view — details, approvals, attachments */}
        {permitInfo && detailsLoading && (
          <Card>
            <CardContent className="py-6 flex items-center justify-center gap-2 text-muted-foreground text-sm">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading permit details…
            </CardContent>
          </Card>
        )}

        {permitInfo && details && (
          <>
            {/* Work details */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Permit Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Work type</p>
                    <p className="font-medium">{details.permit.work_types?.name || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Urgency</p>
                    <p className="font-medium capitalize">{details.permit.urgency || 'normal'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Requester</p>
                    <p className="font-medium">{details.permit.requester_name || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Contractor</p>
                    <p className="font-medium">{details.permit.contractor_name || '—'}</p>
                    {details.permit.contact_mobile && (
                      <p className="text-xs text-muted-foreground">{details.permit.contact_mobile}</p>
                    )}
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Location</p>
                    <p className="font-medium">{details.permit.work_location || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Unit / Floor</p>
                    <p className="font-medium">
                      {details.permit.back_of_house ? 'Back of House' : (details.permit.unit || '—')}
                      {details.permit.floor ? ` / ${details.permit.floor}` : ''}
                    </p>
                    {details.permit.building_zone && (
                      <p className="text-xs text-muted-foreground capitalize">
                        {details.permit.building_zone.replace(/_/g, ' ')}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Time</p>
                    <p className="font-medium">
                      {(details.permit.work_time_from || '—').slice(0, 5)} – {(details.permit.work_time_to || '—').slice(0, 5)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Issued</p>
                    <p className="font-medium">{formatDate(details.permit.created_at)}</p>
                  </div>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Work description</p>
                  <p className="whitespace-pre-wrap" dir="auto">{details.permit.work_description || '—'}</p>
                </div>
              </CardContent>
            </Card>

            {/* Approval chain */}
            {details.approvals.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Approvals</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {details.approvals.map((a, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium truncate">{roleLabel(a.role)}</p>
                        {a.approver && (
                          <p className="text-xs text-muted-foreground truncate">
                            {a.approver}{a.date ? ` · ${formatDate(a.date)}` : ''}
                          </p>
                        )}
                      </div>
                      <Badge
                        className={
                          a.status === 'approved' ? 'bg-success' :
                          a.status === 'rejected' ? 'bg-destructive' :
                          'bg-warning'
                        }
                      >
                        {a.status.toUpperCase()}
                      </Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Attachments */}
            {details.attachments.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">
                    Attachments <span className="text-xs text-muted-foreground font-normal">({details.attachments.length})</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-3">
                    {details.attachments.map((f, i) => (
                      <div key={i} className="rounded-md border p-2 space-y-1.5">
                        {f.url && f.mime?.startsWith('image/') ? (
                          <a href={f.url} target="_blank" rel="noreferrer">
                            <img src={f.url} alt={f.name}
                              className="w-full h-28 object-cover rounded" loading="lazy" />
                          </a>
                        ) : f.url ? (
                          <a href={f.url} target="_blank" rel="noreferrer"
                            className="flex items-center justify-center h-28 rounded bg-muted text-xs text-primary underline">
                            Open file
                          </a>
                        ) : (
                          <div className="flex items-center justify-center h-28 rounded bg-muted text-xs text-muted-foreground">
                            Unavailable
                          </div>
                        )}
                        <p className="text-[11px] truncate" title={f.name}>{f.name}</p>
                        <p className="text-[10px] text-muted-foreground capitalize">{f.type.replace(/_/g, ' ')}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </>
        )}

        {permitInfo && restricted && !detailsLoading && (
          <Card className="border-muted"><CardContent className="py-5 text-center space-y-1">
            <p className="text-sm font-medium">Full details are restricted</p>
            <p className="text-xs text-muted-foreground">To view work details and attachments, scan the permit's QR code, or open this page on-site in Kuwait with location enabled. Staff can also sign in.</p>
          </CardContent></Card>
        )}

        {notFound && (
          <Card className="border-destructive/30 bg-destructive/10">
            <CardContent className="py-6 text-center">
              <XCircle className="h-12 w-12 text-destructive mx-auto mb-3" />
              <h3 className="text-lg font-semibold text-destructive">Not Found</h3>
              <p className="text-sm text-destructive mt-1">
                No permit found with number "{manualPermitNo}"
              </p>
            </CardContent>
          </Card>
        )}

        {/* Login Link */}
        <div className="text-center space-y-2">
          <p className="text-xs text-muted-foreground">
            Need full permit details?
          </p>
          <Button variant="ghost" size="sm" onClick={() => navigate('/auth')}>
            <LogIn className="h-4 w-4 mr-2" />
            Staff Login
          </Button>
        </div>
      </div>
    </div>
  );
};

export default PublicPermitStatus;
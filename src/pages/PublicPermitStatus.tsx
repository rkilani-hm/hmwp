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

const PublicPermitStatus = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [manualPermitNo, setManualPermitNo] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [permitInfo, setPermitInfo] = useState<LimitedPermitInfo | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scannerContainerId = 'public-status-scanner-container';

  const extractPermitNumber = (scannedText: string): string => {
    try {
      const url = new URL(scannedText);
      const permitParam = url.searchParams.get('permit');
      if (permitParam) {
        return permitParam;
      }
    } catch {
      // Not a URL, use the text as-is
    }
    return scannedText;
  };

  const searchPermit = async (permitNo: string) => {
    const trimmed = permitNo.trim().toUpperCase();
    if (!trimmed) {
      toast.error('Please enter a permit number');
      return;
    }

    setIsSearching(true);
    setPermitInfo(null);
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
          const permitNo = extractPermitNumber(decodedText);
          setManualPermitNo(permitNo);
          searchPermit(permitNo);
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
    const permitFromUrl = searchParams.get('permit');
    if (permitFromUrl) {
      setManualPermitNo(permitFromUrl);
      searchPermit(permitFromUrl);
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
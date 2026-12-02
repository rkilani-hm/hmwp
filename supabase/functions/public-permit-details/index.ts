// public-permit-details
// Full work-permit view for the public /status (QR verification) page.
// The FULL view (details, approval chain, attachments) is granted only when:
//   (a) a correct per-permit verify_token is supplied (carried in the QR), OR
//   (b) the caller's device coordinates fall inside Kuwait City (geofence
//       fallback for already-printed permits whose QR predates the token).
// Otherwise only the minimal status card (get_public_permit_status) is shown.
// IP rate-limited; every full view is written to activity_logs.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Kuwait City metropolitan bounding box (Al Hamra ~29.38N, 47.99E sits centrally).
// Widen to the whole country by using latMin 28.45 / latMax 30.10 / lngMin 46.50 / lngMax 48.55.
const GEO = { latMin: 29.00, latMax: 29.55, lngMin: 47.60, lngMax: 48.35 };
const inArea = (lat: unknown, lng: unknown): boolean =>
  typeof lat === "number" && typeof lng === "number" &&
  Number.isFinite(lat) && Number.isFinite(lng) &&
  lat >= GEO.latMin && lat <= GEO.latMax && lng >= GEO.lngMin && lng <= GEO.lngMax;

const WINDOW_MS = 5 * 60 * 1000;
const MAX_PER_WINDOW = 30;
const rl = new Map<string, { count: number; resetTime: number }>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const rec = rl.get(ip);
  if (!rec || now > rec.resetTime) { rl.set(ip, { count: 1, resetTime: now + WINDOW_MS }); return false; }
  if (rec.count >= MAX_PER_WINDOW) return true;
  rec.count++; return false;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (b: unknown, s = 200) =>
    new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (rateLimited(ip)) return json({ error: "Too many lookups. Please wait a few minutes." }, 429);

    const body = await req.json().catch(() => ({}));
    const permitNo = typeof body?.permitNo === "string" ? body.permitNo.trim() : "";
    const token = typeof body?.token === "string" ? body.token.trim() : "";
    const lat = typeof body?.lat === "number" ? body.lat : undefined;
    const lng = typeof body?.lng === "number" ? body.lng : undefined;
    if (!permitNo || permitNo.length > 100) return json({ error: "permitNo is required" }, 400);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: permit } = await admin
      .from("work_permits")
      .select(`id, permit_no, status, urgency, created_at, verify_token,
               requester_name, requester_email, contractor_name, contact_mobile,
               work_description, work_location, unit, floor, building_zone, back_of_house,
               work_date_from, work_date_to, work_time_from, work_time_to,
               is_archived, work_types(name)`)
      .ilike("permit_no", permitNo)
      .maybeSingle();
    if (!permit || permit.is_archived) return json({ error: "Permit not found" }, 404);

    const tokenOk = !!token && !!permit.verify_token && token === permit.verify_token;
    const geoOk = inArea(lat, lng);
    if (!tokenOk && !geoOk) return json({ full: false, reason: "restricted" });

    const { data: approvals } = await admin
      .from("permit_approvals")
      .select("role_name, status, approver_name, approved_at, workflow_steps(step_order)")
      .eq("permit_id", permit.id);
    const chain = (approvals ?? [])
      .map((a: any) => ({
        role: a.role_name, status: a.status, approver: a.approver_name, date: a.approved_at,
        order: (Array.isArray(a.workflow_steps) ? a.workflow_steps[0]?.step_order : a.workflow_steps?.step_order) ?? 999,
      }))
      .sort((a: any, b: any) => a.order - b.order);

    const { data: rows } = await admin
      .from("permit_attachments")
      .select("file_path, file_name, mime_type, document_type")
      .eq("permit_id", permit.id)
      .order("created_at", { ascending: true });
    const attachments: Array<{ name: string; type: string; mime: string | null; url: string | null }> = [];
    for (const r of rows ?? []) {
      let url: string | null = null;
      try {
        const { data: signed } = await admin.storage.from("permit-attachments").createSignedUrl(r.file_path, 3600);
        url = signed?.signedUrl ?? null;
      } catch (_) { /* leave null */ }
      attachments.push({ name: r.file_name || r.file_path.split("/").pop() || "file", type: r.document_type || "other", mime: r.mime_type, url });
    }

    try {
      await admin.from("activity_logs").insert({
        permit_id: permit.id,
        action: "Public Full View",
        performed_by: tokenOk ? "Public (QR token)" : "Public (Kuwait geofence)",
        details: `IP ${ip}${geoOk && !tokenOk ? ` · geo ${lat?.toFixed(4)},${lng?.toFixed(4)}` : ""}`,
      });
    } catch (_) { /* logging must never block the view */ }

    const { is_archived: _a, id: _id, verify_token: _t, ...pub } = permit as Record<string, unknown>;
    return json({ full: true, permit: pub, approvals: chain, attachments });
  } catch (error) {
    console.error("public-permit-details error:", error);
    return json({ error: "Lookup failed" }, 500);
  }
});

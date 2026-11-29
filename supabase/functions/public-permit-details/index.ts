// Public QR verification intentionally exposes only the same minimal status and
// work-date fields as get_public_permit_status. Contact details, work content,
// approver identities, approval history, and attachment URLs require sign-in.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (rateLimited(ip)) return json({ error: "Too many lookups. Please wait a few minutes." }, 429);

    const { permitNo } = await req.json().catch(() => ({}));
    if (typeof permitNo !== "string" || !permitNo.trim() || permitNo.length > 100) {
      return json({ error: "A valid permitNo is required" }, 400);
    }

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data, error } = await admin.rpc("get_public_permit_status", { _permit_no: permitNo.trim() });
    if (error) throw error;
    const permit = Array.isArray(data) ? data[0] : data;
    if (!permit || permit.is_archived) return json({ error: "Permit not found" }, 404);

    // Empty collections keep the previously published status page functional
    // until its minimal UI is published; no privileged fields are included.
    return json({ permit, approvals: [], attachments: [] });
  } catch (error) {
    console.error("public-permit-details error:", error);
    return json({ error: "Lookup failed" }, 500);
  }
};

if (import.meta.main) serve(handler);

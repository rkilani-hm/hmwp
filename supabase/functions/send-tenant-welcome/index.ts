// =============================================================================
// send-tenant-welcome
//
// Sends the tenant a bilingual welcome email once they ACCEPT their invitation
// (set their password + details on /accept-invite), with the "how to use the
// system" guide attached as a PDF — so they immediately know how to raise and
// follow up their work permits.
//
// Trigger: the client (AcceptInvite page) invokes this with the tenant's fresh
// session right after setup completes. It can also be called with the
// service-role key plus an explicit { email, name } for an admin-side re-send.
//
// The guide PDF is pulled from Storage at send time (bucket/path overridable via
// env), so admins can update the manual without redeploying this function. If
// the guide can't be fetched, the welcome email is still sent (without the
// attachment) rather than failing — the tenant should always be welcomed.
//
// Mirrors the Graph attachment + retry + delivery-logging pattern already used
// by email-permit-pdf / email-gate-pass-pdf. Reuses the MS_* and SUPABASE_*
// secrets those functions already rely on — no new secrets required.
// =============================================================================

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { fetchWithGraphRetry, newGraphRetryStats } from "../_shared/graph-send-retry.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Where the tenant guide lives in Storage. Defaults to the same bucket the email
// templates already use for the logo; override per-deployment if the manual
// lives elsewhere.
const MANUAL_BUCKET = Deno.env.get("TENANT_MANUAL_BUCKET") || "company-assets";
const MANUAL_PATH = Deno.env.get("TENANT_MANUAL_PATH") || "manuals/AlHamra-WorkPermit-Tenant-Manual.pdf";
const ATTACHMENT_NAME = "AlHamra-WorkPermit-Tenant-Guide.pdf";

async function getMicrosoftToken(): Promise<string> {
  const tenantId = Deno.env.get("MS_TENANT_ID");
  const clientId = Deno.env.get("MS_CLIENT_ID");
  const clientSecret = Deno.env.get("MS_CLIENT_SECRET");
  if (!tenantId || !clientId || !clientSecret) {
    throw new Error("Microsoft 365 credentials not configured");
  }
  const tokenUrl = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;
  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      scope: "https://graph.microsoft.com/.default",
      grant_type: "client_credentials",
    }),
  });
  if (!response.ok) {
    throw new Error(`Failed to get Microsoft token: ${response.status}`);
  }
  return (await response.json()).access_token;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function welcomeHtml(tenantName: string, baseUrl: string, logoUrl: string, hasGuide: boolean): string {
  const BRAND_RED = "#CD1719";
  const BRAND_DARK = "#1D1D1B";
  const BRAND_GREY = "#B2B2B2";
  const SUCCESS = "#22a34a";
  const FONT_LATIN = "'Jost', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
  const FONT_ARABIC = "'Noto Kufi Arabic', 'Geeza Pro', 'Damascus', 'Tahoma', Arial, sans-serif";

  const greetEn = tenantName ? `Hello ${tenantName},` : "Hello,";
  const greetAr = tenantName ? `مرحباً ${tenantName}،` : "مرحباً،";

  const guideEn = hasGuide
    ? `We've attached a short step-by-step guide (PDF) covering how to use the system — how to raise a work permit and how to follow up its approvals.`
    : `A step-by-step guide covering how to raise and follow up your work permits is available inside the system under Support.`;
  const guideAr = hasGuide
    ? `أرفقنا لك دليلاً مختصراً (PDF) يشرح كيفية استخدام النظام — كيفية تقديم تصريح عمل ومتابعة اعتماداته.`
    : `يتوفر دليل خطوة بخطوة لكيفية تقديم تصاريح العمل ومتابعتها داخل النظام ضمن قسم الدعم.`;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Welcome to the Al Hamra Work Permit System</title>
</head>
<body style="margin:0;padding:0;font-family:${FONT_LATIN};background-color:#f3f4f6;color:${BRAND_DARK};">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f3f4f6;padding:32px 16px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px rgba(29,29,27,0.08);">
        <tr>
          <td style="background-color:#ffffff;padding:24px 40px;text-align:center;border-bottom:1px solid ${BRAND_GREY};">
            <img src="${logoUrl}" alt="Al Hamra" style="max-height:60px;max-width:200px;" />
          </td>
        </tr>
        <tr>
          <td style="background-color:${SUCCESS};padding:20px 40px;text-align:center;">
            <h1 style="margin:0;color:#ffffff;font-size:20px;font-weight:600;font-family:${FONT_LATIN};">Welcome to the Al Hamra Work Permit System</h1>
            <h1 dir="rtl" lang="ar" style="margin:6px 0 0 0;color:#ffffff;font-size:18px;font-weight:500;font-family:${FONT_ARABIC};">مرحباً بك في نظام تصاريح العمل في الحمراء</h1>
          </td>
        </tr>
        <tr>
          <td style="padding:32px 40px 8px 40px;">
            <p style="margin:0 0 12px 0;font-size:16px;line-height:1.6;color:${BRAND_DARK};">${greetEn}</p>
            <p style="margin:0 0 12px 0;font-size:16px;line-height:1.6;color:${BRAND_DARK};">
              Your account is ready. You can now sign in to raise work permits and gate-pass requests for your unit(s) and track their approvals.
            </p>
            <p style="margin:0;font-size:16px;line-height:1.6;color:${BRAND_DARK};">${guideEn}</p>
          </td>
        </tr>
        <tr>
          <td dir="rtl" lang="ar" style="padding:8px 40px 24px 40px;font-family:${FONT_ARABIC};">
            <p style="margin:0 0 12px 0;font-size:16px;line-height:1.8;color:${BRAND_DARK};">${greetAr}</p>
            <p style="margin:0 0 12px 0;font-size:16px;line-height:1.8;color:${BRAND_DARK};">
              أصبح حسابك جاهزاً. يمكنك الآن تسجيل الدخول لتقديم تصاريح العمل وطلبات تصاريح البوابة لوحدتك ومتابعة اعتماداتها.
            </p>
            <p style="margin:0;font-size:16px;line-height:1.8;color:${BRAND_DARK};">${guideAr}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:0 40px 32px 40px;text-align:center;">
            <a href="${baseUrl}/new-permit" style="display:inline-block;padding:14px 36px;background-color:${BRAND_RED};color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;font-size:15px;font-family:${FONT_LATIN};">
              Raise your first work permit
            </a>
            <div dir="rtl" lang="ar" style="margin-top:8px;font-family:${FONT_ARABIC};font-size:13px;color:#6b7280;">
              <a href="${baseUrl}/new-permit" style="color:${BRAND_RED};text-decoration:none;">تقديم أول تصريح عمل</a>
            </div>
            <div style="margin-top:16px;font-size:12px;color:#6b7280;word-break:break-all;font-family:${FONT_LATIN};">
              Or sign in here:<br>
              <a href="${baseUrl}/auth" style="color:#6b7280;text-decoration:underline;">${baseUrl}/auth</a>
            </div>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 40px;background-color:#f9fafb;border-top:1px solid ${BRAND_GREY};">
            <p style="margin:0;font-size:12px;color:#6b7280;text-align:center;line-height:1.6;">
              Need help? Contact <a href="mailto:permits@alhamra.com.kw" style="color:${BRAND_RED};">permits@alhamra.com.kw</a>.<br>
              This is an automated message from the Al Hamra Work Permit System.
            </p>
            <p dir="rtl" lang="ar" style="margin:8px 0 0 0;font-size:12px;color:#6b7280;text-align:center;font-family:${FONT_ARABIC};line-height:1.8;">
              تحتاج مساعدة؟ تواصل مع <a href="mailto:permits@alhamra.com.kw" style="color:${BRAND_RED};">permits@alhamra.com.kw</a>.<br>
              هذه رسالة تلقائية من نظام تصاريح العمل في الحمراء.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    // Auth: the tenant's own session token, OR the service-role key for an
    // admin-side re-send.
    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const token = authHeader.slice(7).trim();
    const isService = token === serviceKey;

    const body = await req.json().catch(() => ({})) as { email?: string; name?: string };

    // Resolve the recipient.
    let email = "";
    let name = "";
    if (isService) {
      email = (body.email || "").trim().toLowerCase();
      name = (body.name || "").trim();
      if (!email) return json({ error: "email is required for service-role calls" }, 400);
    } else {
      const supaUser = createClient(supabaseUrl, anonKey);
      const { data: { user }, error: authError } = await supaUser.auth.getUser(token);
      if (authError || !user) return json({ error: "Unauthorized" }, 401);
      const { data: prof } = await admin
        .from("profiles")
        .select("email, full_name")
        .eq("id", user.id)
        .maybeSingle();
      email = (prof?.email || user.email || "").trim().toLowerCase();
      name = (prof?.full_name || (user.user_metadata?.full_name as string) || "").trim();
      if (!email) return json({ error: "No email on file for this account" }, 400);
    }

    // Pull the guide PDF from Storage (best-effort — never blocks the welcome).
    let attachments: Record<string, unknown>[] = [];
    let hasGuide = false;
    try {
      const { data: pdfData, error: pdfError } = await admin.storage.from(MANUAL_BUCKET).download(MANUAL_PATH);
      if (pdfError || !pdfData) {
        console.error(`send-tenant-welcome: guide not found at ${MANUAL_BUCKET}/${MANUAL_PATH}:`, pdfError?.message);
      } else {
        const bytes = new Uint8Array(await pdfData.arrayBuffer());
        attachments = [{
          "@odata.type": "#microsoft.graph.fileAttachment",
          name: ATTACHMENT_NAME,
          contentType: "application/pdf",
          contentBytes: uint8ArrayToBase64(bytes),
        }];
        hasGuide = true;
      }
    } catch (e) {
      console.error("send-tenant-welcome: guide download threw:", e);
    }

    const baseUrl = (Deno.env.get("APP_URL") || Deno.env.get("HMWP_BASE_URL") || "https://www.hmwp.alhamra.com.kw").replace(/\/$/, "");
    const logoUrl = `${supabaseUrl}/storage/v1/object/public/company-assets/company-logo.jpg`;
    const subject = "Welcome to the Al Hamra Work Permit System · مرحباً بك";
    const emailHtml = welcomeHtml(name, baseUrl, logoUrl, hasGuide);

    const accessToken = await getMicrosoftToken();
    const fromEmail = Deno.env.get("MS_SENDER_EMAIL") || "permits@alhamra.com.kw";

    const emailPayload = {
      message: {
        subject,
        body: { contentType: "HTML", content: emailHtml },
        toRecipients: [{ emailAddress: { address: email } }],
        ...(attachments.length ? { attachments } : {}),
      },
      saveToSentItems: false,
    };

    const startedAt = Date.now();
    const retryStats = newGraphRetryStats();
    const emailResponse = await fetchWithGraphRetry(
      `https://graph.microsoft.com/v1.0/users/${fromEmail}/sendMail`,
      { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify(emailPayload) },
      4,
      retryStats,
    );
    const durationMs = Date.now() - startedAt;

    // Best-effort delivery audit (mirrors email-permit-pdf).
    const logRow = (status: "sent" | "failed", errorMessage: string | null) => ({
      notification_type: "tenant_welcome",
      recipients: [email],
      recipient_count: 1,
      subject,
      status,
      attempt_count: retryStats.attempts.length || 1,
      throttle_count: retryStats.throttleCount,
      last_status_code: retryStats.lastStatus,
      attempt_history: retryStats.attempts,
      delivered_at: status === "sent" ? new Date().toISOString() : null,
      error_message: errorMessage ? errorMessage.slice(0, 2000) : null,
      provider: "microsoft_graph",
      duration_ms: durationMs,
      has_attachment: hasGuide,
    });

    if (!emailResponse.ok) {
      const errorText = await emailResponse.text();
      console.error("send-tenant-welcome: email send error:", errorText);
      try { await admin.from("email_delivery_logs").insert(logRow("failed", errorText)); } catch (_) { /* non-fatal */ }
      return json({ error: `Failed to send welcome email: ${emailResponse.status}` }, 502);
    }

    try { await admin.from("email_delivery_logs").insert(logRow("sent", null)); } catch (_) { /* non-fatal */ }

    return json({ success: true, email, attached: hasGuide });
  } catch (error) {
    console.error("send-tenant-welcome error:", error);
    return json({ error: (error as Error).message || "Internal server error" }, 500);
  }
});

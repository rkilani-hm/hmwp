import { authenticate, AccessError, requireDocumentAccess } from '../_shared/notification-security.ts';
import { escapeHtml } from "../_shared/html-escape.ts";
import { z } from 'npm:zod@3';
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { newGraphRetryStats, fetchWithGraphRetry } from "../_shared/graph-send-retry.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Get Microsoft Graph access token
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
    const error = await response.text();
    console.error("Token error:", error);
    throw new Error(`Failed to get Microsoft token: ${response.status}`);
  }

  const data = await response.json();
  return data.access_token;
}

// Convert Uint8Array to base64
function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { admin: supabaseAdmin, service: isServiceCall, user } = await authenticate(req);
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const parsed = z.object({
      gatePassId: z.string().uuid(), recipientEmail: z.string().trim().email().optional(),
      recipients: z.array(z.string().trim().email()).min(1).max(100).optional(),
      recipientName: z.string().max(255).optional(),
    }).strict().safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new AccessError('Invalid gate pass email request', 400);
    const { gatePassId, recipientEmail, recipientName } = parsed.data;
    const recipientList = [...new Set([...(parsed.data.recipients ?? []), ...(recipientEmail ? [recipientEmail] : [])])];
    if (!recipientList.length) throw new AccessError('At least one recipient is required', 400);
    let gp;
    if (!isServiceCall && user) gp = await requireDocumentAccess(supabaseAdmin, user.id, 'gatepass', gatePassId);
    else {
      const { data, error } = await supabaseAdmin.from('gate_passes').select('*').eq('id', gatePassId).single();
      if (error || !data) throw new AccessError('Gate pass not found', 404);
      gp = data;
    }
    // The detail page has a real chosen-recipient feature. Preserve it, but audit who shares which pass.
    const { error: auditError } = await supabaseAdmin.from('user_activity_logs').insert({
      user_id: user?.id || gp.requester_id, user_email: user?.email || gp.requester_email || 'System',
      action_type: 'Gate Pass PDF Email Requested',
      details: JSON.stringify({ gatePassId, recipients: recipientList, sender: user?.email || 'System', service_call: isServiceCall }),
    });
    if (auditError) throw new AccessError('Could not record email sender', 500);

    // Download the PDF from storage
    const pdfFileName = gp.pdf_url || `gate-pass-${gp.pass_no.replace(/\//g, "-")}.pdf`;
    const { data: pdfData, error: pdfError } = await supabaseAdmin.storage
      .from("permit-pdfs")
      .download(pdfFileName);

    if (pdfError || !pdfData) {
      console.error("PDF download error:", pdfError);
      return new Response(JSON.stringify({ error: "Gate pass PDF not found. Please generate the PDF first." }), {
        status: 404, headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const pdfBytes = new Uint8Array(await pdfData.arrayBuffer());
    const pdfBase64 = uint8ArrayToBase64(pdfBytes);

    console.log("PDF loaded for email, size:", pdfBytes.length, "bytes");

    // Get company logo URL for email
    const logoUrl = `${supabaseUrl}/storage/v1/object/public/company-assets/company-logo.jpg`;
    // Env-driven, falls back to production. Was hardcoded to the old
    // hmwp.lovable.app domain which broke clicks from the email after
    // the production cutover to hmwp.alhamra.com.kw.
    const baseUrl = Deno.env.get("HMWP_BASE_URL") || "https://www.hmwp.alhamra.com.kw";

    // Build email HTML
    const categoryLabel = gp.pass_category === "detailed_material_pass" ? "Detailed Material Pass" : "Generic Delivery Permit";
    const emailHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Gate Pass - ${gp.pass_no}</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f3f4f6;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f3f4f6; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
          <!-- Logo Header -->
          <tr>
            <td style="background-color: #ffffff; padding: 24px 40px; text-align: center; border-bottom: 1px solid #e5e7eb;">
              <img src="${logoUrl}" alt="Al Hamra" style="max-height: 60px; max-width: 200px;" />
            </td>
          </tr>
          
          <!-- Title -->
          <tr>
            <td style="background-color: #1e40af; padding: 24px 40px; text-align: center;">
              <h1 style="margin: 0; color: #ffffff; font-size: 22px; font-weight: 600;">Material Gate Pass</h1>
              <p style="margin: 8px 0 0 0; color: #bfdbfe; font-size: 14px;">${gp.pass_no} - ${categoryLabel}</p>
            </td>
          </tr>
          
          <!-- Content -->
          <tr>
            <td style="padding: 40px;">
              <p style="margin: 0 0 20px 0; font-size: 16px; line-height: 1.6; color: #374151;">
                Dear ${escapeHtml(recipientName || "Client Representative")},
              </p>
              <p style="margin: 0 0 20px 0; font-size: 16px; line-height: 1.6; color: #374151;">
                Please find attached the approved gate pass <strong>${gp.pass_no}</strong> for your records. The PDF document includes all details, item listings, and approval signatures.
              </p>
              
              <!-- Gate Pass Summary -->
              <table style="width: 100%; margin: 20px 0; background-color: #f9fafb; border-radius: 8px; border-collapse: collapse;">
                <tr>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #e5e7eb;">
                    <p style="margin: 0; font-size: 13px; color: #6b7280;">Pass Number</p>
                    <p style="margin: 4px 0 0 0; font-size: 15px; color: #111827; font-weight: 600;">${gp.pass_no}</p>
                  </td>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #e5e7eb;">
                    <p style="margin: 0; font-size: 13px; color: #6b7280;">Status</p>
                    <p style="margin: 4px 0 0 0; font-size: 15px; color: #22c55e; font-weight: 600;">${(gp.status || "").toUpperCase().replace(/_/g, " ")}</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 16px;">
                    <p style="margin: 0; font-size: 13px; color: #6b7280;">Requestor</p>
                    <p style="margin: 4px 0 0 0; font-size: 15px; color: #111827;">${gp.requester_name}</p>
                  </td>
                  <td style="padding: 12px 16px;">
                    <p style="margin: 0; font-size: 13px; color: #6b7280;">Date</p>
                    <p style="margin: 4px 0 0 0; font-size: 15px; color: #111827;">${new Date(gp.date_of_request).toLocaleDateString()}</p>
                  </td>
                </tr>
              </table>

              <div style="text-align: center; margin-top: 30px;">
                <a href="${baseUrl}/gate-passes/${gp.id}" style="display: inline-block; padding: 14px 32px; background-color: #1e40af; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 16px;">
                  View Gate Pass Online
                </a>
              </div>

              <p style="margin: 30px 0 0 0; font-size: 14px; line-height: 1.6; color: #6b7280;">
                <strong>Note:</strong> The gate pass PDF is attached to this email for your convenience. Please present this document at the security checkpoint.
              </p>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="padding: 24px 40px; background-color: #f9fafb; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; font-size: 13px; color: #6b7280; text-align: center;">
                This is an automated notification from the Al Hamra Work Permit System.<br>
                Please do not reply to this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    // Send email via Microsoft Graph with attachment
    const accessToken = await getMicrosoftToken();
    // Sender priority: MS_SENDER_EMAIL env var, then the shared mailbox
    // permits@alhamra.com.kw. The Azure AD app must have Mail.Send
    // (Application) permission on this mailbox.
    const fromEmail = Deno.env.get("MS_SENDER_EMAIL") || "permits@alhamra.com.kw";

    const emailPayload = {
      message: {
        subject: `Gate Pass ${gp.pass_no} - ${categoryLabel}`,
        body: {
          contentType: "HTML",
          content: emailHtml,
        },
        toRecipients: recipientList.map((address) => ({ emailAddress: { address } })),
        attachments: [
          {
            "@odata.type": "#microsoft.graph.fileAttachment",
            name: `${gp.pass_no.replace(/\//g, "-")}.pdf`,
            contentType: "application/pdf",
            contentBytes: pdfBase64,
          },
        ],
      },
      saveToSentItems: false,
    };

    const startedAt = Date.now();
    const retryStats = newGraphRetryStats();
    const emailResponse = await fetchWithGraphRetry(
      `https://graph.microsoft.com/v1.0/users/${fromEmail}/sendMail`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(emailPayload),
      }, 4, retryStats);
    const durationMs = Date.now() - startedAt;
    const subjectLine = `Gate Pass ${gp.pass_no} - ${categoryLabel}`;

    if (!emailResponse.ok) {
      const errorText = await emailResponse.text();
      console.error("Email send error:", errorText);
      try {
        await supabaseAdmin.from("email_delivery_logs").insert({
          notification_type: "gate_pass_pdf",
          recipients: recipientList,
          recipient_count: recipientList.length,
          subject: subjectLine,
          permit_id: null,
          permit_no: gp.pass_no,
          status: "failed", attempt_count: retryStats.attempts.length || 1, throttle_count: retryStats.throttleCount, last_status_code: retryStats.lastStatus, attempt_history: retryStats.attempts, delivered_at: null,
          error_message: errorText.slice(0, 2000),
          provider: "microsoft_graph",
          duration_ms: durationMs,
          has_attachment: true,
        });
      } catch (_) { /* non-fatal */ }
      throw new Error(`Failed to send email: ${emailResponse.status}`);
    }

    try {
      await supabaseAdmin.from("email_delivery_logs").insert({
        notification_type: "gate_pass_pdf",
        recipients: recipientList,
        recipient_count: recipientList.length,
        subject: subjectLine,
        permit_id: null,
        permit_no: gp.pass_no,
        status: "sent", attempt_count: retryStats.attempts.length || 1, throttle_count: retryStats.throttleCount, last_status_code: retryStats.lastStatus, attempt_history: retryStats.attempts, delivered_at: new Date().toISOString(),
        error_message: null,
        provider: "microsoft_graph",
        duration_ms: durationMs,
        has_attachment: true,
      });
    } catch (_) { /* non-fatal */ }

    console.log("Gate pass PDF emailed successfully to:", recipientList.join(", "));

    return new Response(
      JSON.stringify({ success: true, message: `Gate pass PDF emailed to ${recipientList.length} recipient(s)` }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch (error: any) {
    console.error("Error emailing gate pass PDF:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: error instanceof AccessError ? error.status : 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }
};

if (import.meta.main) serve(handler);

// =============================================================================
// notify-new-tenant
//
// Emails the admin team when a new tenant self-registers and lands in the
// Pending Tenant Approvals queue, so an admin knows someone is waiting.
//
// Why an edge function: tenant signup is UNAUTHENTICATED (the account is
// 'pending' and can't sign in yet), so the browser can't call
// send-email-notification (which needs auth) or resolve admin emails under RLS.
// This function runs with the service role and does both server-side.
//
// Public (verify_jwt = false) but spam-safe: it only sends for a recently
// created pending profile, with per-IP and per-applicant limits. It never
// returns tenant/admin data to the caller.
// =============================================================================

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Per-instance limits: five calls per IP and one per applicant per 10 minutes.
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const JUST_CREATED_WINDOW_MS = 15 * 60 * 1000;
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

export function rateLimited(key: string, maximum = MAX_PER_WINDOW, now = Date.now()): boolean {
  const rec = rateLimitStore.get(key);
  if (!rec || now > rec.resetTime) {
    rateLimitStore.set(key, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  if (rec.count >= maximum) return true;
  rec.count++;
  return false;
}

export function isRecentlyCreatedPendingTenant(
  tenant: { account_status?: string | null; created_at?: string | null } | null,
  now = Date.now(),
): boolean {
  if (!tenant || tenant.account_status !== "pending" || !tenant.created_at) return false;
  const createdAt = Date.parse(tenant.created_at);
  return Number.isFinite(createdAt) && createdAt <= now && now - createdAt <= JUST_CREATED_WINDOW_MS;
}

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Generic success — never leaks whether the email/account exists.
  const ok = () =>
    new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });

  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";
    if (rateLimited(ip)) {
      return new Response(JSON.stringify({ error: "Too many requests." }), {
        status: 429,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const body = await req.json().catch(() => ({}));
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!email || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return ok();

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    // Validate: a real profile with this email that is still pending. This gates
    // the endpoint so it can't be used to spam admins with arbitrary content.
    const { data: tenant } = await admin
      .from("profiles")
      .select("full_name, email, company_name, phone, account_status, created_at")
      .eq("email", email)
      .maybeSingle();

    if (!tenant || !isRecentlyCreatedPendingTenant(tenant) || rateLimited(`applicant:${email}`, 1)) {
      // No newly created pending account, or this applicant was already notified.
      return ok();
    }

    // Resolve admin recipients server-side (SECURITY DEFINER RPC with fallback
    // to auth.users.email when a profile email is blank).
    const { data: roleEmails } = await admin.rpc("get_emails_for_role", {
      p_role_name: "admin",
    });
    const adminEmails: string[] = (roleEmails?.emails ?? []).filter(
      (e: unknown): e is string => typeof e === "string" && e.trim() !== "",
    );

    if (adminEmails.length === 0) {
      console.warn("notify-new-tenant: no admin emails resolved; nothing sent.");
      return ok();
    }

    const resp = await fetch(`${supabaseUrl}/functions/v1/send-email-notification`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        to: adminEmails,
        notificationType: "account_pending_review",
        subject: "New tenant application — review required",
        details: {
          tenantName: tenant.full_name || "",
          tenantEmail: tenant.email || email,
          tenantCompany: tenant.company_name || "",
          tenantPhone: tenant.phone || "",
        },
      }),
    });
    if (!resp.ok) {
      console.error("notify-new-tenant: email dispatch failed:", resp.status, await resp.text());
    }

    return ok();
  } catch (err) {
    console.error("notify-new-tenant error:", err);
    return ok();
  }
};

if (import.meta.main) serve(handler);

// hq-broker — HQ-Webserver ⇄ HM WorkPermits broker (contract v1, Decision D-268).
//
// HQ-Webserver does NOT hold the WorkPermits service-role key. Instead it calls
// this single Edge Function, which performs the WorkPermits side of the work
// with WorkPermits' own code and service role. Only HQ-Webserver may call it,
// enforced by (a) a fixed egress-IP allowlist and (b) an HMAC-SHA256 request
// signature over timestamp + nonce + raw body.
//
// Actions: reference | account | create_permit | status | export | add_attachment.
// See docs contract "HM WorkPermits: the hq-broker function (contract v1)".
//
// SECRETS required (set as Supabase function secrets):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   (provided by the platform)
//   HQ_BROKER_SECRET   — >=32 random chars, shared with HQ (never committed)
//   HQ_ALLOWED_IPS     — comma-separated egress IPs, e.g. "168.187.130.10"
//
// NOTE ON REPLAY PROTECTION: nonces are held in-memory for 10 minutes. Edge
// Function instances are ephemeral, so this guards replays only within a warm
// instance; the 300s timestamp window is the primary guard. A durable nonce
// store (DB table) can be added later if cross-instance replay protection is
// required — the contract does not mandate persistence.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';

// deno-lint-ignore no-explicit-any
type Admin = any;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-hq-timestamp, x-hq-nonce, x-hq-signature',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const HQ_BROKER_SECRET = Deno.env.get('HQ_BROKER_SECRET') ?? '';
const HQ_ALLOWED_IPS = (Deno.env.get('HQ_ALLOWED_IPS') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const MAX_SKEW_SECONDS = 300;
const NONCE_TTL_MS = 10 * 60 * 1000;

// Attachment limits — mirrored from the in-app uploader
// (src/hooks/useFileUpload.ts). Keep in sync if that validator changes.
const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB (decoded)
const ATTACHMENT_ALLOWED_TYPES: Record<string, string[]> = {
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  png: ['image/png'],
  gif: ['image/gif'],
  webp: ['image/webp'],
  heic: ['image/heic', 'image/heif', ''],
  heif: ['image/heif', 'image/heic', ''],
  bmp: ['image/bmp', 'image/x-ms-bmp'],
  tiff: ['image/tiff'],
  tif: ['image/tiff'],
  pdf: ['application/pdf'],
  doc: ['application/msword'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  xls: ['application/vnd.ms-excel'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  txt: ['text/plain'],
};

// Authoritative bilingual purpose labels, mirrored from the tenant-facing
// wizard (src/components/forms/PurposeSelection.tsx). The DB stores no Arabic
// for categories, so the portal gets the same strings tenants see in-app.
const CATEGORY_LABELS: Record<string, { en: string; ar: string; sort: number }> = {
  gate_pass: { en: 'Move material in and out', ar: 'إدخال وإخراج مواد', sort: 1 },
  maintenance: { en: 'Maintenance & repairs', ar: 'صيانة وإصلاحات', sort: 2 },
  unit_modification: { en: 'Unit modifications', ar: 'تعديلات على الوحدة', sort: 3 },
  tenant_fitout: { en: 'New tenant fit-out', ar: 'تجهيز وحدة لمستأجر جديد', sort: 4 },
  photoshoot: { en: 'Photo shoot session', ar: 'جلسة تصوير', sort: 5 },
  work_permit: { en: 'Work permit', ar: 'تصريح عمل', sort: 6 },
  other: { en: 'Other request', ar: 'طلب آخر', sort: 7 },
};

// ─────────────────────────────── helpers ────────────────────────────────

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function fail(error: string, message: string, status: number): Response {
  return json({ error, message }, status);
}

function getClientIp(req: Request): string {
  const cf = req.headers.get('CF-Connecting-IP');
  if (cf) return cf.trim();
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return 'unknown';
}

const encoder = new TextEncoder();

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Constant-time comparison of two hex strings.
function timingSafeEqual(a: string, b: string): boolean {
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  // Always iterate the expected length so timing doesn't leak on length.
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

// In-memory nonce store (best-effort within a warm instance — see header note).
const seenNonces = new Map<string, number>();
function nonceAlreadyUsed(nonce: string): boolean {
  const now = Date.now();
  for (const [k, exp] of seenNonces) if (exp <= now) seenNonces.delete(k);
  if (seenNonces.has(nonce)) return true;
  seenNonces.set(nonce, now + NONCE_TTL_MS);
  return false;
}

/**
 * Verify the request originates from HQ: egress IP + HMAC signature + freshness.
 * Returns null on success, or a Response to return on failure.
 */
async function verifyHq(req: Request, rawBody: string): Promise<Response | null> {
  if (!HQ_BROKER_SECRET || HQ_BROKER_SECRET.length < 32) {
    console.error('HQ_BROKER_SECRET missing or too short');
    return fail('not_configured', 'Broker secret not configured', 500);
  }
  const ip = getClientIp(req);
  if (HQ_ALLOWED_IPS.length === 0 || !HQ_ALLOWED_IPS.includes(ip)) {
    console.warn('Rejected caller IP:', ip);
    return fail('forbidden_ip', 'Caller IP not allowed', 401);
  }

  const ts = req.headers.get('X-HQ-Timestamp') ?? '';
  const nonce = req.headers.get('X-HQ-Nonce') ?? '';
  const sig = req.headers.get('X-HQ-Signature') ?? '';
  if (!ts || !nonce || !sig) {
    return fail('bad_signature', 'Missing signature headers', 401);
  }

  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum)) {
    return fail('bad_signature', 'Invalid timestamp', 401);
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > MAX_SKEW_SECONDS) {
    return fail('bad_signature', 'Request timestamp outside allowed window', 401);
  }

  const expected = await hmacHex(HQ_BROKER_SECRET, `${ts}.${nonce}.${rawBody}`);
  if (!timingSafeEqual(expected, sig.trim().toLowerCase())) {
    return fail('bad_signature', 'Signature verification failed', 401);
  }

  // Signature is validated before the nonce is burned, so a bad signature never
  // consumes a nonce. Replay of a valid (ts, nonce, body) is rejected here.
  if (nonceAlreadyUsed(nonce)) {
    return fail('bad_signature', 'Nonce already used', 401);
  }
  return null;
}

async function isTenant(admin: Admin, userId: string): Promise<boolean> {
  const { data, error } = await admin.rpc('has_role', { _user_id: userId, _role: 'tenant' });
  if (error) {
    console.error('has_role(tenant) failed:', error.message);
    return false;
  }
  return data === true;
}

// Resolve the first REQUIRED workflow step for a work type → pending_<role>.
// Mirrors src/hooks/useWorkPermits/_shared.ts getFirstWorkflowStep.
async function firstWorkflowStep(
  admin: Admin,
  workTypeId: string,
): Promise<{ roleName: string; status: string } | null> {
  const { data: wt } = await admin
    .from('work_types')
    .select('workflow_template_id')
    .eq('id', workTypeId)
    .maybeSingle();
  if (!wt?.workflow_template_id) return null;

  const { data: steps } = await admin
    .from('workflow_steps')
    .select('id, step_order, is_required_default, roles:role_id(name)')
    .eq('workflow_template_id', wt.workflow_template_id)
    .order('step_order', { ascending: true });
  if (!steps?.length) return null;

  const { data: configs } = await admin
    .from('work_type_step_config')
    .select('workflow_step_id, is_required')
    .eq('work_type_id', workTypeId);

  for (const step of steps) {
    const role = step.roles as { name: string } | null;
    if (!role) continue;
    const cfg = configs?.find((c: { workflow_step_id: string }) => c.workflow_step_id === step.id);
    const required = cfg !== undefined ? cfg.is_required : (step.is_required_default ?? true);
    if (required) return { roleName: role.name, status: `pending_${role.name}` };
  }
  return null;
}

// Ordered REQUIRED roles (name + label) for a work type's workflow, for steps[].
async function orderedRequiredRoles(
  admin: Admin,
  workTypeId: string | null,
): Promise<{ name: string; label: string }[]> {
  if (!workTypeId) return [];
  const { data: wt } = await admin
    .from('work_types')
    .select('workflow_template_id')
    .eq('id', workTypeId)
    .maybeSingle();
  if (!wt?.workflow_template_id) return [];
  const { data: steps } = await admin
    .from('workflow_steps')
    .select('id, step_order, is_required_default, roles:role_id(name, label)')
    .eq('workflow_template_id', wt.workflow_template_id)
    .order('step_order', { ascending: true });
  if (!steps?.length) return [];
  const { data: configs } = await admin
    .from('work_type_step_config')
    .select('workflow_step_id, is_required')
    .eq('work_type_id', workTypeId);

  const roles: { name: string; label: string }[] = [];
  for (const step of steps) {
    const role = step.roles as { name: string; label: string } | null;
    if (!role) continue;
    const cfg = configs?.find((c: { workflow_step_id: string }) => c.workflow_step_id === step.id);
    const required = cfg !== undefined ? cfg.is_required : (step.is_required_default ?? true);
    if (required) roles.push({ name: role.name, label: role.label });
  }
  return roles;
}

type Step = {
  key: string;
  name_en: string;
  name_ar: string;
  state: 'done' | 'now' | 'todo' | 'stopped';
  at?: string | null;
  by?: string | null;
  comment?: string | null;
};

// Build the portal-shaped steps[] from a permit row + its required roles.
// Source of truth is the legacy per-role columns on work_permits
// (<role>_status/_date/_approver_name/_comments).
// The DB has no Arabic role labels, so name_ar falls back to the English label.
function buildSteps(permit: Record<string, unknown>, roles: { name: string; label: string }[]): Step[] {
  const status = String(permit.status ?? '');
  const activeRole = status.startsWith('pending_')
    ? status.slice('pending_'.length)
    : (status === 'submitted' || status === 'under_review')
    ? roles[0]?.name ?? null
    : null;

  const steps: Step[] = roles.map((role) => {
    const p = role.name;
    const st = permit[`${p}_status`] as string | null | undefined;
    let state: Step['state'];
    if (st === 'approved' || st === 'skipped') state = 'done';
    else if (st === 'rejected') state = 'stopped';
    else if (p === activeRole) state = 'now';
    else state = 'todo';

    const step: Step = { key: p, name_en: role.label, name_ar: role.label, state };
    if (state === 'done' || state === 'stopped') {
      step.at = (permit[`${p}_date`] as string | null) ?? null;
      step.by = (permit[`${p}_approver_name`] as string | null) ?? null;
      step.comment = (permit[`${p}_comments`] as string | null) ?? null;
    }
    return step;
  });

  // Permit halted (rework/rejected) but no per-role rejection recorded:
  // mark the first non-done step as stopped so the portal shows the halt.
  if ((status === 'rework_needed' || status === 'rejected') && !steps.some((s) => s.state === 'stopped')) {
    const firstPending = steps.find((s) => s.state !== 'done');
    if (firstPending) {
      firstPending.state = 'stopped';
      firstPending.at = firstPending.at ?? null;
      firstPending.by = firstPending.by ?? null;
      firstPending.comment = firstPending.comment ?? (permit.rework_comments as string | null) ?? null;
    }
  }
  return steps;
}

// Load required roles for a set of work_type ids once (shared by status/export).
async function loadRolesByWorkType(
  admin: Admin,
  workTypeIds: (string | null)[],
): Promise<Map<string, { name: string; label: string }[]>> {
  const unique = [...new Set(workTypeIds.filter((x): x is string => !!x))];
  const map = new Map<string, { name: string; label: string }[]>();
  await Promise.all(
    unique.map(async (id) => {
      map.set(id, await orderedRequiredRoles(admin, id));
    }),
  );
  return map;
}

// Decode a base64 string (optionally a data: URL) to raw bytes. Throws on
// malformed input so the caller can return a 422.
function decodeBase64(input: string): Uint8Array {
  const comma = input.indexOf(',');
  const b64 = input.startsWith('data:') && comma >= 0 ? input.slice(comma + 1) : input;
  const bin = atob(b64); // throws DOMException on invalid base64
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// Count permit_attachments rows per permit for a set of ids (shared by
// status/export). Rows in this categorized table are the forward source of
// truth; callers reconcile with the legacy work_permits.attachments[] length.
async function loadAttachmentCounts(
  admin: Admin,
  permitIds: string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (permitIds.length === 0) return map;
  const { data } = await admin
    .from('permit_attachments')
    .select('permit_id')
    .in('permit_id', permitIds);
  for (const r of (data ?? []) as { permit_id: string }[]) {
    map.set(r.permit_id, (map.get(r.permit_id) ?? 0) + 1);
  }
  return map;
}

// attachment_count for a permit = the larger of its categorized-table row count
// and its legacy work_permits.attachments[] length. New permits write BOTH (so
// the two match); legacy permits predate the table and have only the array —
// taking the max covers both without under- or double-counting.
function attachmentCount(permit: Record<string, unknown>, tableCount: number): number {
  const arr = permit.attachments;
  const arrLen = Array.isArray(arr) ? arr.length : 0;
  return Math.max(tableCount, arrLen);
}

// ─────────────────────────────── actions ────────────────────────────────

async function actionReference(admin: Admin): Promise<Response> {
  const [{ data: workTypes }, { data: locations }, { data: catRows }, { data: templates }] =
    await Promise.all([
      admin.from('work_types').select('id, name, requires_pm, workflow_template_id'),
      admin.from('work_locations').select('id, name, is_active').eq('is_active', true),
      admin.from('request_category_work_types').select('request_category, work_type_id'),
      admin.from('workflow_templates').select('id, name'),
    ]);

  const templateName = new Map<string, string>(
    (templates ?? []).map((t: { id: string; name: string }) => [t.id, t.name]),
  );

  const sortedWt = [...(workTypes ?? [])].sort(
    (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name),
  );
  const work_types = sortedWt.map(
    (
      w: { id: string; name: string; requires_pm: boolean; workflow_template_id: string | null },
      i: number,
    ) => ({
      id: w.id,
      name_en: w.name,
      name_ar: w.name, // DB has no Arabic work-type names
      sort: i + 1,
      active: true,
      extra: {
        workflow: w.workflow_template_id ? templateName.get(w.workflow_template_id) ?? null : null,
        requires_pm: !!w.requires_pm,
      },
    }),
  );

  const sortedLoc = [...(locations ?? [])].sort(
    (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name),
  );
  const locations_out = sortedLoc.map(
    (l: { id: string; name: string; is_active: boolean | null }, i: number) => ({
      id: l.id,
      name_en: l.name,
      name_ar: l.name, // DB has no Arabic location names
      sort: i + 1,
      active: l.is_active !== false,
    }),
  );

  const byCat = new Map<string, string[]>();
  for (const r of catRows ?? []) {
    const arr = byCat.get(r.request_category) ?? [];
    arr.push(r.work_type_id);
    byCat.set(r.request_category, arr);
  }
  const categories = [...byCat.entries()]
    .map(([key, ids]) => {
      const label = CATEGORY_LABELS[key];
      return {
        id: key,
        name_en: label?.en ?? key,
        name_ar: label?.ar ?? label?.en ?? key,
        sort: label?.sort ?? 99,
        extra: { work_type_ids: ids },
      };
    })
    .sort((a, b) => a.sort - b.sort);

  return json({ work_types, locations: locations_out, categories });
}

const accountSchema = z
  .object({
    action: z.literal('account'),
    profile_id: z.string().uuid().nullable().optional(),
    email: z.string().email(),
    contract_version: z.string().optional(),
  })
  .strict();

async function actionAccount(admin: Admin, body: z.infer<typeof accountSchema>): Promise<Response> {
  // 1. Explicit mapping by profile_id (made in the portal).
  if (body.profile_id) {
    const { data: p } = await admin
      .from('profiles')
      .select('id, email, full_name, company_name')
      .eq('id', body.profile_id)
      .maybeSingle();
    if (p && (await isTenant(admin, p.id))) {
      return json({
        found: true,
        profile_id: p.id,
        email: p.email,
        full_name: p.full_name,
        company_name: p.company_name,
      });
    }
    // fall through to e-mail match if the mapped id is gone / not a tenant
  }

  // 2. Exact, case-insensitive e-mail match. Escape LIKE wildcards so '_' and
  //    '%' in an address are treated literally, then re-check exact equality in
  //    JS so an over-broad match can never slip through.
  const escaped = body.email.replace(/([\\%_])/g, '\\$1');
  const { data: rows } = await admin
    .from('profiles')
    .select('id, email, full_name, company_name')
    .ilike('email', escaped);
  const match = (rows ?? []).find(
    (r: { email: string }) => r.email.toLowerCase() === body.email.toLowerCase(),
  );
  if (match && (await isTenant(admin, match.id))) {
    return json({
      found: true,
      profile_id: match.id,
      email: match.email,
      full_name: match.full_name,
      company_name: match.company_name,
    });
  }
  return json({ found: false });
}

const createSchema = z
  .object({
    action: z.literal('create_permit'),
    contract_version: z.string().optional(),
    portal_request_id: z.string().uuid(),
    portal_ref_no: z.string().min(1),
    requester_profile_id: z.string().uuid(),
    company: z
      .object({ name_en: z.string().optional(), bp_numbers: z.array(z.string()).optional() })
      .partial()
      .optional(),
    permit: z
      .object({
        urgency: z.enum(['normal', 'urgent']).default('normal'),
        contractor_name: z.string().min(1),
        contact_mobile: z.string().min(1),
        back_of_house: z.boolean().optional().default(false),
        building_zone: z.string().nullable().optional(),
        unit: z.string().min(1),
        floor: z.string().min(1),
        work_location_id: z.string().uuid().nullable().optional(),
        work_location_other: z.string().nullable().optional(),
        work_type_id: z.string().uuid(),
        work_description: z.string().min(1),
        work_date_from: z.string().min(1),
        work_date_to: z.string().min(1),
        work_time_from: z.string().min(1),
        work_time_to: z.string().min(1),
        request_category: z.string().min(1),
      })
      .strict(),
  })
  .strict();

async function actionCreatePermit(admin: Admin, body: z.infer<typeof createSchema>): Promise<Response> {
  const p = body.permit;

  // 1. Idempotency on category_details->>portal_request_id.
  const { data: existing } = await admin
    .from('work_permits')
    .select('id, permit_no, status, requester_id, requester_email')
    .eq('category_details->>portal_request_id', body.portal_request_id)
    .maybeSingle();
  if (existing) {
    const { data: prof } = await admin
      .from('profiles')
      .select('email, company_name')
      .eq('id', existing.requester_id)
      .maybeSingle();
    return json({
      permit_id: existing.id,
      permit_no: existing.permit_no,
      status: existing.status,
      profile_id: existing.requester_id,
      email: prof?.email ?? existing.requester_email ?? null,
      company_name: prof?.company_name ?? null,
      existing: true,
    });
  }

  // 2. Requester must be a tenant profile.
  const { data: requester } = await admin
    .from('profiles')
    .select('id, email, full_name, company_name')
    .eq('id', body.requester_profile_id)
    .maybeSingle();
  if (!requester || !(await isTenant(admin, requester.id))) {
    return fail('requester_not_tenant', 'Requester is not a tenant profile', 409);
  }

  // 3. Permit number.
  const { data: rpcNo, error: rpcErr } = await admin.rpc('next_permit_number_today');
  if (rpcErr || !rpcNo) {
    console.error('next_permit_number_today failed:', rpcErr?.message);
    return fail('permit_number_failed', 'Failed to allocate permit number', 500);
  }
  const permitNo = rpcNo as string;

  // 4. First required workflow step → initial status pending_<role>.
  const step = await firstWorkflowStep(admin, p.work_type_id);
  if (!step) {
    return fail('no_workflow', 'No workflow configured for this work type', 409);
  }

  // 5. Resolve the required work_location text column.
  let workLocationText = p.work_location_other ?? '';
  if (p.work_location_id) {
    const { data: loc } = await admin
      .from('work_locations')
      .select('name')
      .eq('id', p.work_location_id)
      .maybeSingle();
    if (loc?.name) workLocationText = loc.name;
  }
  if (!workLocationText) workLocationText = '—';

  // 6. Contractor registry (best effort).
  let contractorId: string | null = null;
  try {
    const { data: cid } = await admin.rpc('upsert_contractor', {
      p_name: p.contractor_name,
      p_phone: p.contact_mobile,
      p_tenant_id: requester.id,
    });
    contractorId = (cid as string) ?? null;
  } catch (e) {
    console.warn('upsert_contractor failed (non-fatal):', e);
  }

  // 7. Insert the permit.
  const categoryDetails = {
    portal_request_id: body.portal_request_id,
    portal_ref_no: body.portal_ref_no,
    source: 'customer_portal',
    company: body.company ?? null,
    bp_numbers: body.company?.bp_numbers ?? [],
  };

  const { data: permit, error: insErr } = await admin
    .from('work_permits')
    .insert({
      permit_no: permitNo,
      requester_id: requester.id,
      requester_name: requester.full_name ?? requester.email,
      requester_email: requester.email,
      contractor_name: p.contractor_name,
      contact_mobile: p.contact_mobile,
      back_of_house: p.back_of_house ?? false,
      building_zone: p.building_zone ?? null,
      unit: p.unit,
      floor: p.floor,
      work_location: workLocationText,
      work_location_id: p.work_location_id ?? null,
      work_location_other: p.work_location_other ?? null,
      work_type_id: p.work_type_id,
      work_description: p.work_description,
      work_date_from: p.work_date_from,
      work_date_to: p.work_date_to,
      work_time_from: p.work_time_from,
      work_time_to: p.work_time_to,
      status: step.status,
      urgency: p.urgency,
      request_category: p.request_category,
      source: 'customer_portal',
      contractor_id: contractorId,
      category_details: categoryDetails,
    })
    .select('id, permit_no, status')
    .single();

  if (insErr || !permit) {
    console.error('work_permits insert failed:', insErr?.message);
    return fail('insert_failed', insErr?.message ?? 'Failed to create permit', 500);
  }

  // 8. Activity log — performed by the portal.
  await admin.from('activity_logs').insert({
    permit_id: permit.id,
    action: 'Permit Created',
    performed_by: 'Customer portal',
    details: `Permit ${permitNo} submitted via Customer Portal (ref ${body.portal_ref_no})`,
  });

  // 9. Notify active approvers — replicate dispatch-permit-notification's
  //    permit_pending branch (dispatch itself refuses service-role callers, so
  //    we call its building blocks directly). Best-effort; never blocks.
  try {
    const { data: np } = await admin.rpc('notify_permit_active_approvers', {
      p_permit_id: permit.id,
      p_notification_type: 'new_permit',
    });
    const no = np?.permit_no ?? permitNo;
    if (np?.user_ids?.length) {
      admin.functions
        .invoke('send-push-notification', {
          body: {
            userIds: np.user_ids,
            title: 'Approval required',
            message: `${no} requires your review`,
            data: { permitId: permit.id, url: '/inbox' },
          },
        })
        .catch((e: unknown) => console.error('push invoke failed:', e));
    }
    if (np?.emails?.length) {
      admin.functions
        .invoke('send-email-notification', {
          body: {
            to: np.emails,
            notificationType: 'new_permit',
            subject: `Work Permit Awaiting Review: ${no}`,
            permitId: permit.id,
            permitNo: no,
            details: { permitId: permit.id, requesterName: np.requester_name, urgency: np.urgency },
          },
        })
        .catch((e: unknown) => console.error('email invoke failed:', e));
    }
  } catch (e) {
    console.error('approver notification failed (non-fatal):', e);
  }

  return json({
    permit_id: permit.id,
    permit_no: permit.permit_no,
    status: permit.status,
    profile_id: requester.id,
    email: requester.email,
    company_name: requester.company_name,
    existing: false,
  });
}

const statusSchema = z
  .object({
    action: z.literal('status'),
    contract_version: z.string().optional(),
    permit_ids: z.array(z.string().uuid()).min(1).max(200),
  })
  .strict();

// Columns needed to derive status + steps (legacy per-role columns included).
const STEP_COLUMNS =
  'id, permit_no, status, pdf_url, updated_at, work_type_id, parent_permit_id, rework_version, rework_comments, ' +
  'created_at, work_date_from, work_date_to, unit, floor, building_zone, requester_email, requester_name, ' +
  'contractor_name, category_details, source, attachments, ' +
  'helpdesk_status, helpdesk_date, helpdesk_approver_name, helpdesk_comments, ' +
  'pm_status, pm_date, pm_approver_name, pm_comments, ' +
  'pd_status, pd_date, pd_approver_name, pd_comments, ' +
  'bdcr_status, bdcr_date, bdcr_approver_name, bdcr_comments, ' +
  'mpr_status, mpr_date, mpr_approver_name, mpr_comments, ' +
  'it_status, it_date, it_approver_name, it_comments, ' +
  'fitout_status, fitout_date, fitout_approver_name, fitout_comments, ' +
  'ecovert_supervisor_status, ecovert_supervisor_date, ecovert_supervisor_approver_name, ecovert_supervisor_comments, ' +
  'pmd_coordinator_status, pmd_coordinator_date, pmd_coordinator_approver_name, pmd_coordinator_comments, ' +
  'customer_service_status, customer_service_date, customer_service_approver_name, customer_service_comments, ' +
  'cr_coordinator_status, cr_coordinator_date, cr_coordinator_approver_name, cr_coordinator_comments, ' +
  'head_cr_status, head_cr_date, head_cr_approver_name, head_cr_comments, ' +
  'fmsp_approval_status, fmsp_approval_date, fmsp_approval_approver_name, fmsp_approval_comments';

async function actionStatus(admin: Admin, body: z.infer<typeof statusSchema>): Promise<Response> {
  const { data: permits } = await admin
    .from('work_permits')
    .select(STEP_COLUMNS)
    .in('id', body.permit_ids);
  const list = permits ?? [];

  const rolesByWt = await loadRolesByWorkType(
    admin,
    list.map((x: Record<string, unknown>) => x.work_type_id as string | null),
  );
  const attachmentCounts = await loadAttachmentCounts(
    admin,
    list.map((x: Record<string, unknown>) => x.id as string),
  );

  // Newest replacement (child with parent_permit_id = this permit).
  const { data: children } = await admin
    .from('work_permits')
    .select('id, permit_no, parent_permit_id, rework_version')
    .in('parent_permit_id', body.permit_ids);
  const replacedBy = new Map<string, { id: string; no: string; rank: number }>();
  for (const c of children ?? []) {
    const rank = c.rework_version ?? 0;
    const cur = replacedBy.get(c.parent_permit_id);
    if (!cur || rank > cur.rank) {
      replacedBy.set(c.parent_permit_id, { id: c.id, no: c.permit_no, rank });
    }
  }

  const out = list.map((permit: Record<string, unknown>) => {
    const roles = rolesByWt.get(permit.work_type_id as string) ?? [];
    const rep = replacedBy.get(permit.id as string);
    const base: Record<string, unknown> = {
      permit_id: permit.id,
      permit_no: permit.permit_no,
      status: permit.status,
      pdf_ready: !!permit.pdf_url,
      updated_at: permit.updated_at,
      attachment_count: attachmentCount(permit, attachmentCounts.get(permit.id as string) ?? 0),
      steps: buildSteps(permit, roles),
    };
    if (rep) {
      base.replaced_by_id = rep.id;
      base.replaced_by_no = rep.no;
    }
    return base;
  });

  return json({ permits: out });
}

const exportSchema = z
  .object({
    action: z.literal('export'),
    contract_version: z.string().optional(),
    updated_since: z.string().optional(),
    cursor: z.string().nullable().optional(),
    limit: z.number().int().positive().max(1000).optional(),
  })
  .strict();

async function actionExport(admin: Admin, body: z.infer<typeof exportSchema>): Promise<Response> {
  const limit = body.limit ?? 500;
  const since = body.updated_since ?? '2020-01-01T00:00:00Z';

  // Keyset pagination on (updated_at, id). Cursor is base64 of "updated_at|id".
  let cUpdated: string | null = null;
  let cId: string | null = null;
  if (body.cursor) {
    try {
      const [u, i] = atob(body.cursor).split('|');
      cUpdated = u;
      cId = i;
    } catch {
      return fail('bad_cursor', 'Invalid cursor', 400);
    }
  }

  let q = admin
    .from('work_permits')
    .select(STEP_COLUMNS + ', work_types(name), work_locations(name)')
    .gte('updated_at', since)
    .order('updated_at', { ascending: true })
    .order('id', { ascending: true })
    .limit(limit);

  if (cUpdated && cId) {
    // (updated_at, id) strictly greater than the cursor.
    q = q.or(`updated_at.gt.${cUpdated},and(updated_at.eq.${cUpdated},id.gt.${cId})`);
  }

  const { data: permits, error } = await q;
  if (error) {
    console.error('export query failed:', error.message);
    return fail('export_failed', error.message, 500);
  }
  const list = permits ?? [];
  const rolesByWt = await loadRolesByWorkType(
    admin,
    list.map((x: Record<string, unknown>) => x.work_type_id as string | null),
  );
  const attachmentCounts = await loadAttachmentCounts(
    admin,
    list.map((x: Record<string, unknown>) => x.id as string),
  );

  const out = list.map((permit: Record<string, unknown>) => {
    const cd = (permit.category_details as Record<string, unknown> | null) ?? null;
    const fromPortal = !!cd?.portal_request_id || permit.source === 'customer_portal';
    const roles = rolesByWt.get(permit.work_type_id as string) ?? [];
    return {
      permit_id: permit.id,
      permit_no: permit.permit_no,
      status: permit.status,
      created_at: permit.created_at,
      updated_at: permit.updated_at,
      work_date_from: permit.work_date_from,
      work_date_to: permit.work_date_to,
      work_type: (permit.work_types as { name: string } | null)?.name ?? null,
      work_location: (permit.work_locations as { name: string } | null)?.name ?? null,
      unit: permit.unit,
      floor: permit.floor,
      building_zone: permit.building_zone,
      requester_email: permit.requester_email,
      requester_name: permit.requester_name,
      company_name: (cd?.company as { name_en?: string } | null)?.name_en ?? null,
      contractor_name: permit.contractor_name,
      source: fromPortal ? 'customer_portal' : 'workpermits',
      portal_request_id: (cd?.portal_request_id as string | null) ?? null,
      parent_permit_id: permit.parent_permit_id ?? null,
      pdf_ready: !!permit.pdf_url,
      attachment_count: attachmentCount(permit, attachmentCounts.get(permit.id as string) ?? 0),
      steps: buildSteps(permit, roles),
    };
  });

  let next_cursor: string | null = null;
  if (list.length === limit && list.length > 0) {
    const last = list[list.length - 1] as Record<string, unknown>;
    next_cursor = btoa(`${last.updated_at}|${last.id}`);
  }

  return json({ permits: out, next_cursor });
}

const addAttachmentSchema = z
  .object({
    action: z.literal('add_attachment'),
    contract_version: z.string().optional(),
    permit_id: z.string().uuid(),
    portal_file_id: z.string().uuid(),
    file_name: z.string().min(1),
    mime_type: z.string().optional(),
    file_size: z.number().int().nonnegative().optional(),
    document_type: z.enum(['civil_id', 'driving_license', 'other']),
    content_base64: z.string().min(1),
  })
  .strict();

async function actionAddAttachment(
  admin: Admin,
  body: z.infer<typeof addAttachmentSchema>,
): Promise<Response> {
  // 1. Idempotency on portal_file_id — a retried relay returns the existing row.
  const { data: existing } = await admin
    .from('permit_attachments')
    .select('id, file_path')
    .eq('portal_file_id', body.portal_file_id)
    .maybeSingle();
  if (existing) {
    return json({ attachment_id: existing.id, file_path: existing.file_path, existing: true });
  }

  // 2. Permit must exist AND be a customer-portal permit.
  const { data: permit } = await admin
    .from('work_permits')
    .select('id, requester_id, source, attachments')
    .eq('id', body.permit_id)
    .maybeSingle();
  if (!permit || permit.source !== 'customer_portal') {
    return fail('permit_not_portal', 'Permit not found or not a customer-portal permit', 409);
  }

  // 3. Validate the extension (same allow-list as the in-app uploader).
  const ext = body.file_name.split('.').pop()?.toLowerCase() ?? '';
  const allowedMimes = ATTACHMENT_ALLOWED_TYPES[ext];
  if (!ext || !allowedMimes) {
    return fail('invalid_file', `File type ".${ext}" is not allowed`, 422);
  }

  // 4. Decode and validate the actual byte size (authoritative, not file_size).
  let bytes: Uint8Array;
  try {
    bytes = decodeBase64(body.content_base64);
  } catch {
    return fail('invalid_file', 'content_base64 is not valid base64', 422);
  }
  if (bytes.length === 0) return fail('invalid_file', 'File is empty', 422);
  if (bytes.length > ATTACHMENT_MAX_BYTES) {
    return fail('invalid_file', 'File exceeds maximum size of 10MB', 422);
  }

  // 4b. Sanity-check the declared mime against the extension. Mirror the in-app
  //     validator: warn only (browsers/HQ often omit or mislabel it), don't reject.
  if (body.mime_type && body.mime_type !== '' && !allowedMimes.includes(body.mime_type)) {
    console.warn(
      `add_attachment mime mismatch for ${body.file_name}: .${ext} expected ` +
        `${allowedMimes.filter(Boolean).join(' or ')}, got ${body.mime_type}`,
    );
  }

  const contentType =
    (body.mime_type && body.mime_type !== '' ? body.mime_type : null) ??
    allowedMimes.find((m) => m) ??
    'application/octet-stream';
  const filePath = `customer-portal/${body.permit_id}/${body.portal_file_id}.${ext}`;

  // 5. Upload to storage. Path is deterministic from portal_file_id, so upsert
  //    makes a retried relay safe (it overwrites identical bytes).
  const { error: upErr } = await admin.storage
    .from('permit-attachments')
    .upload(filePath, bytes, { contentType, upsert: true });
  if (upErr) {
    console.error('attachment upload failed:', upErr.message);
    return fail('upload_failed', upErr.message, 500);
  }

  // 6. Insert the categorized attachment row. 'other' is never extracted.
  const initialStatus = body.document_type === 'other' ? 'skipped' : 'pending';
  const { data: inserted, error: insErr } = await admin
    .from('permit_attachments')
    .insert({
      permit_id: body.permit_id,
      file_path: filePath,
      file_name: body.file_name,
      file_size: bytes.length,
      mime_type: contentType,
      document_type: body.document_type,
      uploaded_by: permit.requester_id,
      portal_file_id: body.portal_file_id,
      extraction_status: initialStatus,
    })
    .select('id, file_path')
    .single();

  if (insErr || !inserted) {
    // Concurrent relay of the same portal_file_id loses the unique-index race:
    // re-read and return the winner instead of failing.
    const { data: dup } = await admin
      .from('permit_attachments')
      .select('id, file_path')
      .eq('portal_file_id', body.portal_file_id)
      .maybeSingle();
    if (dup) return json({ attachment_id: dup.id, file_path: dup.file_path, existing: true });
    console.error('permit_attachments insert failed:', insErr?.message);
    return fail('insert_failed', insErr?.message ?? 'Failed to insert attachment', 500);
  }

  // 7. Append the path to the legacy work_permits.attachments[] (append, don't
  //    overwrite) so array-based reads see it too.
  const currentPaths = Array.isArray(permit.attachments) ? (permit.attachments as string[]) : [];
  if (!currentPaths.includes(filePath)) {
    await admin
      .from('work_permits')
      .update({ attachments: [...currentPaths, filePath] })
      .eq('id', body.permit_id);
  }

  // 8. Activity log — performed by the portal (mirrors create_permit).
  await admin.from('activity_logs').insert({
    permit_id: body.permit_id,
    action: 'Attachment added',
    performed_by: 'Customer portal',
    details: `Attachment "${body.file_name}" (${body.document_type}) added via Customer Portal`,
  });

  // 9. AI extraction for ID documents — mirror DocumentsStep's invoke + payload.
  //    Best-effort: the attachment is already stored and linked; extraction only
  //    enriches the row and never blocks the response.
  if (body.document_type === 'civil_id' || body.document_type === 'driving_license') {
    try {
      const { data: result, error: exErr } = await admin.functions.invoke('extract-id-document', {
        body: {
          imageBase64: body.content_base64,
          mimeType: contentType,
          documentType: body.document_type,
        },
      });
      if (!exErr && result?.success && result.extracted) {
        const ex = result.extracted;
        await admin
          .from('permit_attachments')
          .update({
            extraction_status: 'success',
            extracted_name: ex.name ?? null,
            extracted_id_number: ex.id_number ?? null,
            extracted_expiry_date: ex.expiry_date ?? null,
            extracted_issue_date: ex.issue_date ?? null,
            extracted_nationality: ex.nationality ?? null,
            extracted_at: new Date().toISOString(),
          })
          .eq('id', inserted.id);
      } else {
        const reason = exErr?.message ?? result?.error ?? 'extraction_failed';
        await admin
          .from('permit_attachments')
          .update({ extraction_status: 'failed', extraction_error: String(reason) })
          .eq('id', inserted.id);
      }
    } catch (e) {
      console.error('extract-id-document invoke failed (non-fatal):', e);
      await admin
        .from('permit_attachments')
        .update({ extraction_status: 'failed', extraction_error: 'invoke_failed' })
        .eq('id', inserted.id);
    }
  }

  return json({ attachment_id: inserted.id, file_path: inserted.file_path, existing: false });
}

// ─────────────────────────────── entry ──────────────────────────────────

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail('method_not_allowed', 'POST required', 405);

  const rawBody = await req.text();

  const authFailure = await verifyHq(req, rawBody);
  if (authFailure) return authFailure;

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return fail('bad_body', 'Invalid JSON body', 400);
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return fail('bad_body', 'Body must be a JSON object', 400);
  }
  const obj = parsed as Record<string, unknown>;

  if (obj.contract_version !== '1') {
    return fail('bad_contract', 'Unsupported or missing contract_version', 400);
  }

  const admin: Admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  try {
    switch (obj.action) {
      case 'reference':
        return await actionReference(admin);
      case 'account': {
        const b = accountSchema.safeParse(obj);
        if (!b.success) return fail('bad_body', 'Invalid account request', 400);
        return await actionAccount(admin, b.data);
      }
      case 'create_permit': {
        const b = createSchema.safeParse(obj);
        if (!b.success) return fail('bad_body', JSON.stringify(b.error.flatten()), 400);
        return await actionCreatePermit(admin, b.data);
      }
      case 'status': {
        const b = statusSchema.safeParse(obj);
        if (!b.success) return fail('bad_body', 'Invalid status request', 400);
        return await actionStatus(admin, b.data);
      }
      case 'export': {
        const b = exportSchema.safeParse(obj);
        if (!b.success) return fail('bad_body', 'Invalid export request', 400);
        return await actionExport(admin, b.data);
      }
      case 'add_attachment': {
        const b = addAttachmentSchema.safeParse(obj);
        if (!b.success) return fail('bad_body', JSON.stringify(b.error.flatten()), 400);
        return await actionAddAttachment(admin, b.data);
      }
      default:
        return fail('bad_body', 'Unknown action', 400);
    }
  } catch (e) {
    console.error('hq-broker unexpected error:', e instanceof Error ? e.message : e);
    return fail('internal_error', 'Unexpected error', 500);
  }
};

if (import.meta.main) Deno.serve(handler);

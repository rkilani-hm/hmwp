// Isolated PostgreSQL tests for migration 0015. No production connections,
// accounts, JWTs, or sessions; identity and active-role checks are local stubs.
import { PGlite } from 'npm:@electric-sql/pglite@0.3.14';
import { assert, assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';

const db = new PGlite();
const callerId = '00000000-0000-0000-0000-000000000001';
const targetId = '00000000-0000-0000-0000-000000000002';
const permitId = '00000000-0000-0000-0000-000000000003';

await db.exec(`
  CREATE SCHEMA auth;
  CREATE ROLE anon NOLOGIN;
  CREATE ROLE authenticated NOLOGIN;
  CREATE ROLE service_role NOLOGIN BYPASSRLS;
  CREATE TYPE public.app_role AS ENUM ('admin');
  CREATE TABLE public.local_caller (uid uuid, admin boolean, staff boolean, action_role text);
  INSERT INTO public.local_caller VALUES ('${callerId}', false, true, 'helpdesk');
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS 'SELECT uid FROM public.local_caller';
  CREATE FUNCTION public.has_role(uuid, public.app_role) RETURNS boolean LANGUAGE sql STABLE AS 'SELECT admin FROM public.local_caller';
  CREATE FUNCTION public.get_my_action_role(uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS 'SELECT action_role FROM public.local_caller';
  CREATE FUNCTION public.is_non_tenant_staff(uuid) RETURNS boolean LANGUAGE sql STABLE AS 'SELECT staff FROM public.local_caller';

  CREATE TABLE public.work_permits (id uuid PRIMARY KEY, requester_id uuid);
  CREATE TABLE public.permit_adhoc_approvals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), permit_id uuid NOT NULL,
    requested_by_user_id uuid NOT NULL, requested_by_role text NOT NULL,
    target_user_id uuid NOT NULL, target_role text NOT NULL,
    status text NOT NULL DEFAULT 'pending', request_note text, comments text,
    signature text, signature_hash text, auth_method text, approved_at timestamptz,
    created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
  );
  CREATE TABLE public.permit_amendments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), permit_id uuid NOT NULL,
    amendment_type text NOT NULL, reason text, old_date_to date, old_time_to text,
    new_date_to date, new_time_to text, added_id_count integer,
    requested_by uuid, requested_by_name text, status text NOT NULL DEFAULT 'pending',
    resolved_by uuid, resolved_by_name text, resolved_at timestamptz, resolution_comment text,
    created_at timestamptz DEFAULT now()
  );
  CREATE TABLE public.push_subscriptions (endpoint text PRIMARY KEY, user_id uuid);
  CREATE TABLE public.profiles (
    id uuid PRIMARY KEY, account_status text DEFAULT 'pending', is_active boolean DEFAULT true,
    is_vip boolean DEFAULT false, company_id uuid, company_name text, department_id uuid,
    actor_type text DEFAULT 'approver', full_name text, phone text, signature_data text
  );

  ALTER TABLE public.work_permits ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.permit_adhoc_approvals ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.permit_amendments ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "fixture own permit select" ON public.work_permits FOR SELECT TO authenticated USING (requester_id = auth.uid());
  CREATE POLICY "fixture own profile select" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
  GRANT SELECT, UPDATE ON public.local_caller TO authenticated, service_role;
  GRANT SELECT, INSERT, UPDATE ON public.work_permits TO authenticated;
  GRANT SELECT, INSERT, UPDATE ON public.permit_adhoc_approvals TO authenticated;
  GRANT SELECT, INSERT, UPDATE ON public.permit_amendments TO authenticated;
  GRANT SELECT, UPDATE ON public.profiles TO authenticated;
  GRANT INSERT, UPDATE ON public.push_subscriptions TO authenticated;
  GRANT ALL ON public.permit_adhoc_approvals TO service_role;
  GRANT ALL ON public.permit_amendments TO service_role;

  INSERT INTO public.work_permits VALUES ('${permitId}', '${callerId}');
  INSERT INTO public.profiles (id, full_name, phone) VALUES ('${callerId}', 'Original name', '123');
`);
await db.exec(await Deno.readTextFile(new URL('../../../drizzle/migrations/0015_harden_approval_creation_push_and_profiles.sql', import.meta.url)));

async function asCaller(action: () => Promise<void>, role = 'authenticated') {
  await db.exec('BEGIN');
  try {
    await db.exec(`SET LOCAL ROLE ${role}`);
    await action();
  } finally {
    await db.exec('ROLLBACK');
  }
}

function adhocInsert(status = 'pending', extraColumn?: string, extraValue?: string) {
  return `INSERT INTO public.permit_adhoc_approvals
    (permit_id, requested_by_user_id, requested_by_role, target_user_id, target_role, status${extraColumn ? `, ${extraColumn}` : ''})
    VALUES ('${permitId}', '${callerId}', 'helpdesk', '${targetId}', 'pm', '${status}'${extraValue ? `, ${extraValue}` : ''})`;
}
function amendmentInsert(status = 'pending', extraColumn?: string, extraValue?: string) {
  return `INSERT INTO public.permit_amendments
    (permit_id, amendment_type, requested_by, requested_by_name, status${extraColumn ? `, ${extraColumn}` : ''})
    VALUES ('${permitId}', 'extend', '${callerId}', 'Original name', '${status}'${extraValue ? `, ${extraValue}` : ''})`;
}
const validAdhoc = adhocInsert();
const validAmendment = amendmentInsert();

Deno.test('genuine current approver can create a pending ad-hoc request', () => asCaller(async () => {
  await db.exec(validAdhoc);
  await db.exec('SET LOCAL ROLE service_role');
  const result = await db.query<{ count: number }>('SELECT count(*)::int AS count FROM public.permit_adhoc_approvals');
  assertEquals(result.rows[0].count, 1);
}));

for (const [label, status, column, value] of [
  ['approved status', 'approved', undefined, undefined],
  ['forged signature', 'pending', 'signature', `'forged'`],
  ['forged signature hash', 'pending', 'signature_hash', `'forged'`],
  ['forged auth method', 'pending', 'auth_method', `'password'`],
  ['forged approval time', 'pending', 'approved_at', 'now()'],
  ['forged comments', 'pending', 'comments', `'forged'`],
] as const) {
  Deno.test(`ad-hoc insert rejects ${label}`, () => asCaller(async () => {
    await assertRejects(() => db.exec(adhocInsert(status, column, value)));
  }));
}

Deno.test('ad-hoc insert requires the current active approver role', () => asCaller(async () => {
  await db.exec('UPDATE public.local_caller SET action_role = NULL');
  await assertRejects(() => db.exec(validAdhoc));
}));

Deno.test('genuine permit owner can request a pending amendment', () => asCaller(async () => {
  await db.exec(validAmendment);
  await db.exec('SET LOCAL ROLE service_role');
  const result = await db.query<{ count: number }>('SELECT count(*)::int AS count FROM public.permit_amendments');
  assertEquals(result.rows[0].count, 1);
}));

Deno.test('amendment insert rejects pre-approved status and resolved user', () => asCaller(async () => {
  await assertRejects(() => db.exec(amendmentInsert('approved')));
  await assertRejects(() => db.exec(amendmentInsert('pending', 'resolved_by', `'${targetId}'`)));
}));

Deno.test('amendment insert rejects forged resolver name, time, and comment', () => asCaller(async () => {
  await assertRejects(() => db.exec(amendmentInsert('pending', 'resolved_by_name', `'HSE'`)));
  await assertRejects(() => db.exec(amendmentInsert('pending', 'resolved_at', 'now()')));
  await assertRejects(() => db.exec(amendmentInsert('pending', 'resolution_comment', `'approved'`)));
}));

Deno.test('trusted service role can still resolve pending requests', () => asCaller(async () => {
  await db.exec(validAdhoc);
  await db.exec(validAmendment);
  await db.exec('SET LOCAL ROLE service_role');
  await db.exec("UPDATE public.permit_adhoc_approvals SET status = 'approved', signature = 'trusted', approved_at = now()");
  await db.exec("UPDATE public.permit_amendments SET status = 'approved', resolved_by = '" + targetId + "', resolved_at = now()");
  const result = await db.query<{ adhoc: string; amendment: string }>("SELECT (SELECT status FROM public.permit_adhoc_approvals) adhoc, (SELECT status FROM public.permit_amendments) amendment");
  assertEquals(result.rows[0], { adhoc: 'approved', amendment: 'approved' });
}));

for (const endpoint of [
  'https://fcm.googleapis.com/fcm/send/fixture',
  'https://updates.push.services.mozilla.com/wpush/v2/fixture',
  'https://web.push.apple.com/QFixture',
  'https://db3.notify.windows.com/?token=fixture',
]) {
  Deno.test(`push trigger accepts ${new URL(endpoint).hostname}`, () => asCaller(async () => {
    await db.exec(`INSERT INTO public.push_subscriptions VALUES ('${endpoint}', '${callerId}')`);
  }));
}

for (const endpoint of [
  'http://fcm.googleapis.com/fcm/send/fixture',
  'https://example.invalid/collect',
  'https://fcm.googleapis.com.example.invalid/collect',
  'https://fcm.googleapis.com@example.invalid/collect',
  'https://fcm.googleapis.com:444/fcm/send/fixture',
]) {
  Deno.test(`push trigger rejects ${endpoint}`, () => asCaller(async () => {
    await assertRejects(() => db.exec(`INSERT INTO public.push_subscriptions VALUES ('${endpoint}', '${callerId}')`));
  }));
}

Deno.test('push trigger also rejects an unsafe endpoint on update', () => asCaller(async () => {
  await db.exec(`INSERT INTO public.push_subscriptions VALUES ('https://fcm.googleapis.com/fcm/send/fixture', '${callerId}')`);
  await assertRejects(() => db.exec("UPDATE public.push_subscriptions SET endpoint = 'https://example.invalid/collect'"));
}));

Deno.test('profile policy allows ordinary self edits', () => asCaller(async () => {
  await db.exec("UPDATE public.profiles SET full_name = 'Edited name', phone = '456', signature_data = 'signature'");
  const result = await db.query<{ full_name: string; phone: string }>('SELECT full_name, phone FROM public.profiles');
  assertEquals(result.rows[0], { full_name: 'Edited name', phone: '456' });
}));

for (const [column, value] of [
  ['account_status', `'approved'`], ['is_active', 'false'], ['is_vip', 'true'],
  ['company_id', `'00000000-0000-0000-0000-000000000099'`], ['company_name', `'Other company'`], ['department_id', `'00000000-0000-0000-0000-000000000099'`],
  ['actor_type', `'reviewer'`],
] as const) {
  Deno.test(`profile policy rejects non-admin ${column} changes`, () => asCaller(async () => {
    await assertRejects(() => db.exec(`UPDATE public.profiles SET ${column} = ${value}`));
  }));
}

Deno.test('admin retains privileged profile control', () => asCaller(async () => {
  await db.exec('UPDATE public.local_caller SET admin = true');
  await db.exec("UPDATE public.profiles SET account_status = 'approved', is_vip = true");
  const result = await db.query<{ account_status: string; is_vip: boolean }>('SELECT account_status, is_vip FROM public.profiles');
  assertEquals(result.rows[0], { account_status: 'approved', is_vip: true });
}));

Deno.test('migration keeps service-role resolution grants and trigger present', async () => {
  const result = await db.query<{ trigger_count: number; helper_count: number }>(`SELECT
    (SELECT count(*)::int FROM pg_trigger WHERE tgname = 'validate_push_subscription_endpoint') trigger_count,
    (SELECT count(*)::int FROM pg_proc WHERE proname = 'self_profile_privileged_fields_unchanged') helper_count`);
  assertEquals(result.rows[0], { trigger_count: 1, helper_count: 1 });
  assert(result.rows[0].trigger_count === 1);
});

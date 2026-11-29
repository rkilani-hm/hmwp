// Fully isolated edge tests: all network responses are local fixtures.
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { isAllowedPushEndpoint } from '../_shared/push-endpoint.ts';
import { handler as push } from '../send-push-notification/index.ts';
import { handler as verifyApproval } from '../verify-signature-approval/index.ts';
import { handler as publicPermit } from '../public-permit-details/index.ts';
import { handler as notifyTenant, isRecentlyCreatedPendingTenant } from '../notify-new-tenant/index.ts';
import { handler as gatePassPdf } from '../email-gate-pass-pdf/index.ts';

const callerId = '00000000-0000-0000-0000-000000000001';
const permitId = '00000000-0000-0000-0000-000000000003';
const serviceKey = 'isolated-service-fixture';
Deno.env.set('SUPABASE_URL', 'https://isolated.invalid');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', serviceKey);
Deno.env.set('SUPABASE_ANON_KEY', 'isolated-anon-fixture');
Deno.env.set('VAPID_PUBLIC_KEY', 'isolated-public-fixture');
Deno.env.set('VAPID_PRIVATE_KEY', 'isolated-private-fixture');
Deno.env.delete('FCM_SERVICE_ACCOUNT');

const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
const request = (body: unknown, token?: string, ip = 'fixture-ip') => new Request('https://isolated.invalid/action', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body),
});
async function mocked(run: () => Promise<void>, route: (url: URL, method: string, init?: RequestInit) => Response | Promise<Response>) {
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
    return route(url, method, init);
  };
  try { await run(); } finally { globalThis.fetch = original; }
}

Deno.test('Web Push allowlist accepts documented providers and rejects SSRF variants', () => {
  for (const endpoint of [
    'https://fcm.googleapis.com/fcm/send/id',
    'https://updates.push.services.mozilla.com/wpush/v2/id',
    'https://web.push.apple.com/QID',
    'https://db3.notify.windows.com/?token=id',
  ]) assertEquals(isAllowedPushEndpoint(endpoint), true);
  for (const endpoint of [
    'http://fcm.googleapis.com/fcm/send/id', 'https://example.invalid',
    'https://fcm.googleapis.com.example.invalid', 'https://fcm.googleapis.com@example.invalid',
    'https://fcm.googleapis.com:444/fcm/send/id', 'not a URL', null,
  ]) assertEquals(isAllowedPushEndpoint(endpoint), false);
});

Deno.test('push sender discards invalid stored endpoints without fetching them', async () => {
  let deleted = false;
  let delivered = 0;
  await mocked(async () => {
    const res = await push(request({ userId: callerId, title: 'Fixture', message: 'Fixture' }, 'browser-fixture'));
    assertEquals(res.status, 200);
    assertEquals((await res.json()).web.discarded, 1);
    assertEquals(deleted, true);
    assertEquals(delivered, 0);
  }, (url, method) => {
    if (url.pathname === '/auth/v1/user') return response({ id: callerId, email: 'caller@example.invalid' });
    if (url.hostname === 'example.invalid') { delivered++; throw new Error('SSRF endpoint was fetched'); }
    if (url.pathname === '/rest/v1/push_subscriptions' && method === 'GET') {
      return response([{ endpoint: 'https://example.invalid/collect', p256dh: 'fixture', auth: 'fixture' }]);
    }
    if (url.pathname === '/rest/v1/push_subscriptions' && method === 'DELETE') { deleted = true; return response([]); }
    if (url.pathname === '/rest/v1/device_tokens') return response([]);
    throw new Error(`Unexpected push route ${method} ${url}`);
  });
});

const approvalBody = { permitId, role: 'pm', comments: '', signature: null, approved: true, authMethod: 'password', password: 'fixture' };
const authRoute = (url: URL) => {
  if (url.pathname === '/auth/v1/user') return response({ id: callerId, email: 'approver@example.invalid' });
  if (url.pathname === '/auth/v1/token') return response({
    access_token: 'password-verified', refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 3600,
    user: { id: callerId, email: 'approver@example.invalid', aud: 'authenticated', role: 'authenticated' },
  });
  return null;
};

Deno.test('signed approval rejects a role that is not the current pending step', async () => {
  let decisionWrites = 0;
  await mocked(async () => {
    const res = await verifyApproval(request(approvalBody, 'browser-fixture'));
    assertEquals(res.status, 403);
    assert((await res.json()).error.includes('not currently awaiting'));
    assertEquals(decisionWrites, 0);
  }, (url, method) => {
    const auth = authRoute(url); if (auth) return auth;
    if (url.pathname === '/rest/v1/permit_active_approvers') return response([]);
    if (method !== 'GET') decisionWrites++;
    throw new Error(`Unexpected approval route ${method} ${url.pathname}`);
  });
});

Deno.test('current-step check still delegates role and ad-hoc authorization to the existing RPC', async () => {
  await mocked(async () => {
    const res = await verifyApproval(request(approvalBody, 'browser-fixture'));
    assertEquals(res.status, 403);
    assert((await res.json()).error.includes('Awaiting requested approval'));
  }, (url) => {
    const auth = authRoute(url); if (auth) return auth;
    if (url.pathname === '/rest/v1/permit_active_approvers') return response([{ role_name: 'pm' }]);
    if (url.pathname === '/rest/v1/rpc/authorize_permit_approval') {
      return response({ allowed: false, blocked_by_adhoc: true, blocked_by_name: 'Requested Approver' });
    }
    throw new Error(`Unexpected approval route ${url.pathname}`);
  });
});

Deno.test('public permit endpoint returns only status, dates, and archive flag', async () => {
  await mocked(async () => {
    const res = await publicPermit(request({ permitNo: 'WP-FIXTURE' }, undefined, 'public-fixture'));
    assertEquals(res.status, 200);
    const body = await res.json();
    assertEquals(Object.keys(body).sort(), ['approvals', 'attachments', 'permit'].sort());
    assertEquals(body.approvals, []);
    assertEquals(body.attachments, []);
    assertEquals(Object.keys(body.permit).sort(), ['is_archived', 'permit_no', 'status', 'work_date_from', 'work_date_to'].sort());
  }, (url, method) => {
    assertEquals(method, 'POST');
    assertEquals(url.pathname, '/rest/v1/rpc/get_public_permit_status');
    return response([{ permit_no: 'WP-FIXTURE', status: 'approved', work_date_from: '2026-11-29', work_date_to: '2026-11-30', is_archived: false }]);
  });
});

Deno.test('gate-pass PDF retains its authentication and document-access gate', async () => {
  let calls = 0;
  await mocked(async () => {
    const res = await gatePassPdf(request({ gatePassId: permitId, recipients: ['person@example.invalid'] }));
    assertEquals(res.status, 401);
    assertEquals(calls, 0);
  }, () => { calls++; throw new Error('Unexpected unauthenticated PDF request'); });
});

Deno.test('new-tenant review accepts only fresh pending profiles', () => {
  const now = Date.parse('2026-11-29T08:00:00Z');
  assertEquals(isRecentlyCreatedPendingTenant({ account_status: 'pending', created_at: '2026-11-29T07:50:00Z' }, now), true);
  assertEquals(isRecentlyCreatedPendingTenant({ account_status: 'approved', created_at: '2026-11-29T07:50:00Z' }, now), false);
  assertEquals(isRecentlyCreatedPendingTenant({ account_status: 'pending', created_at: '2026-11-29T07:40:00Z' }, now), false);
  assertEquals(isRecentlyCreatedPendingTenant({ account_status: 'pending', created_at: '2026-11-29T08:01:00Z' }, now), false);
  assertEquals(isRecentlyCreatedPendingTenant(null, now), false);
});

Deno.test('new-tenant handler sends once for a fresh application and never for an old one', async () => {
  let sends = 0;
  await mocked(async () => {
    const fresh = { email: 'fresh@example.invalid', account_status: 'pending', created_at: new Date().toISOString(), full_name: 'Fresh' };
    const first = await notifyTenant(request({ email: fresh.email }, undefined, 'fresh-ip'));
    const second = await notifyTenant(request({ email: fresh.email }, undefined, 'fresh-ip-2'));
    assertEquals(first.status, 200); assertEquals(second.status, 200);
    assertEquals(sends, 1);
    const old = await notifyTenant(request({ email: 'old@example.invalid' }, undefined, 'old-ip'));
    assertEquals(old.status, 200);
    assertEquals(sends, 1);
  }, async (url, method, init) => {
    if (url.pathname === '/rest/v1/profiles') {
      const email = decodeURIComponent(url.searchParams.get('email') ?? '').replace('eq.', '');
      if (email === 'fresh@example.invalid') return response([{ email, account_status: 'pending', created_at: new Date().toISOString(), full_name: 'Fresh' }]);
      if (email === 'old@example.invalid') return response([{ email, account_status: 'pending', created_at: '2020-01-01T00:00:00Z' }]);
      return response([]);
    }
    if (url.pathname === '/rest/v1/rpc/get_emails_for_role') return response({ emails: ['admin@example.invalid'] });
    if (url.pathname === '/functions/v1/send-email-notification') {
      assertEquals(method, 'POST'); sends++;
      const body = JSON.parse(String(init?.body));
      assertEquals(body.details.tenantEmail, 'fresh@example.invalid');
      return response({ success: true });
    }
    throw new Error(`Unexpected tenant route ${url.pathname}`);
  });
});

// Fully isolated edge tests: all network responses are local fixtures.
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { isAllowedPushEndpoint } from '../_shared/push-endpoint.ts';
import { handler as push } from '../send-push-notification/index.ts';
import { handler as verifyApproval } from '../verify-signature-approval/index.ts';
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

// The public function intentionally starts directly, exactly as deployed. Turn
// its handler into a data module for isolated tests without changing its code.
const publicPermitSource = await Deno.readTextFile(new URL('../public-permit-details/index.ts', import.meta.url));
const publicPermitStart = 'serve(async (req) => {';
if (!publicPermitSource.includes(publicPermitStart)) throw new Error('Public permit handler entrypoint changed');
let publicPermitModule = publicPermitSource.replace(
  publicPermitStart,
  'const publicPermit = async (req: Request): Promise<Response> => {',
);
const publicPermitEnd = publicPermitModule.lastIndexOf('});');
if (publicPermitEnd < 0) throw new Error('Public permit handler closing bracket missing');
publicPermitModule = `${publicPermitModule.slice(0, publicPermitEnd)}};\nexport { publicPermit };${publicPermitModule.slice(publicPermitEnd + 3)}`;
const { publicPermit } = await import(`data:application/typescript,${encodeURIComponent(publicPermitModule)}`) as {
  publicPermit: (req: Request) => Promise<Response>;
};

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

Deno.test('an approver with the right password is not rate limited by their own approvals', async () => {
  await mocked(async () => {
    for (let i = 1; i <= 7; i++) {
      const res = await verifyApproval(request(approvalBody, 'browser-fixture', 'busy-approver-ip'));
      await res.body?.cancel();
      assertEquals(res.status, 403, `approval ${i} should reach the step check, not the rate limiter`);
    }
  }, (url) => {
    const auth = authRoute(url); if (auth) return auth;
    if (url.pathname === '/rest/v1/permit_active_approvers') return response([]);
    throw new Error(`Unexpected approval route ${url.pathname}`);
  });
});

Deno.test('repeated wrong passwords are still locked out after five attempts', async () => {
  await mocked(async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await verifyApproval(request(approvalBody, 'browser-fixture', 'guessing-ip'));
      await res.body?.cancel();
      statuses.push(res.status);
    }
    assertEquals(statuses, [401, 401, 401, 401, 401, 429]);
  }, (url) => {
    if (url.pathname === '/auth/v1/token') return response({ error: 'invalid_grant', error_description: 'Invalid login credentials' }, 400);
    const auth = authRoute(url); if (auth) return auth;
    throw new Error(`Unexpected approval route ${url.pathname}`);
  });
});

Deno.test('an approval whose decision row was not saved is reported, not shown as success', async () => {
  let attempts = 0;
  await mocked(async () => {
    const res = await verifyApproval(request(approvalBody, 'browser-fixture', 'lost-write-ip'));
    assertEquals(res.status, 500);
    assert((await res.json()).error.includes('still with you'));
    assertEquals(attempts, 2);
  }, (url, method) => {
    const auth = authRoute(url); if (auth) return auth;
    if (url.pathname === '/rest/v1/permit_active_approvers') return response([{ role_name: 'pm' }]);
    if (url.pathname === '/rest/v1/rpc/authorize_permit_approval') return response({ allowed: true });
    if (url.pathname === '/rest/v1/profiles') return response({ full_name: 'Fixture Approver', actor_type: 'approver' });
    if (url.pathname === '/rest/v1/signature_audit_logs') return response(null, 201);
    if (url.pathname === '/rest/v1/work_permits') {
      return response({ id: permitId, permit_no: 'WP-FIXTURE', status: method === 'PATCH' ? 'pending_bdcr' : 'pending_pm' });
    }
    if (url.pathname === '/rest/v1/permit_approvals') { attempts++; return response({ message: 'fixture write failure' }, 500); }
    throw new Error(`Unexpected approval route ${method} ${url.pathname}`);
  });
});

const fullPermitFixture = {
  id: permitId,
  permit_no: 'WP-FIXTURE',
  status: 'approved',
  urgency: 'normal',
  created_at: '2026-11-28T08:00:00Z',
  verify_token: '64-character-secret-token-fixture',
  requester_name: 'Fixture Requester',
  requester_email: 'requester@example.invalid',
  contractor_name: 'Fixture Contractor',
  contact_mobile: '12345678',
  work_description: 'Fixture work',
  work_location: 'Fixture location',
  unit: '1',
  floor: '2',
  building_zone: 'business_tower',
  back_of_house: false,
  work_date_from: '2026-11-29',
  work_date_to: '2026-11-30',
  work_time_from: '09:00',
  work_time_to: '17:00',
  is_archived: false,
  work_types: { name: 'Fixture work type' },
};

Deno.test('public full permit view rejects a guessed number without a token or Kuwait location', async () => {
  let privateQueries = 0;
  await mocked(async () => {
    const res = await publicPermit(request({ permitNo: 'WP-FIXTURE', lat: 51.5072, lng: -0.1276 }, undefined, 'public-restricted'));
    assertEquals(res.status, 200);
    assertEquals(await res.json(), { full: false, reason: 'restricted' });
    assertEquals(privateQueries, 0);
  }, (url, method) => {
    if (url.pathname === '/rest/v1/work_permits' && method === 'GET') return response([fullPermitFixture]);
    privateQueries++;
    throw new Error(`Restricted lookup reached private data: ${method} ${url.pathname}`);
  });
});

Deno.test('public full permit view accepts the exact QR token without exposing it', async () => {
  let auditBody: any = null;
  await mocked(async () => {
    const res = await publicPermit(request({ permitNo: 'WP-FIXTURE', token: fullPermitFixture.verify_token }, undefined, 'public-token'));
    assertEquals(res.status, 200);
    const body = await res.json();
    assertEquals(body.full, true);
    assertEquals(body.permit.requester_name, 'Fixture Requester');
    assertEquals(body.permit.verify_token, undefined);
    assertEquals(body.permit.id, undefined);
    assertEquals(body.approvals.map((a: any) => a.role), ['helpdesk', 'pm']);
    assertEquals(body.attachments[0].url, 'https://isolated.invalid/storage/v1/object/sign/permit-attachments/fixture/file.pdf?token=fixture');
    assertEquals(auditBody.performed_by, 'Public (QR token)');
  }, (url, method, init) => {
    if (url.pathname === '/rest/v1/work_permits' && method === 'GET') return response([fullPermitFixture]);
    if (url.pathname === '/rest/v1/permit_approvals' && method === 'GET') return response([
      { role_name: 'pm', status: 'pending', approver_name: null, approved_at: null, workflow_steps: { step_order: 2 } },
      { role_name: 'helpdesk', status: 'approved', approver_name: 'Fixture Approver', approved_at: '2026-11-28T09:00:00Z', workflow_steps: { step_order: 1 } },
    ]);
    if (url.pathname === '/rest/v1/permit_attachments' && method === 'GET') return response([
      { file_path: 'fixture/file.pdf', file_name: 'fixture.pdf', mime_type: 'application/pdf', document_type: 'other' },
    ]);
    if (url.pathname.startsWith('/storage/v1/object/sign/permit-attachments/') && method === 'POST') {
      return response({ signedURL: '/object/sign/permit-attachments/fixture/file.pdf?token=fixture' });
    }
    if (url.pathname === '/rest/v1/activity_logs' && method === 'POST') {
      auditBody = JSON.parse(String(init?.body));
      return response([auditBody]);
    }
    throw new Error(`Unexpected token lookup route ${method} ${url.pathname}`);
  });
});

Deno.test('public full permit view allows an on-site Kuwait location without a token', async () => {
  let auditBody: any = null;
  await mocked(async () => {
    const res = await publicPermit(request({ permitNo: 'WP-FIXTURE', lat: 29.3759, lng: 47.9905 }, undefined, 'public-geo'));
    assertEquals(res.status, 200);
    const body = await res.json();
    assertEquals(body.full, true);
    assertEquals(body.permit.verify_token, undefined);
    assertEquals(auditBody.performed_by, 'Public (Kuwait geofence)');
    assert(auditBody.details.includes('geo 29.3759,47.9905'));
  }, (url, method, init) => {
    if (url.pathname === '/rest/v1/work_permits' && method === 'GET') return response([fullPermitFixture]);
    if (url.pathname === '/rest/v1/permit_approvals' && method === 'GET') return response([]);
    if (url.pathname === '/rest/v1/permit_attachments' && method === 'GET') return response([]);
    if (url.pathname === '/rest/v1/activity_logs' && method === 'POST') {
      auditBody = JSON.parse(String(init?.body));
      return response([auditBody]);
    }
    throw new Error(`Unexpected geofence lookup route ${method} ${url.pathname}`);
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

// Bulk approval with one fingerprint check. Isolated: the database is an
// in-memory fixture, but assertions are really signed and really verified.
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { handler as issueChallenge } from '../webauthn-auth-challenge/index.ts';
import { handler as verifyApproval } from '../verify-signature-approval/index.ts';

const rpId = 'isolated.invalid';
const origin = `https://${rpId}`;
Deno.env.set('SUPABASE_URL', origin);
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'isolated-service-fixture');
Deno.env.set('SUPABASE_ANON_KEY', 'isolated-anon-fixture');
Deno.env.set('WEBAUTHN_RP_ID', rpId);
Deno.env.set('WEBAUTHN_ORIGINS', origin);

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [permitA, permitB, permitC] = [uuid(1), uuid(2), uuid(3)];

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha256 = async (data: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', data));

/** Raw r||s signature -> the DER form authenticators produce. */
function toDer(raw: Uint8Array) {
  const int = (v: Uint8Array) => {
    let i = 0;
    while (i < v.length - 1 && v[i] === 0) i++;
    let body = v.slice(i);
    if (body[0] & 0x80) body = concat(new Uint8Array([0]), body);
    return concat(new Uint8Array([0x02, body.length]), body);
  };
  const seq = concat(int(raw.slice(0, 32)), int(raw.slice(32)));
  return concat(new Uint8Array([0x30, seq.length]), seq);
}

async function makeDevice() {
  const keys = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const point = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey));
  const cose = concat(
    new Uint8Array([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20]), point.slice(1, 33),
    new Uint8Array([0x22, 0x58, 0x20]), point.slice(33, 65),
  );
  const id = b64url(crypto.getRandomValues(new Uint8Array(16)));
  return {
    id,
    publicKey: b64url(cose),
    async sign(challenge: string, counter: number) {
      const clientData = new TextEncoder().encode(JSON.stringify({ type: 'webauthn.get', challenge, origin }));
      const counterBytes = new Uint8Array(4);
      new DataView(counterBytes.buffer).setUint32(0, counter);
      const authData = concat(await sha256(new TextEncoder().encode(rpId)), new Uint8Array([0x05]), counterBytes);
      const raw = new Uint8Array(await crypto.subtle.sign(
        { name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, concat(authData, await sha256(clientData)),
      ));
      return {
        id, rawId: id, type: 'public-key', clientExtensionResults: {},
        response: { clientDataJSON: b64url(clientData), authenticatorData: b64url(authData), signature: b64url(toDer(raw)) },
      };
    },
  };
}

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
const json = (value: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json', ...headers } });

/** Runs `run` against an in-memory database with one user and one device. */
async function withDevice(
  storedCounter: number,
  run: (ctx: {
    device: Awaited<ReturnType<typeof makeDevice>>;
    challenges: Row[];
    credential: Row;
    issue: (body: unknown) => Promise<{ status: number; body: Row }>;
    approve: (permitId: string, challengeId: string, assertion: unknown, over?: Row) => Promise<{ status: number; error: string }>;
  }) => Promise<void>,
) {
  const userId = crypto.randomUUID(); // rate limits are per user
  const device = await makeDevice();
  const credential: Row = {
    id: crypto.randomUUID(), user_id: userId, credential_id: device.id,
    public_key: device.publicKey, counter: storedCounter, transports: ['internal'],
  };
  const challenges: Row[] = [];

  const matches = (row: Row, url: URL) => [...url.searchParams].every(([key, filter]) => {
    if (['select', 'limit', 'columns'].includes(key)) return true;
    if (filter.startsWith('eq.')) return String(row[key]) === filter.slice(3);
    if (filter.startsWith('cs.')) {
      return Object.entries(JSON.parse(filter.slice(3))).every(([k, v]) => row[key]?.[k] === v);
    }
    throw new Error(`Unexpected filter ${key}=${filter}`);
  });

  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method ?? 'GET';
    if (url.pathname === '/auth/v1/user') return json({ id: userId, email: 'approver@example.invalid' });
    if (url.pathname === '/rest/v1/webauthn_credentials') {
      if (method === 'PATCH') Object.assign(credential, JSON.parse(String(init?.body)));
      return json(matches(credential, url) ? [credential] : []);
    }
    if (url.pathname === '/rest/v1/webauthn_challenges') {
      if (method === 'POST') {
        const body = JSON.parse(String(init?.body));
        const added = (Array.isArray(body) ? body : [body]).map((r: Row) => ({ id: crypto.randomUUID(), consumed: false, ...r }));
        challenges.push(...added);
        return json(Array.isArray(body) ? added : added[0], 201);
      }
      const rows = challenges.filter((r) => matches(r, url));
      if (method === 'PATCH') rows.forEach((r) => Object.assign(r, JSON.parse(String(init?.body))));
      return json(rows, 200, { 'content-range': `*/${rows.length}` });
    }
    // Challenge cleanup; its result is ignored.
    if (url.pathname === '/rest/v1/rpc/cleanup_expired_webauthn_challenges') return json(null);
    // Nothing is awaiting this user, so a verified identity ends in a 403 here.
    if (url.pathname === '/rest/v1/permit_active_approvers') return json([]);
    throw new Error(`Unexpected route ${method} ${url.pathname}`);
  };

  const post = (body: unknown) => new Request(`${origin}/action`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer browser-fixture', 'x-forwarded-for': 'bulk-ip' },
    body: JSON.stringify(body),
  });
  try {
    await run({
      device, challenges, credential,
      issue: async (body) => {
        const res = await issueChallenge(post(body));
        return { status: res.status, body: await res.json() };
      },
      approve: async (permitId, challengeId, assertion, over = {}) => {
        const res = await verifyApproval(post({
          permitId, role: 'pm', comments: '', signature: null, approved: true,
          authMethod: 'webauthn', webauthn: { challengeId, assertion }, ...over,
        }));
        return { status: res.status, error: (await res.json()).error };
      },
    });
  } finally {
    globalThis.fetch = original;
  }
}

const batchOf = (...ids: string[]) => ({ purpose: 'approval', batch: ids.map((permitId) => ({ permitId, role: 'pm' })) });
const assertVerified = (r: { status: number; error: string }, what: string) => {
  assertEquals(r.status, 403, `${what}: ${r.error}`);
  assert(r.error.includes('not currently awaiting'), r.error);
};

for (const [name, stored, signed] of [
  ['without a counter (Face ID, Touch ID)', 0, 0],
  ['with a use counter', 6, 7],
  ['with a use counter, first ever use', 0, 1],
] as const) {
  Deno.test(`one fingerprint check covers every permit in the batch, device ${name}`, async () => {
    await withDevice(stored, async ({ device, credential, issue, approve }) => {
      const { status, body } = await issue(batchOf(permitA, permitB, permitC));
      assertEquals(status, 200);
      assertEquals(new Set(Object.values(body.challengeIds)).size, 3);
      const assertion = await device.sign(body.options.challenge, signed);
      for (const id of [permitA, permitB, permitC]) {
        assertVerified(await approve(id, body.challengeIds[id], assertion), `permit ${id}`);
      }
      assertEquals(credential.counter, signed);
    });
  });
}

Deno.test('a batch cannot be stretched to other permits, roles, rejections or repeats', async () => {
  await withDevice(6, async ({ device, issue, approve }) => {
    const { body } = await issue(batchOf(permitA, permitB));
    const assertion = await device.sign(body.options.challenge, 7);
    const id = body.challengeIds[permitA];

    assertEquals((await approve(permitC, id, assertion)).error, 'Challenge binding mismatch on permitId');
    assertEquals((await approve(permitA, id, assertion, { role: 'bdcr' })).error, 'Challenge binding mismatch on role');
    assertEquals((await approve(permitA, id, assertion, { approved: false })).error, 'Challenge binding mismatch on action');
    assertVerified(await approve(permitA, id, assertion), 'first use');
    assertEquals((await approve(permitA, id, assertion)).error, 'Challenge not found or already used');
  });
});

Deno.test('a repeated counter is still refused outside the batch that verified it', async () => {
  await withDevice(6, async ({ device, issue, approve }) => {
    const first = (await issue(batchOf(permitA, permitB))).body;
    assertVerified(await approve(permitA, first.challengeIds[permitA], await device.sign(first.options.challenge, 7)), 'first batch');

    const second = (await issue(batchOf(permitC))).body;
    const cloned = await approve(permitC, second.challengeIds[permitC], await device.sign(second.options.challenge, 7));
    assertEquals(cloned.status, 401);
    assert(cloned.error.includes('counter'), cloned.error);

    const single = (await issue({ purpose: 'approval', binding: { permitId: permitC, role: 'pm', action: 'approve' } })).body;
    const clonedSingle = await approve(permitC, single.challengeId, await device.sign(single.options.challenge, 7));
    assertEquals(clonedSingle.status, 401);
    assert(clonedSingle.error.includes('counter'), clonedSingle.error);
  });
});

Deno.test('a failed check in a batch does not let the next permit repeat the counter', async () => {
  await withDevice(7, async ({ device, issue, approve }) => {
    const { body } = await issue(batchOf(permitA, permitB));
    const stale = await device.sign(body.options.challenge, 7);
    assertEquals((await approve(permitA, body.challengeIds[permitA], stale)).status, 401);
    assertEquals((await approve(permitB, body.challengeIds[permitB], stale)).status, 401);
  });
});

Deno.test('batch requests are validated and single approvals are unchanged', async () => {
  await withDevice(0, async ({ device, challenges, issue, approve }) => {
    assertEquals((await issue(batchOf())).status, 400);
    assertEquals((await issue(batchOf(permitA, permitA))).status, 400);
    assertEquals((await issue({ ...batchOf(permitA), purpose: 'workflow_modify' })).status, 400);
    assertEquals((await issue({ purpose: 'approval' })).status, 400);
    const tooMany = await issue(batchOf(...Array.from({ length: 51 }, (_, i) => uuid(i))));
    assertEquals(tooMany.status, 400);
    assert(tooMany.body.error.includes('up to 50 permits'));
    assertEquals(challenges.length, 0);

    const { status, body } = await issue({ purpose: 'approval', binding: { permitId: permitA, role: 'pm', action: 'approve' } });
    assertEquals(status, 200);
    assertVerified(await approve(permitA, body.challengeId, await device.sign(body.options.challenge, 0)), 'single approval');
  });
});

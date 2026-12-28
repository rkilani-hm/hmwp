// Runs the real supabase-js against a fake login server. Two clients with
// separate storage stand for the same account open in two browsers.
import { beforeEach, expect, mock, test } from 'bun:test';
import { createClient } from '@supabase/supabase-js';

const sessions = new Map<string, string>(); // session id -> refresh token
let offline = false;
let userRequests = 0;
let expiresIn = 3600;

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const reply = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const user = { id: '00000000-0000-0000-0000-000000000001', email: 'shared@example.invalid', aud: 'authenticated' };

function login() {
  const id = crypto.randomUUID();
  sessions.set(id, `refresh-${id}`);
  const expires_at = Math.floor(Date.now() / 1000) + expiresIn;
  const access_token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, session_id: id, exp: expires_at })}.c2ln`;
  return { access_token, refresh_token: `refresh-${id}`, token_type: 'bearer', expires_in: expiresIn, expires_at, user };
}

const server = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  if (offline) throw new TypeError('Failed to fetch');
  const req = new Request(input as RequestInfo, init);
  const url = new URL(req.url);
  const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
  const id = token.split('.')[1] ? JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).session_id : '';
  switch (url.pathname) {
    case '/auth/v1/token':
      return url.searchParams.get('grant_type') === 'password'
        ? reply(login())
        : reply({ error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }, 400);
    case '/auth/v1/user':
      userRequests++;
      return sessions.has(id) ? reply(user) : reply({ error_code: 'session_not_found', msg: 'Session does not exist' }, 403);
    case '/auth/v1/logout':
      if (!sessions.has(id)) return reply({ error_code: 'session_not_found', msg: 'Session does not exist' }, 403);
      if (url.searchParams.get('scope') === 'local') sessions.delete(id);
      else sessions.clear();
      return reply(null, 204);
  }
  throw new Error(`Unexpected request ${url}`);
};

const browser = () => {
  const store = new Map<string, string>();
  return createClient('https://isolated.invalid', 'anon', {
    global: { fetch: server },
    auth: {
      storageKey: `browser-${crypto.randomUUID()}`, autoRefreshToken: false, persistSession: true,
      storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) },
    },
  });
};

const toasts: [string, { id?: string }][] = [];
const current = { supabase: browser() };
mock.module('@/integrations/supabase/client', () => ({ supabase: { get auth() { return current.supabase.auth; } } }));
mock.module('sonner', () => ({ toast: { error: (message: string, options: { id?: string }) => toasts.push([message, options]) } }));
const { SESSION_ENDED_MESSAGE, sessionHasEnded, throwIfSessionEnded } = await import('../src/lib/session');

const signIn = (client = current.supabase) => client.auth.signInWithPassword({ email: user.email, password: 'fixture' });

beforeEach(() => {
  sessions.clear();
  toasts.length = 0;
  offline = false;
  userRequests = 0;
  expiresIn = 3600;
  current.supabase = browser();
});

test('signing out in one browser leaves the other one signed in', async () => {
  const other = browser();
  await signIn();
  await signIn(other);
  await other.auth.signOut({ scope: 'local' });
  expect(await sessionHasEnded()).toBe(false);
  expect((await other.auth.getSession()).data.session).toBeNull();
});

test('the default sign-out ends the other browser too, which caused the reported error', async () => {
  const other = browser();
  await signIn();
  await signIn(other);
  await other.auth.signOut();
  expect((await current.supabase.auth.getSession()).data.session).not.toBeNull(); // still looks signed in
  expect(await sessionHasEnded()).toBe(true);
});

test('a refused call on an ended login signs this browser out with one clear message', async () => {
  await signIn();
  const events: string[] = [];
  current.supabase.auth.onAuthStateChange((event) => { events.push(event); });
  sessions.clear();
  await expect(throwIfSessionEnded(401)).rejects.toThrow(SESSION_ENDED_MESSAGE);
  await expect(throwIfSessionEnded(401)).rejects.toThrow(SESSION_ENDED_MESSAGE); // e.g. a second call in flight
  expect(events).toContain('SIGNED_OUT');
  expect((await current.supabase.auth.getSession()).data.session).toBeNull();
  expect(new Set(toasts.map(([, options]) => options.id)).size).toBe(1); // same id: shown once
});

test('a wrong password does not sign the user out', async () => {
  await signIn();
  await throwIfSessionEnded(401);
  expect((await current.supabase.auth.getSession()).data.session).not.toBeNull();
  expect(toasts).toHaveLength(0);
});

test('other failures do not check the login at all', async () => {
  await signIn();
  sessions.clear();
  for (const status of [400, 403, 429, 500, undefined]) await throwIfSessionEnded(status);
  expect(userRequests).toBe(0);
});

test('losing the network is not treated as an ended login', async () => {
  await signIn();
  offline = true;
  expect(await sessionHasEnded()).toBe(false);
  offline = false;
  expect((await current.supabase.auth.getSession()).data.session).not.toBeNull();
});

test('an expired token that cannot be renewed counts as ended', async () => {
  expiresIn = 1;
  await signIn();
  sessions.clear();
  expect(await sessionHasEnded()).toBe(true);
});

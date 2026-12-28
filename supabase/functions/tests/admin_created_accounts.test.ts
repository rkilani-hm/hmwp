// Accounts an admin creates must be approved at once; self sign-ups must not.
// Runs the two real edge functions against the real handle_new_user() trigger
// in an in-memory PostgreSQL. All network calls are local fixtures.
import { PGlite } from 'npm:@electric-sql/pglite@0.3.14';
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

const adminId = '00000000-0000-0000-0000-000000000001';
Deno.env.set('SUPABASE_URL', 'https://isolated.invalid');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'isolated-service-fixture');
Deno.env.set('SUPABASE_ANON_KEY', 'isolated-anon-fixture');

const db = new PGlite();
const migration = await Deno.readTextFile(new URL('../../../drizzle/migrations/0017_security_hardening_pass_3.sql', import.meta.url));
const triggerFunction = migration.match(/CREATE OR REPLACE FUNCTION public\.handle_new_user\(\)[\s\S]*?\$function\$;/)?.[0];
if (!triggerFunction) throw new Error('handle_new_user() not found in migration 0017');
await db.exec(`
  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE, raw_user_meta_data jsonb, raw_app_meta_data jsonb);
  CREATE TABLE roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text UNIQUE);
  CREATE TABLE user_roles (user_id uuid, role_id uuid REFERENCES roles(id), UNIQUE (user_id, role_id));
  CREATE TABLE profiles (id uuid PRIMARY KEY, email text, full_name text, phone text, company_name text, unit text, floor text,
    account_status text NOT NULL DEFAULT 'pending', account_approved_at timestamptz, account_reviewed_by uuid, invitation_sent_at timestamptz);
  CREATE TABLE tenant_units (tenant_id uuid, unit text, floor text, UNIQUE (tenant_id, unit, floor));
  INSERT INTO roles (name) VALUES ('admin'), ('tenant'), ('helpdesk'), ('pm');
  ${triggerFunction}
  CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
`);

// The functions start directly, exactly as deployed. Expose their handler
// without changing any other line.
async function load(name: string): Promise<(req: Request) => Promise<Response>> {
  const source = await Deno.readTextFile(new URL(`../${name}/index.ts`, import.meta.url));
  const start = 'serve(async (req) => {';
  const end = source.lastIndexOf('});');
  if (!source.includes(start) || end < 0) throw new Error(`${name}: handler entrypoint changed`);
  const module = `${source.slice(0, end)}};\nexport { handler };${source.slice(end + 3)}`
    .replace(start, 'const handler = async (req: Request): Promise<Response> => {');
  return (await import(`data:application/typescript,${encodeURIComponent(module)}`)).handler;
}
const inviteTenant = await load('invite-tenant');
const adminCreateUser = await load('admin-create-user');

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
const eq = (url: URL, key: string) => url.searchParams.get(key)?.replace(/^eq\./, '');
let failProfileUpdate = false;

/** Supabase Auth's order (internal/api/admin.go): insert the user, then write app_metadata. */
async function createAuthUser(body: { email: string; user_metadata?: unknown; app_metadata?: unknown }) {
  const { rows: [user] } = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data, raw_app_meta_data) VALUES ($1, $2, '{"provider":"email"}') RETURNING id`,
    [body.email, JSON.stringify(body.user_metadata ?? {})]);
  if (body.app_metadata) {
    await db.query('UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || $1::jsonb WHERE id = $2', [JSON.stringify(body.app_metadata), user.id]);
  }
  return { id: user.id, email: body.email, aud: 'authenticated', role: 'authenticated' };
}

async function backend(url: URL, method: string, body: any, single: boolean): Promise<Response> {
  const reply = (rows: unknown[]) => single ? (rows.length ? json(rows[0]) : json({ code: 'PGRST116', details: '0 rows', message: 'none' }, 406)) : json(rows);
  switch (`${method} ${url.pathname}`) {
    case 'GET /auth/v1/user': return json({ id: adminId, email: 'admin@example.invalid' });
    case 'POST /auth/v1/admin/users': return json(await createAuthUser(body));
    case 'POST /auth/v1/admin/generate_link': return json({ hashed_token: 'fixture', id: adminId, email: body.email });
    case 'POST /functions/v1/send-email-notification': return json({ success: true });
    case 'GET /rest/v1/profiles':
      return reply((await db.query('SELECT id FROM profiles WHERE email ILIKE $1', [url.searchParams.get('email')!.replace(/^ilike\./, '')])).rows);
    case 'PATCH /rest/v1/profiles': {
      if (failProfileUpdate) return json({ message: 'fixture failure' }, 500);
      const keys = Object.keys(body);
      await db.query(`UPDATE profiles SET ${keys.map((k, i) => `"${k}" = $${i + 2}`).join(', ')} WHERE id = $1`, [eq(url, 'id'), ...Object.values(body)]);
      return new Response(null, { status: 204 });
    }
    case 'GET /rest/v1/roles': {
      const filter = url.searchParams.get('name')!;
      const names = filter.startsWith('in.') ? filter.slice(4, -1).split(',').map((n) => n.replaceAll('"', '')) : [filter.replace(/^eq\./, '')];
      return reply((await db.query('SELECT id, name FROM roles WHERE name = ANY($1)', [names])).rows);
    }
    case 'GET /rest/v1/user_roles': return reply([{ role_id: adminId, roles: { name: 'admin' } }]); // the caller is an admin
    case 'POST /rest/v1/user_roles': {
      const upsert = url.searchParams.has('on_conflict');
      try {
        await db.query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ${upsert ? 'ON CONFLICT DO NOTHING' : ''}`, [body.user_id, body.role_id]);
      } catch (e) { return json({ code: '23505', message: (e as Error).message }, 409); }
      return new Response(null, { status: 201 });
    }
    case 'DELETE /rest/v1/user_roles':
      assert(eq(url, 'user_id') && eq(url, 'role_id'), 'role removal must be limited to one user and one role');
      await db.query('DELETE FROM user_roles WHERE user_id = $1 AND role_id = $2', [eq(url, 'user_id'), eq(url, 'role_id')]);
      return new Response(null, { status: 204 });
  }
  throw new Error(`Unexpected call ${method} ${url}`);
}

async function call(handler: (req: Request) => Promise<Response>, body: unknown) {
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const req = new Request(input as RequestInfo, init);
    const text = await req.text();
    return backend(new URL(req.url), req.method, text ? JSON.parse(text) : undefined, (req.headers.get('accept') ?? '').includes('pgrst.object'));
  };
  try {
    return await handler(new Request('https://isolated.invalid/action', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin-fixture' }, body: JSON.stringify(body),
    }));
  } finally { globalThis.fetch = original; }
}

async function account(email: string) {
  const { rows: [profile] } = await db.query<any>('SELECT * FROM profiles WHERE email = $1', [email]);
  const { rows } = await db.query<{ name: string }>('SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1 ORDER BY r.name', [profile.id]);
  return { ...profile, roles: rows.map((r) => r.name) };
}

const options = { sanitizeOps: false, sanitizeResources: false };

Deno.test('an invited tenant is approved at once and keeps the tenant role', options, async () => {
  const res = await call(inviteTenant, { email: 'invited@example.invalid', companyName: 'Fixture Co' });
  assertEquals(res.status, 200);
  const a = await account('invited@example.invalid');
  assertEquals([a.account_status, a.account_reviewed_by, a.company_name, a.roles], ['approved', adminId, 'Fixture Co', ['tenant']]);
  assert(a.account_approved_at && a.invitation_sent_at);
});

Deno.test('staff an admin adds are approved, with only the roles chosen', options, async () => {
  const res = await call(adminCreateUser, { email: 'staff@example.invalid', password: 'Fixture-1', fullName: 'Staff', roles: ['helpdesk', 'pm'] });
  assertEquals(res.status, 200);
  const a = await account('staff@example.invalid');
  assertEquals([a.account_status, a.account_reviewed_by, a.roles], ['approved', adminId, ['helpdesk', 'pm']]);
});

Deno.test('a self sign-up still waits for approval, even when it claims to be admin-created', options, async () => {
  await createAuthUser({ email: 'self@example.invalid', user_metadata: { admin_created: 'true', signup_source: 'admin_created' } });
  const a = await account('self@example.invalid');
  assertEquals([a.account_status, a.account_approved_at, a.roles], ['pending', null, ['tenant']]);
});

Deno.test('resending an invitation does not approve an account that is waiting for review', options, async () => {
  await createAuthUser({ email: 'waiting@example.invalid' });
  const res = await call(inviteTenant, { email: 'waiting@example.invalid', resend: true });
  assertEquals(res.status, 200);
  assertEquals((await account('waiting@example.invalid')).account_status, 'pending');
});

Deno.test('if the approval cannot be saved the account stays in the queue', options, async () => {
  failProfileUpdate = true;
  try { await call(inviteTenant, { email: 'failed@example.invalid' }); } finally { failProfileUpdate = false; }
  assertEquals((await account('failed@example.invalid')).account_status, 'pending');
});

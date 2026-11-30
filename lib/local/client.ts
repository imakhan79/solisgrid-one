import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getLocalDb, withPrincipal, type Principal } from "./db";
import { LocalQuery, localRpc } from "./postgrest";
import { LOCAL_SESSION_COOKIE } from "./mode";

/**
 * supabase-js shaped clients backed by the embedded database. `createLocalServerClient` acts as the
 * signed-in user (RLS applies), `createLocalAdminClient` as the service role (bypasses RLS).
 */

export type CookieJar = {
  get(name: string): string | undefined;
  set(name: string, value: string): void;
  delete(name: string): void;
};

type LocalUser = { id: string; email: string; user_metadata: Record<string, unknown>; app_metadata: Record<string, unknown>; aud: string; created_at: string };

async function authSecret(): Promise<string> {
  if (process.env.LOCAL_AUTH_SECRET) return process.env.LOCAL_AUTH_SECRET;
  const db = await getLocalDb();
  const { rows } = await db.query<{ value: string }>("select value from local_meta.settings where key = 'auth_secret'");
  return rows[0].value;
}

const sign = (uid: string, secret: string) => createHmac("sha256", secret).update(uid).digest("base64url");

async function sessionToken(uid: string) {
  return `${uid}.${sign(uid, await authSecret())}`;
}

/** Returns the user id from a signed session cookie, or null if absent or tampered with. */
async function verifySession(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  const [uid, mac] = token.split(".");
  if (!uid || !mac) return null;
  const expected = Buffer.from(sign(uid, await authSecret()));
  const given = Buffer.from(mac);
  return expected.length === given.length && timingSafeEqual(expected, given) ? uid : null;
}

async function loadUser(uid: string): Promise<LocalUser | null> {
  const db = await getLocalDb();
  const { rows } = await db.query<{ u: LocalUser }>(
    `select jsonb_build_object('id', id, 'email', email, 'user_metadata', coalesce(raw_user_meta_data, '{}'),
       'app_metadata', jsonb_build_object('provider', 'email'), 'aud', 'authenticated', 'created_at', created_at) as u
     from auth.users where id = $1`,
    [uid],
  );
  return rows[0]?.u ?? null;
}

const authError = (message: string, code = "invalid_credentials") => ({ name: "AuthApiError", message, code, status: 400 });

function makeAuth(jar: CookieJar | null) {
  const current = async () => {
    const uid = await verifySession(jar?.get(LOCAL_SESSION_COOKIE));
    return uid ? loadUser(uid) : null;
  };
  const startSession = async (user: LocalUser) => {
    jar?.set(LOCAL_SESSION_COOKIE, await sessionToken(user.id));
    return { access_token: "local", token_type: "bearer", user };
  };

  return {
    async getUser() {
      const user = await current();
      return user ? { data: { user }, error: null } : { data: { user: null }, error: authError("Auth session missing!", "session_not_found") };
    },
    async getClaims() {
      const user = await current();
      return { data: user ? { claims: { sub: user.id, email: user.email, role: "authenticated" } } : null, error: null };
    },
    async getSession() {
      const user = await current();
      return { data: { session: user ? { access_token: "local", user } : null }, error: null };
    },
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      const db = await getLocalDb();
      const { rows } = await db.query<{ id: string }>(
        "select id from auth.users where lower(email) = lower($1) and encrypted_password = extensions.crypt($2, encrypted_password)",
        [email.trim(), password],
      );
      const user = rows[0] ? await loadUser(rows[0].id) : null;
      if (!user) return { data: { user: null, session: null }, error: authError("Invalid login credentials") };
      return { data: { user, session: await startSession(user) }, error: null };
    },
    async signUp({ email, password, options }: { email: string; password: string; options?: { data?: Record<string, unknown> } }) {
      if (!email?.includes("@")) return { data: { user: null, session: null }, error: authError("Enter a valid email address", "validation_failed") };
      if (!password || password.length < 6) return { data: { user: null, session: null }, error: authError("Password should be at least 6 characters.", "weak_password") };
      const db = await getLocalDb();
      const exists = await db.query("select 1 from auth.users where lower(email) = lower($1)", [email.trim()]);
      if (exists.rows.length) return { data: { user: null, session: null }, error: authError("User already registered", "user_already_exists") };
      const id = randomUUID();
      // The on_auth_user_created_solisgrid trigger (schema.sql) seeds the sample workspace, as on Supabase.
      await db.query(
        `insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
         values ($1, 'authenticated', 'authenticated', $2, extensions.crypt($3, extensions.gen_salt('bf')), now(), $4::jsonb)`,
        [id, email.trim(), password, JSON.stringify(options?.data ?? {})],
      );
      const user = (await loadUser(id))!;
      return { data: { user, session: await startSession(user) }, error: null };
    },
    async signOut() {
      jar?.delete(LOCAL_SESSION_COOKIE);
      return { error: null };
    },
    async verifyOtp() {
      return { data: { user: null, session: null }, error: authError("Email links are not used in local mode", "otp_disabled") };
    },
    async exchangeCodeForSession() {
      return { data: { user: null, session: null }, error: authError("Email links are not used in local mode", "otp_disabled") };
    },
  };
}

const noopChannel = () => {
  const ch = { on: () => ch, subscribe: () => ch, unsubscribe: async () => "ok" };
  return ch;
};

function makeClient(principal: () => Promise<Principal>, auth: ReturnType<typeof makeAuth>): SupabaseClient {
  const onWrite = () => {};
  const client = {
    auth,
    // The principal is resolved lazily (cookie -> user) when the query runs.
    from: (table: string) => new DeferredQuery(table, principal, onWrite),
    async rpc(fn: string, args?: Record<string, unknown>) {
      return localRpc(await principal(), fn, args ?? {}, onWrite);
    },
    channel: noopChannel,
    removeChannel: async () => "ok",
    removeAllChannels: async () => [],
    storage: {
      from: () => ({
        upload: async () => ({ data: null, error: { message: "File storage is not available in local mode" } }),
        download: async () => ({ data: null, error: { message: "File storage is not available in local mode" } }),
      }),
    },
  };
  return client as unknown as SupabaseClient;
}

/**
 * Records builder calls and replays them on a real LocalQuery once the principal is known, so
 * `client.from(...)` stays synchronous like supabase-js.
 */
class DeferredQuery {
  private calls: [string, unknown[]][] = [];
  constructor(private table: string, private principal: () => Promise<Principal>, private onWrite: () => void) {
    return new Proxy(this, {
      get(target, prop, receiver) {
        if (prop === "then") {
          return (ok: (v: unknown) => unknown, fail: (e: unknown) => unknown) => target.exec().then(ok, fail);
        }
        if (typeof prop === "symbol" || prop in target) return Reflect.get(target, prop, receiver);
        return (...args: unknown[]) => {
          target.calls.push([prop, args]);
          return receiver;
        };
      },
    });
  }
  private async exec() {
    let q = new LocalQuery(this.table, await this.principal(), this.onWrite) as unknown as Record<string, (...a: unknown[]) => unknown>;
    for (const [name, args] of this.calls) {
      if (typeof q[name] !== "function") throw new Error(`Local mode does not support .${name}() yet`);
      q = q[name](...args) as typeof q;
    }
    return q as unknown as Promise<unknown>;
  }
}

/** RLS-scoped client for the signed-in user (cookie session). */
export function createLocalServerClient(jar: CookieJar): SupabaseClient {
  const auth = makeAuth(jar);
  const principal = async (): Promise<Principal> => {
    const uid = await verifySession(jar.get(LOCAL_SESSION_COOKIE));
    return uid ? { kind: "user", id: uid } : { kind: "anon" };
  };
  return makeClient(principal, auth);
}

/** Service-role client: bypasses RLS (agent runtime, ingestion, worker). */
export function createLocalAdminClient(): SupabaseClient {
  return makeClient(async () => ({ kind: "service" }), makeAuth(null));
}

/** Used by tests/scripts: run raw SQL as a principal. */
export { withPrincipal };

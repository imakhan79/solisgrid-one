import "server-only";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

/**
 * Embedded Postgres for local mode. Applies supabase/schema.sql (tables, RLS, triggers, seed
 * function) on top of a small stub of the Supabase platform (auth schema and roles), then creates
 * the demo user, whose signup trigger seeds the sample workspace. Data lives in LOCAL_DB_DIR
 * (default ./.local-db; the temp dir on serverless hosts).
 */
export const DEMO_USER_ID = "00000000-0000-4000-8000-00000050115a";
export const DEMO_EMAIL = "demo@solisgrid.one";
export const DEMO_PASSWORD = "SolisGrid2026!";

const PLATFORM_STUB = `
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
  end $$;
  create schema if not exists extensions;
  create schema if not exists auth;
  create extension if not exists pgcrypto with schema extensions;
  grant usage on schema public, extensions to anon, authenticated, service_role;

  create table auth.users (
    instance_id uuid, id uuid primary key, aud text, role text, email text unique,
    encrypted_password text, email_confirmed_at timestamptz,
    raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}',
    created_at timestamptz default now(), updated_at timestamptz default now()
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;

  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

  create schema local_meta;
  create table local_meta.settings (key text primary key, value text not null);
  insert into local_meta.settings values ('auth_secret', encode(extensions.gen_random_bytes(32), 'hex'));
`;

function dataDir() {
  if (process.env.LOCAL_DB_DIR) return process.env.LOCAL_DB_DIR;
  // Serverless file systems are read-only except the temp dir.
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) return join(tmpdir(), "solisgrid-one-db");
  return join(process.cwd(), ".local-db");
}

async function bootstrap(): Promise<PGlite> {
  const dir = dataDir();
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const db = await PGlite.create(dir, { extensions: { pgcrypto } });

  const fresh = !(await db.query<{ ok: boolean }>("select to_regclass('local_meta.settings') is not null as ok")).rows[0].ok;
  if (fresh) await db.exec(PLATFORM_STUB);

  // schema.sql is idempotent: re-apply it whenever the file changes.
  const schema = readFileSync(join(process.cwd(), "supabase", "schema.sql"), "utf8");
  const hash = createHash("sha256").update(schema).digest("hex");
  const { rows } = await db.query<{ value: string }>("select value from local_meta.settings where key = 'schema_hash'");
  if (rows[0]?.value !== hash) {
    await db.exec(schema);
    await db.query(
      "insert into local_meta.settings values ('schema_hash', $1) on conflict (key) do update set value = excluded.value",
      [hash],
    );
  }

  if (fresh) {
    // The signup trigger seeds the demo workspace, exactly as it does for a real signup.
    await db.query(
      `insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
       values ($1, 'authenticated', 'authenticated', $2, extensions.crypt($3, extensions.gen_salt('bf')), now(), '{"full_name":"Alex Morgan"}')`,
      [DEMO_USER_ID, DEMO_EMAIL, DEMO_PASSWORD],
    );
  }
  return db;
}

const g = globalThis as unknown as { __solisDb?: Promise<PGlite> };

/** The process-wide embedded database (created and migrated on first use). */
export function getLocalDb(): Promise<PGlite> {
  g.__solisDb ??= bootstrap().catch((e) => {
    g.__solisDb = undefined; // allow a retry on the next request
    throw e;
  });
  return g.__solisDb;
}

export type Principal = { kind: "user"; id: string } | { kind: "anon" } | { kind: "service" };

/**
 * Runs `fn` in a transaction as the given principal, the way PostgREST does: `authenticated` with
 * the user id in request.jwt.claim.sub (so RLS and auth.uid() apply), `anon`, or the superuser for
 * the service role (bypasses RLS).
 */
export async function withPrincipal<T>(principal: Principal, fn: (tx: Parameters<Parameters<PGlite["transaction"]>[0]>[0]) => Promise<T>): Promise<T> {
  const db = await getLocalDb();
  return db.transaction(async (tx) => {
    if (principal.kind === "user") {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)", [
        principal.id,
        JSON.stringify({ sub: principal.id, role: "authenticated" }),
      ]);
      await tx.exec("set local role authenticated");
    } else if (principal.kind === "anon") {
      await tx.exec("set local role anon");
    }
    return fn(tx);
  });
}

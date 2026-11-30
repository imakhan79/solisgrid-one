/**
 * Local mode: with no Supabase keys the app runs on an embedded Postgres (PGlite) that applies
 * supabase/schema.sql (same tables, RLS, triggers and seed). Safe to import from client and server.
 */
export const LOCAL_MODE = !(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
);

export const LOCAL_SESSION_COOKIE = "solisgrid_local_session";

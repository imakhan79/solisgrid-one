# SolisGrid One

The Unified AI Operating System for Solar Distribution, Energy Assets & Customer Operations: wholesale CRM + per-watt CPQ,
warehouse ERP + RMA, C&I fleet telemetry, and an AI contact center (CTI softphone, IVR, power dialer, supervisor monitoring)
on one Supabase data layer. Next.js 16 (App Router), TypeScript, Tailwind CSS 4, Lucide, Supabase (`@supabase/ssr`).

## Run it with no keys

```bash
npm install
npm run dev        # http://localhost:3000 → "Launch Interactive Console"
```

Without Supabase keys the app runs in **local mode**: an embedded Postgres (PGlite) applies `supabase/schema.sql`
(the same tables, RLS, triggers and seed function) and a PostgREST work-alike serves the supabase-js calls. A demo user
(`demo@solisgrid.one` / `SolisGrid2026!`) is created on first start, and every sign-up gets its own seeded workspace.
Data lives in `./.local-db` (delete it to reset). Local mode has no Realtime server, so wallboards poll instead.

## Connect Supabase

1. Run `supabase/schema.sql` in the SQL editor (idempotent). It creates the tables and RLS, a signup trigger that
   seeds sample data, `reset_my_workspace()`, `reserve_stock()`, and adds the live tables to `supabase_realtime`.
2. `cp .env.example .env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. For the one-click demo, turn off email confirmation (or create `demo@solisgrid.one` yourself).

## Layout

| Path | What |
| --- | --- |
| `supabase/schema.sql` | Schema, RLS, onboarding seed, Realtime |
| `proxy.ts` | Session refresh + `/dashboard` gate (Next 16 renamed `middleware.ts` to `proxy.ts`) |
| `utils/supabase/*` | Server (RLS-scoped) and browser (Realtime) clients |
| `app/actions/solisgrid.ts` | All server actions, including the cross-app automation engine |
| `app/page.tsx`, `components/landing/*` | Public landing page (demo form writes `demo_requests`) |
| `app/dashboard/*`, `components/console/*` | Console shell, softphone dock and the nine apps |
| `lib/assist.ts` | Deterministic AI assist: call scripts, sentiment, KB matching, summaries, reply drafts, serial validation |
| `lib/local/*` | Local mode (PGlite + PostgREST work-alike + cookie auth) |

## Notes

- The "AI" (Voice AI triage, sentiment, KB matching, summaries, reply drafts) is rule-based and deterministic, so it works offline.
- Simulated pieces are explicit: inbound calls are generated from live workspace data, telemetry is pulsed by a server
  action (`pulseTelemetry`), and telephony audio is not connected to a carrier. DTMF tones are real (Web Audio).
- Brand constraint: Solar Terracotta `#E05A36` with white text is 3.7:1 contrast (below WCAG AA 4.5:1 for small text).

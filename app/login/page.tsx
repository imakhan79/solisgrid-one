import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BatteryCharging, Headphones, PlayCircle, Sun, TriangleAlert } from "lucide-react";
import { signIn, signInDemo, signUp } from "@/app/actions/solisgrid";
import { getUser } from "@/utils/supabase/server";
import { LOCAL_MODE } from "@/lib/local/mode";
import { Logo } from "@/components/Logo";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getUser()) redirect("/dashboard");
  const sp = await searchParams;
  const signup = sp.mode === "signup";
  const error = typeof sp.error === "string" ? sp.error : null;
  const message = typeof sp.message === "string" ? sp.message : null;

  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-6 py-6 sm:px-12">
        <Link href="/" className="w-fit"><Logo /></Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="text-3xl font-extrabold text-pine">{signup ? "Start your free trial" : "Welcome back"}</h1>
          <p className="mt-2 text-sm text-muted">
            {signup ? "Your workspace comes loaded with sample accounts, sites, SKUs and calls." : "Sign in to the SolisGrid One command center."}
          </p>

          <form action={signInDemo} className="mt-8">
            <button type="submit" className="btn btn-pine h-11 w-full">
              <PlayCircle className="size-4" />Launch the interactive demo console
            </button>
          </form>
          <p className="mt-2 text-center text-xs text-muted">
            Shared sample workspace{LOCAL_MODE ? <> · <span className="font-mono">demo@solisgrid.one</span> / <span className="font-mono">SolisGrid2026!</span></> : null}
          </p>

          <div className="my-7 flex items-center gap-3 text-xs text-muted"><div className="h-px flex-1 bg-line" />or with email<div className="h-px flex-1 bg-line" /></div>

          <form className="grid gap-4" action={signup ? signUp : signIn}>
            {signup && (
              <div>
                <label className="label" htmlFor="full_name">Full name</label>
                <input id="full_name" name="full_name" required autoComplete="name" placeholder="Jordan Lee" className="field h-11" />
              </div>
            )}
            <div>
              <label className="label" htmlFor="email">Work email</label>
              <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@company.com" className="field h-11" />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input id="password" name="password" type="password" required minLength={6} autoComplete={signup ? "new-password" : "current-password"} className="field h-11" />
            </div>
            {error && <p role="alert" className="rounded-lg bg-alert/10 px-3 py-2 text-sm font-medium text-alert">{error}</p>}
            {message && <p role="status" className="rounded-lg bg-gridgreen/10 px-3 py-2 text-sm text-pine">{message}</p>}
            <button type="submit" className="btn btn-primary h-11">{signup ? "Create workspace" : "Sign in"}<ArrowRight className="size-4" /></button>
          </form>
          <p className="mt-6 text-center text-sm text-muted">
            {signup ? <>Already have an account? <Link href="/login" className="font-semibold text-pine hover:underline">Sign in</Link></>
              : <>New to SolisGrid One? <Link href="/login?mode=signup" className="font-semibold text-pine hover:underline">Start a free trial</Link></>}
          </p>
        </div>
      </div>

      <div aria-hidden className="sun-grid-bg relative hidden overflow-hidden bg-obsidian p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -top-32 -right-24 size-[460px] rounded-full bg-pine blur-[100px]" />
        <div className="absolute -bottom-40 left-10 size-[420px] rounded-full bg-terracotta/25 blur-[120px]" />
        <p className="relative max-w-md font-display text-4xl leading-tight font-extrabold">
          Every megawatt quoted. Every inverter monitored. <span className="text-terracotta">Every installer supported.</span>
        </p>
        <div className="relative grid max-w-md gap-3">
          <Tile icon={<Sun className="size-4 text-harvest" />} title="Fleet generation" value="9.62 MW" sub="8 sites · avg SoC 62%" />
          <Tile icon={<TriangleAlert className="size-4 text-alert" />} title="Inverter fault · F-217" value="Meridian Bldg C" sub="Ticket SG-10421 · tech ETA 4h" alert />
          <Tile icon={<Headphones className="size-4 text-gridgreen" />} title="Contact center" value="2 waiting · 00:14" sub="Service level 91% · AI deflection 64%" />
          <Tile icon={<BatteryCharging className="size-4 text-gridgreen" />} title="Warehouse" value="2,046 × 580 W" sub="TOPCon modules available in Phoenix" />
        </div>
      </div>
    </main>
  );
}

function Tile({ icon, title, value, sub, alert }: { icon: React.ReactNode; title: string; value: string; sub: string; alert?: boolean }) {
  return (
    <div className={`glass flex items-center gap-4 rounded-lg p-4 ${alert ? "border-alert/50" : ""}`}>
      <span className="flex size-9 items-center justify-center rounded-lg bg-white/10">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-white/60">{title}</p>
        <p className="kpi text-lg font-semibold">{value}</p>
      </div>
      <p className="max-w-[45%] text-right text-xs text-white/55">{sub}</p>
    </div>
  );
}

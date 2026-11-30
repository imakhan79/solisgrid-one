"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight, BatteryCharging, Boxes, Building2, Calculator, ChevronDown, CreditCard, Factory, FileCheck2, Gauge, Headphones,
  Menu, PhoneCall, PhoneOutgoing, ShieldCheck, Sun, Truck, X, Zap, Waypoints, Bot, Car,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { cx } from "@/lib/format";
import { useLanding } from "./LandingProviders";

type Item = { icon: typeof Sun; title: string; body: string; href: string };
type Menu = { label: string; blurb: string; items: Item[]; feature: { title: string; body: string; stat: string; statLabel: string } };

const MENUS: Menu[] = [
  {
    label: "Solar Distribution",
    blurb: "Wholesale CRM and ERP built around pallets, per-watt pricing and installer credit.",
    items: [
      { icon: Calculator, title: "Wholesale CRM & Tiered CPQ", body: "Per-watt pricing tiers, pallet rounding, instant credit checks.", href: "#platform" },
      { icon: Boxes, title: "Pallet & Warehouse Inventory", body: "Live available vs. reserved stock across every bay.", href: "#platform" },
      { icon: CreditCard, title: "Installer Credit Portal", body: "Self-serve orders against Net-30 credit lines.", href: "#platform" },
      { icon: ShieldCheck, title: "Automated RMA & Warranty", body: "Serial validation and replacement dispatch in one click.", href: "#platform" },
    ],
    feature: { title: "Quote-to-dispatch", body: "Turn an installer call into a reserved, invoiced pallet order in under five minutes.", stat: "3.2x", statLabel: "faster quote-to-dispatch" },
  },
  {
    label: "Energy Management",
    blurb: "Fleet telemetry and dispatch for commercial and industrial energy assets.",
    items: [
      { icon: Gauge, title: "C&I Fleet Telemetry", body: "Live kW output, battery SoC and fault alerts per site.", href: "#platform" },
      { icon: Zap, title: "Peak Shaving & VPP Dispatch", body: "Shift storage into demand-charge windows automatically.", href: "#platform" },
      { icon: FileCheck2, title: "Interconnection & Permitting Tracker", body: "Utility milestones, PTO dates and document vaults.", href: "#platform" },
      { icon: Sun, title: "PPA & ROI Modeling", body: "Model PPA rates, savings and payback per site.", href: "#roi" },
    ],
    feature: { title: "Fault to fix", body: "Inverter faults open a ticket, reserve the replacement and alert the site manager automatically.", stat: "38 min", statLabel: "avg. fault-to-dispatch" },
  },
  {
    label: "AI Contact Center",
    blurb: "Voice AI and a CTI softphone that already know every installer, site and SKU.",
    items: [
      { icon: Bot, title: "24/7 Inverter Fault Voice AI", body: "Diagnoses error codes by phone and resolves or escalates.", href: "#platform" },
      { icon: PhoneCall, title: "Embedded CTI Softphone", body: "Click-to-call with an instant Customer 360 screen-pop.", href: "#platform" },
      { icon: Waypoints, title: "Skills-Based IVR Queues", body: "Orders, tech support, permitting and RMA routing.", href: "#platform" },
      { icon: PhoneOutgoing, title: "Commercial Power Dialer", body: "High-velocity outbound with one-click voicemail drops.", href: "#platform" },
    ],
    feature: { title: "Voice AI deflection", body: "Helios Voice AI resolves routine inverter calls before they reach a human.", stat: "64%", statLabel: "tech calls resolved by AI" },
  },
  {
    label: "Industries",
    blurb: "Purpose-built for every part of the solar and storage value chain.",
    items: [
      { icon: Truck, title: "Wholesale Solar Distributors", body: "Pallet economics, credit and RMA at scale.", href: "#industries" },
      { icon: Factory, title: "C&I Energy Management Firms", body: "Fleet uptime, demand charges and O&M.", href: "#industries" },
      { icon: Building2, title: "Residential EPC Networks", body: "Installer support and permitting throughput.", href: "#industries" },
      { icon: BatteryCharging, title: "Storage & Microgrid Operators", body: "SoC, dispatch and interconnection.", href: "#industries" },
      { icon: Car, title: "EV Fleet Charging Providers", body: "Charger uptime and load management.", href: "#industries" },
    ],
    feature: { title: "One data layer", body: "CRM, ERP, telemetry and contact center share the same records, with no sync jobs.", stat: "12", statLabel: "apps, one platform" },
  },
];

export function EnterpriseMegaNav({ signedIn }: { signedIn: boolean }) {
  const { openDemo } = useLanding();
  const [open, setOpen] = useState<string | null>(null);
  const [mobile, setMobile] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(null); setMobile(false); } };
    const onClick = (e: MouseEvent) => { if (navRef.current && !navRef.current.contains(e.target as Node)) setOpen(null); };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onClick); };
  }, []);

  const hoverOpen = (label: string) => { if (closeTimer.current) clearTimeout(closeTimer.current); setOpen(label); };
  const hoverClose = () => { closeTimer.current = setTimeout(() => setOpen(null), 140); };
  const active = MENUS.find((m) => m.label === open);

  return (
    <header ref={navRef} className={cx("sticky top-0 z-40 transition-shadow", scrolled ? "glass-light shadow-[0_6px_30px_-18px_rgb(15_20_19/0.35)]" : "bg-alabaster/80 backdrop-blur-md")}>
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" aria-label="SolisGrid One home"><Logo /></Link>

        <ul className="hidden flex-1 items-center gap-1 lg:flex" onMouseLeave={hoverClose}>
          {MENUS.map((m) => (
            <li key={m.label} onMouseEnter={() => hoverOpen(m.label)}>
              <button
                type="button"
                aria-expanded={open === m.label}
                aria-controls="mega-panel"
                onClick={() => setOpen(open === m.label ? null : m.label)}
                className={cx("flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-semibold transition-colors", open === m.label ? "bg-pine/[0.07] text-pine" : "text-ink/80 hover:text-pine")}
              >
                {m.label}
                <ChevronDown className={cx("size-3.5 transition-transform", open === m.label && "rotate-180")} />
              </button>
            </li>
          ))}
          <li onMouseEnter={() => setOpen(null)}>
            <a href="#pricing" className="rounded-lg px-3 py-2 text-sm font-semibold text-ink/80 hover:text-pine">Pricing</a>
          </li>
        </ul>

        <div className="ml-auto hidden items-center gap-2 lg:flex">
          {signedIn ? (
            <Link href="/dashboard" className="btn btn-primary">Launch Command Center <ArrowRight className="size-4" /></Link>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost">Sign In</Link>
              <Link href="/login?mode=signup" className="btn btn-primary">Start Free Trial</Link>
            </>
          )}
        </div>
        <button type="button" className="btn btn-ghost ml-auto lg:hidden" aria-label="Open menu" aria-expanded={mobile} onClick={() => setMobile(true)}>
          <Menu className="size-5" />
        </button>
      </nav>

      {active && (
        <div id="mega-panel" onMouseEnter={() => hoverOpen(active.label)} onMouseLeave={hoverClose} className="absolute inset-x-0 top-full hidden border-t border-line bg-white shadow-[0_30px_60px_-30px_rgb(15_20_19/0.35)] lg:block">
          <div className="mx-auto grid max-w-7xl grid-cols-[1fr_300px] gap-8 px-6 py-7 animate-rise">
            <div>
              <p className="eyebrow text-terracotta">{active.label}</p>
              <p className="mt-1 text-sm text-muted">{active.blurb}</p>
              <ul className="mt-5 grid grid-cols-2 gap-1">
                {active.items.map((it) => (
                  <li key={it.title}>
                    <a href={it.href} onClick={() => setOpen(null)} className="group flex gap-3 rounded-lg p-3 transition-colors hover:bg-alabaster">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-pine/[0.07] text-pine group-hover:bg-pine group-hover:text-white"><it.icon className="size-4.5" /></span>
                      <span>
                        <span className="block text-sm font-semibold text-ink">{it.title}</span>
                        <span className="mt-0.5 block text-[13px] leading-snug text-muted">{it.body}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <div className="sun-grid-bg relative overflow-hidden rounded-lg bg-pine p-5 text-white">
              <div className="absolute -top-16 -right-12 size-44 rounded-full bg-terracotta/40 blur-3xl" />
              <p className="eyebrow relative text-harvest">{active.feature.title}</p>
              <p className="relative mt-2 text-sm text-white/80">{active.feature.body}</p>
              <p className="kpi relative mt-5 text-4xl font-semibold">{active.feature.stat}</p>
              <p className="relative text-xs text-white/60">{active.feature.statLabel}</p>
              <button type="button" onClick={() => { setOpen(null); openDemo(active.label); }} className="relative mt-5 inline-flex items-center gap-1 text-sm font-semibold text-white hover:underline">
                Book a walkthrough <ArrowRight className="size-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {mobile && (
        <div className="fixed inset-0 z-50 bg-obsidian/50 lg:hidden" onClick={() => setMobile(false)}>
          <div role="dialog" aria-modal="true" aria-label="Menu" className="ml-auto flex h-full w-[min(380px,100vw)] flex-col overflow-y-auto bg-white p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <Logo />
              <button type="button" className="btn btn-ghost" aria-label="Close menu" onClick={() => setMobile(false)}><X className="size-5" /></button>
            </div>
            <div className="mt-6 grid gap-2">
              {MENUS.map((m) => (
                <details key={m.label} className="group rounded-lg border border-line">
                  <summary className="flex list-none items-center justify-between px-4 py-3 font-semibold">{m.label}<ChevronDown className="size-4 transition-transform group-open:rotate-180" /></summary>
                  <ul className="grid gap-1 px-2 pb-3">
                    {m.items.map((it) => (
                      <li key={it.title}><a href={it.href} onClick={() => setMobile(false)} className="flex items-center gap-2.5 rounded-md px-2 py-2 text-sm hover:bg-alabaster"><it.icon className="size-4 text-pine" />{it.title}</a></li>
                    ))}
                  </ul>
                </details>
              ))}
              <a href="#pricing" onClick={() => setMobile(false)} className="rounded-lg border border-line px-4 py-3 font-semibold">Pricing</a>
            </div>
            <div className="mt-auto grid gap-2 pt-6">
              {signedIn ? (
                <Link href="/dashboard" className="btn btn-primary h-11">Launch Command Center <ArrowRight className="size-4" /></Link>
              ) : (
                <>
                  <Link href="/login?mode=signup" className="btn btn-primary h-11">Start Free Trial</Link>
                  <Link href="/login" className="btn btn-outline h-11">Sign In</Link>
                </>
              )}
              <button type="button" className="btn btn-ghost" onClick={() => { setMobile(false); openDemo("mobile"); }}><Headphones className="size-4" />Request Enterprise Demo</button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

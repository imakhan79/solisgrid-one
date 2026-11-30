"use client";
import Link from "next/link";
import { Check } from "lucide-react";
import { cx } from "@/lib/format";
import { useLanding } from "./LandingProviders";

const TIERS = [
  {
    name: "Grid Starter", price: 95, unit: "per seat / month", blurb: "Wholesale CRM, CPQ and warehouse ERP for growing distributors.",
    features: ["Wholesale CRM & per-watt CPQ", "Pallet & warehouse inventory", "Milestone & Net-30 invoicing", "Omnichannel desk (email + portal)"],
    cta: "Start Free Trial", href: "/login?mode=signup", highlight: false,
  },
  {
    name: "Distribution Pro", price: 165, unit: "per seat / month", blurb: "The full platform with fleet telemetry and the AI contact center.",
    features: ["Everything in Grid Starter", "C&I fleet telemetry & fault alerts", "CTI softphone, IVR & power dialer", "Helios Voice AI (2,000 min included)", "Cross-app flow builder"],
    cta: "Start Free Trial", href: "/login?mode=signup", highlight: true,
  },
  {
    name: "Enterprise Grid", price: null, unit: "annual agreement", blurb: "Multi-region distributors, utilities and large O&M fleets.",
    features: ["Everything in Distribution Pro", "Unlimited Voice AI minutes", "Supervisor listen / whisper / barge", "SSO, audit log & data residency", "Dedicated solutions architect"],
    cta: "Request Enterprise Demo", href: null, highlight: false,
  },
];

export function PricingTiers() {
  const { money, openDemo } = useLanding();
  return (
    <section id="pricing" className="scroll-mt-20 py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow text-terracotta">Pricing</p>
          <h2 className="mt-2 text-4xl font-bold text-pine sm:text-5xl">One platform. One price per seat.</h2>
          <p className="mt-4 text-muted">Every plan includes the shared data layer, Supabase-grade security and unlimited records.</p>
        </div>
        <div className="mt-14 grid gap-5 lg:grid-cols-3">
          {TIERS.map((t) => (
            <div key={t.name} className={cx("relative flex flex-col rounded-lg border p-7", t.highlight ? "border-pine bg-pine text-white shadow-[0_30px_60px_-30px_rgb(11_59_45/0.6)]" : "card")}>
              {t.highlight && <span className="chip absolute -top-3 left-7 bg-terracotta text-white">Most popular</span>}
              <h3 className="text-xl font-bold">{t.name}</h3>
              <p className={cx("mt-2 text-sm", t.highlight ? "text-white/70" : "text-muted")}>{t.blurb}</p>
              <p className="mt-6">
                <span className="kpi text-4xl font-semibold">{t.price == null ? "Custom" : money(t.price)}</span>
                <span className={cx("ml-2 text-sm", t.highlight ? "text-white/60" : "text-muted")}>{t.unit}</span>
              </p>
              <ul className="mt-6 grid flex-1 content-start gap-3 text-sm">
                {t.features.map((f) => (
                  <li key={f} className="flex items-start gap-2"><Check className={cx("mt-0.5 size-4 shrink-0", t.highlight ? "text-harvest" : "text-gridgreen")} />{f}</li>
                ))}
              </ul>
              {t.href ? (
                <Link href={t.href} className={cx("btn mt-8 h-11", t.highlight ? "btn-primary" : "btn-outline")}>{t.cta}</Link>
              ) : (
                <button type="button" onClick={() => openDemo("pricing")} className="btn btn-pine mt-8 h-11">{t.cta}</button>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { DemoRequestModal } from "./DemoRequestForm";

/** Landing-page preferences (power unit + currency) and the shared "Request Enterprise Demo" modal. */

export type Unit = "kW" | "MW";
export type Currency = "USD" | "EUR" | "GBP" | "AUD";
/** Indicative conversion rates for marketing figures only (base USD). */
const RATES: Record<Currency, number> = { USD: 1, EUR: 0.92, GBP: 0.79, AUD: 1.52 };

type Ctx = {
  unit: Unit; setUnit: (u: Unit) => void;
  currency: Currency; setCurrency: (c: Currency) => void;
  money: (usd: number, opts?: { compact?: boolean; digits?: number }) => string;
  power: (kw: number, digits?: number) => string;
  openDemo: (source?: string) => void;
};
const LandingCtx = createContext<Ctx | null>(null);

const KEY = "solisgrid.prefs";
const read = (): { unit: Unit; currency: Currency } => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { unit: v.unit === "kW" ? "kW" : "MW", currency: v.currency in RATES ? v.currency : "USD" };
  } catch { return { unit: "MW", currency: "USD" }; }
};
const subscribe = (cb: () => void) => { window.addEventListener("storage", cb); return () => window.removeEventListener("storage", cb); };

export function LandingProviders({ children }: { children: React.ReactNode }) {
  // Server render uses defaults; the stored choice applies after hydration.
  const stored = useSyncExternalStore(subscribe, () => localStorage.getItem(KEY) ?? "", () => "");
  const [override, setOverride] = useState<{ unit?: Unit; currency?: Currency }>({});
  const base = useMemo(() => (stored ? read() : { unit: "MW" as Unit, currency: "USD" as Currency }), [stored]);
  const unit = override.unit ?? base.unit, currency = override.currency ?? base.currency;
  const [demo, setDemo] = useState<{ open: boolean; source: string }>({ open: false, source: "" });

  useEffect(() => {
    if (override.unit || override.currency) localStorage.setItem(KEY, JSON.stringify({ unit, currency }));
  }, [override, unit, currency]);

  const money = useCallback((usd: number, opts?: { compact?: boolean; digits?: number }) =>
    new Intl.NumberFormat("en-US", {
      style: "currency", currency, notation: opts?.compact ? "compact" : "standard",
      maximumFractionDigits: opts?.digits ?? (opts?.compact ? 1 : 0), minimumFractionDigits: opts?.digits ?? 0,
    }).format(usd * RATES[currency]), [currency]);

  const power = useCallback((kw: number, digits?: number) =>
    unit === "MW"
      ? `${(kw / 1000).toLocaleString("en-US", { maximumFractionDigits: digits ?? 2, minimumFractionDigits: digits ?? 2 })} MW`
      : `${kw.toLocaleString("en-US", { maximumFractionDigits: digits ?? 0 })} kW`, [unit]);

  const value = useMemo<Ctx>(() => ({
    unit, currency, money, power,
    setUnit: (u) => setOverride((o) => ({ ...o, unit: u })),
    setCurrency: (c) => setOverride((o) => ({ ...o, currency: c })),
    openDemo: (source = "landing") => setDemo({ open: true, source }),
  }), [unit, currency, money, power]);

  return (
    <LandingCtx.Provider value={value}>
      {children}
      <DemoRequestModal open={demo.open} source={demo.source} onClose={() => setDemo({ open: false, source: "" })} />
    </LandingCtx.Provider>
  );
}

export function useLanding() {
  const c = useContext(LandingCtx);
  if (!c) throw new Error("useLanding must be used inside LandingProviders");
  return c;
}

export const CURRENCIES = Object.keys(RATES) as Currency[];

"use client";
import { useActionState, useEffect, useRef } from "react";
import { CheckCircle2, Loader2, X } from "lucide-react";
import { submitDemoRequest, type DemoFormState } from "@/app/actions/solisgrid";
import { cx } from "@/lib/format";

const TYPES = ["Solar Distributor", "C&I Energy Manager", "EPC / Installer", "Utility / Microgrid"];
const VOLUMES = ["Under 1 MW", "1 to 5 MW", "5 to 20 MW", "20 to 50 MW", "50+ MW"];

/** Demo request form, saved to the demo_requests table (public insert-only under RLS). */
export function DemoRequestForm({ tone = "light", compact = false }: { tone?: "light" | "dark"; compact?: boolean }) {
  const [state, action, pending] = useActionState<DemoFormState, FormData>(submitDemoRequest, null);
  const dark = tone === "dark";
  const field = cx("field", dark && "border-white/15 bg-white/[0.06] text-white placeholder:text-white/40 focus:bg-white/10");
  const label = cx("label", dark && "text-white/85");

  if (state?.ok) {
    return (
      <div role="status" className={cx("flex flex-col items-center gap-3 rounded-lg p-8 text-center", dark ? "glass text-white" : "card")}>
        <CheckCircle2 className="size-10 text-gridgreen" />
        <p className="font-display text-xl font-bold">Thanks, {state.name}. Your demo is requested.</p>
        <p className={cx("max-w-sm text-sm", dark ? "text-white/70" : "text-muted")}>
          A solar solutions architect will reach out within one business day with a tailored walkthrough of SolisGrid One.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className={cx("grid gap-4", !compact && "sm:grid-cols-2")} noValidate={false}>
      <div>
        <label className={label} htmlFor="d-name">Full name</label>
        <input id="d-name" name="full_name" required minLength={2} autoComplete="name" placeholder="Jordan Lee" className={field} />
      </div>
      <div>
        <label className={label} htmlFor="d-email">Work email</label>
        <input id="d-email" name="work_email" type="email" required autoComplete="email" placeholder="jordan@yourcompany.com" className={field} />
      </div>
      <div className={cx(!compact && "sm:col-span-2")}>
        <label className={label} htmlFor="d-company">Company</label>
        <input id="d-company" name="company_name" required minLength={2} autoComplete="organization" placeholder="Your company" className={field} />
      </div>
      <div>
        <label className={label} htmlFor="d-type">Business type</label>
        <select id="d-type" name="business_type" required defaultValue="" className={field}>
          <option value="" disabled>Select…</option>
          {TYPES.map((t) => <option key={t} className="text-ink">{t}</option>)}
        </select>
      </div>
      <div>
        <label className={label} htmlFor="d-vol">Monthly volume</label>
        <select id="d-vol" name="monthly_volume_mw" required defaultValue="" className={field}>
          <option value="" disabled>Select…</option>
          {VOLUMES.map((t) => <option key={t} className="text-ink">{t}</option>)}
        </select>
      </div>
      {state?.error && <p role="alert" className={cx("rounded-lg px-3 py-2 text-sm font-medium sm:col-span-2", dark ? "bg-alert/20 text-white" : "bg-alert/10 text-alert")}>{state.error}</p>}
      <button type="submit" disabled={pending} className={cx("btn btn-primary h-11", !compact && "sm:col-span-2")}>
        {pending && <Loader2 className="size-4 animate-spin" />}Request Enterprise Demo
      </button>
      <p className={cx("text-xs", !compact && "sm:col-span-2", dark ? "text-white/50" : "text-muted")}>
        We use your details only to schedule the demo. No spam, ever.
      </p>
    </form>
  );
}

export function DemoRequestModal({ open, onClose, source }: { open: boolean; onClose: () => void; source: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      aria-labelledby="demo-title"
      className="m-auto w-[min(560px,calc(100vw-2rem))] rounded-lg border border-line bg-white p-0 text-ink shadow-2xl backdrop:bg-obsidian/60 backdrop:backdrop-blur-sm"
    >
      {open && (
        <div className="p-6 sm:p-7">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <p className="eyebrow text-terracotta">Enterprise demo</p>
              <h2 id="demo-title" className="mt-1 text-2xl font-bold text-pine">See SolisGrid One on your data</h2>
              <p className="mt-1 text-sm text-muted">30 minutes with a solar solutions architect: CPQ, fleet telemetry and Voice AI on one data layer.</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="btn btn-ghost btn-sm -mr-2"><X className="size-4" /></button>
          </div>
          <DemoRequestForm key={source} />
        </div>
      )}
    </dialog>
  );
}

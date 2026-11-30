import Link from "next/link";
import { Logo } from "@/components/Logo";

const COLUMNS: { title: string; links: [string, string][] }[] = [
  { title: "Solar Distribution", links: [["Wholesale CRM & CPQ", "#platform"], ["Warehouse & SKU Allocation", "#platform"], ["RMA & Warranty Engine", "#platform"], ["Milestone & Net-30 Books", "#platform"]] },
  { title: "Energy Management", links: [["C&I Fleet Telemetry", "#platform"], ["Permitting & PTO Tracker", "#platform"], ["Field Service Dispatch", "#platform"], ["ROI & TCO Calculator", "#roi"]] },
  { title: "AI Contact Center", links: [["AI Voice Tech Support", "#platform"], ["CTI Softphone", "#platform"], ["Visual IVR & Routing", "#platform"], ["Power Dialer", "#platform"]] },
  { title: "Industries", links: [["Solar Distributors", "#industries"], ["C&I Energy Managers", "#industries"], ["Residential EPC Networks", "#industries"], ["Storage & Microgrids", "#industries"]] },
  { title: "Company", links: [["Pricing", "#pricing"], ["Request a demo", "#demo"], ["Sign in", "/login"], ["Start free trial", "/login?mode=signup"]] },
];

export function EnterpriseFooter() {
  return (
    <footer className="bg-obsidian text-white">
      <div className="mx-auto max-w-7xl px-4 pt-16 pb-10 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-[1.3fr_repeat(5,1fr)]">
          <div>
            <Logo tone="light" sub />
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-white/60">
              The Unified AI Operating System for Solar Distribution, Energy Assets &amp; Customer Operations.
            </p>
          </div>
          {COLUMNS.map((c) => (
            <nav key={c.title} aria-label={c.title}>
              <p className="text-sm font-semibold">{c.title}</p>
              <ul className="mt-4 grid gap-2.5 text-sm text-white/60">
                {c.links.map(([label, href]) => (
                  <li key={label}>
                    {href.startsWith("/") ? <Link href={href} className="hover:text-white">{label}</Link> : <a href={href} className="hover:text-white">{label}</a>}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-white/45">
          <span>© {new Date().getFullYear()} SolisGrid One. All rights reserved.</span>
          <span className="font-mono">Status: all systems operational</span>
        </div>
      </div>
    </footer>
  );
}

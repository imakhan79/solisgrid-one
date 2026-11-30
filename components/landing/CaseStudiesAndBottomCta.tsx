import { Quote } from "lucide-react";
import { DemoRequestForm } from "./DemoRequestForm";

const CASES = [
  {
    stat: "64%", label: "of inverter tech calls resolved by Voice AI",
    who: "Regional solar distributor · 38 MW/month · 1,900 installers",
    quote: "Error-code calls used to swamp our support line every sunny Monday. Now Helios answers them and our people handle the hard ones.",
    role: "VP Customer Operations",
  },
  {
    stat: "3.2x", label: "faster wholesale quote-to-dispatch",
    who: "Multi-state equipment wholesaler · 4 warehouses",
    quote: "The rep quotes per watt, the credit check runs, the pallets reserve and the dispatch invoice goes out before the call ends.",
    role: "Director of Sales Operations",
  },
  {
    stat: "38 min", label: "average inverter fault-to-dispatch",
    who: "C&I energy manager · 214 commercial sites",
    quote: "A fault opens the ticket, reserves the replacement and texts the site manager before our NOC even looks at it.",
    role: "Head of Asset Management",
  },
];

export function CaseStudiesAndBottomCta() {
  return (
    <section className="sun-grid-bg relative overflow-hidden bg-pine py-24 text-white">
      <div aria-hidden className="absolute -top-40 -right-40 size-[560px] rounded-full bg-terracotta/25 blur-[120px]" />
      <div aria-hidden className="absolute -bottom-40 -left-40 size-[480px] rounded-full bg-harvest/20 blur-[120px]" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
        <p className="eyebrow text-harvest">Customer outcomes</p>
        <h2 className="mt-2 max-w-3xl text-4xl font-bold sm:text-5xl">Measured in megawatts, minutes and margin.</h2>
        <div className="mt-12 grid gap-5 lg:grid-cols-3">
          {CASES.map((c) => (
            <figure key={c.label} className="glass flex flex-col rounded-lg p-7">
              <p className="kpi text-5xl font-semibold text-white">{c.stat}</p>
              <p className="mt-2 font-semibold text-harvest">{c.label}</p>
              <blockquote className="mt-6 flex-1 text-[15px] leading-relaxed text-white/85">
                <Quote className="mb-2 size-5 text-white/30" aria-hidden />
                {c.quote}
              </blockquote>
              <figcaption className="mt-6 border-t border-white/10 pt-4 text-sm">
                <span className="font-semibold">{c.role}</span>
                <span className="block text-white/60">{c.who}</span>
              </figcaption>
            </figure>
          ))}
        </div>

        <div id="demo" className="mt-20 grid scroll-mt-20 items-start gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <h2 className="text-4xl font-bold sm:text-5xl">See it on your own pallets, sites and queues.</h2>
            <p className="mt-4 max-w-lg text-white/75">
              Book a 30-minute walkthrough with a solar solutions architect. We will load a sample of your SKUs and sites and show the
              fault-to-dispatch and quote-to-invoice flows end to end.
            </p>
            <ul className="mt-8 grid gap-2 text-sm text-white/80">
              <li>• Live CPQ with your per-watt tiers and pallet sizes</li>
              <li>• Fleet wallboard on a sample of your sites</li>
              <li>• Voice AI handling your top five error codes</li>
            </ul>
          </div>
          <div className="glass rounded-lg p-6 sm:p-8">
            <DemoRequestForm tone="dark" />
          </div>
        </div>
      </div>
    </section>
  );
}

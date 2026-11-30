/**
 * Deterministic "AI" assist used by the console: call scripts built from real workspace data,
 * live sentiment scoring, KB error-code matching, call summaries, ticket reply drafts and
 * warranty serial validation. Pure functions: safe on server and client.
 */
import type { Disposition, KbArticle, QueueName, Sentiment, TranscriptLine } from "./types";

export type ScriptLine = TranscriptLine & { s: number }; // s: sentiment of the line, -1 (angry) to 1 (happy)

export type CallScript = {
  kind: "fault" | "pallet" | "rma" | "outbound";
  queue: QueueName;
  callerName: string;
  callerPhone: string;
  accountName: string;
  reason: string;
  lines: ScriptLine[];
  suggested: Disposition;
  /** What the call is about, so screen-pop actions know their target. */
  meta: { sku?: string | null; qty?: number; siteId?: string; serial?: string; code?: string };
};

// ------------------------------------------------------------------ sentiment
const NEG = /\b(losing|frustrat|again|still|down|offline|fault|angry|unacceptable|urgent|asap|nothing|refuses|won't|wont|not working|third time)\b/gi;
const POS = /\b(great|thanks|thank you|perfect|works|appreciate|good|fine|excellent|sounds good|helpful)\b/gi;

/** Scores one utterance from -1 to 1 with a keyword lexicon. */
export function scoreLine(text: string): number {
  const n = (text.match(NEG) ?? []).length, p = (text.match(POS) ?? []).length;
  if (!n && !p) return 0;
  return Math.max(-1, Math.min(1, (p - n) / Math.max(2, n + p)));
}

/** Rolling caller sentiment, weighting recent caller lines most. */
export function rollingSentiment(lines: ScriptLine[]): number {
  const caller = lines.filter((l) => l.speaker === "Caller");
  if (!caller.length) return 0;
  let w = 0, sum = 0;
  caller.forEach((l, i) => { const wt = i + 1; w += wt; sum += l.s * wt; });
  return sum / w;
}

export const sentimentLabel = (score: number): Sentiment => (score <= -0.25 ? "Frustrated" : score >= 0.25 ? "Positive" : "Neutral");

// ------------------------------------------------------------------ KB matching
const CODE = /\b([A-Z])-?(\d{3})\b/g;

/** Error codes (e.g. F-217) mentioned in the transcript, matched to KB articles in order of first mention. */
export function matchKb(lines: { text: string }[], kb: KbArticle[]): KbArticle[] {
  const seen = new Set<string>();
  const out: KbArticle[] = [];
  for (const l of lines) {
    for (const m of l.text.matchAll(CODE)) {
      const code = `${m[1]}-${m[2]}`;
      const art = kb.find((k) => k.error_code === code);
      if (art && !seen.has(code)) { seen.add(code); out.push(art); }
    }
  }
  return out;
}

// ------------------------------------------------------------------ summaries
export function summarizeCall(input: {
  accountName: string; callerName: string; queue: string; lines: TranscriptLine[]; actions: string[]; disposition: Disposition; kb: KbArticle[];
}): string {
  const codes = matchKb(input.lines, input.kb).map((k) => `${k.error_code} (${k.title.toLowerCase()})`);
  const sentiment = sentimentLabel(rollingSentiment(input.lines.map((l) => ({ ...l, s: scoreLine(l.text) }))));
  const parts = [
    `${input.callerName} from ${input.accountName} called ${input.queue}.`,
    codes.length ? `Diagnosed ${codes.join(", ")}.` : null,
    input.actions.length ? `Actions: ${input.actions.join("; ")}.` : "No system actions taken.",
    `Outcome: ${input.disposition}. Caller sentiment: ${sentiment.toLowerCase()}.`,
  ];
  return parts.filter(Boolean).join(" ");
}

export function draftTicketReply(t: { account_name: string | null; subject: string; status: string; equipment_sku: string | null }, kb: KbArticle[], contact?: string | null): string {
  const hello = `Hi ${contact?.split(" ")[0] ?? "there"},`;
  const art = matchKb([{ text: t.subject }], kb)[0] ?? (t.equipment_sku ? kb.find((k) => k.applies_to_sku === t.equipment_sku) : undefined);
  if (art) {
    const steps = art.resolution_steps.slice(0, 3).map((s, i) => `${i + 1}. ${s}`).join("\n");
    const next =
      art.recommended_action === "Issue Instant RMA" ? "If the check still fails, reply here and we will approve an instant RMA with a prepaid return label."
      : art.recommended_action === "Dispatch Field Tech" ? "We can have a certified O&M technician on site within 4 business hours; reply YES to confirm the dispatch."
      : art.recommended_action === "Reserve Warehouse Stock" ? "We have reserved a replacement part in the nearest warehouse so it can ship the same day if needed."
      : "Most sites recover after the reset; we will keep watching the telemetry and follow up within the hour.";
    return `${hello}\n\nThis matches ${art.error_code}: ${art.title}. Recommended steps:\n${steps}\n\n${next}\n\nSolisGrid Support`;
  }
  if (/credit|limit/i.test(t.subject)) return `${hello}\n\nThanks for the request. Finance reviews credit increases within one business day; please attach your latest financial statements and we will confirm the new limit.\n\nSolisGrid Wholesale`;
  if (/pallet|order|stock|ship|dispatch/i.test(t.subject)) return `${hello}\n\nThe stock is available in our warehouse and can be reserved immediately. Confirm the delivery date and we will lock the allocation and send the dispatch invoice.\n\nSolisGrid Wholesale`;
  if (/permit|metering|interconnection|pto|utility/i.test(t.subject)) return `${hello}\n\nThe interconnection documents are in your project vault. We are tracking the utility review and will update you as soon as the next milestone clears.\n\nSolisGrid Permitting`;
  return `${hello}\n\nThanks for reaching out about "${t.subject}". We are on it and will update you shortly.\n\nSolisGrid Support`;
}

// ------------------------------------------------------------------ warranty serials
const SERIAL = /^SG([PIBR])-(\d{4})-(\d{2})-(\d{6})$/;
const CATEGORY_LETTER: Record<string, string> = { "Solar Panels": "P", "Hybrid Inverters": "I", "LFP Battery Storage": "B", "Racking & BOS": "R" };
const WARRANTY_YEARS: Record<string, number> = { P: 25, I: 10, B: 10, R: 5 };

/**
 * Validates a SolisGrid serial (SG{P|I|B|R}-YYYY-MM-NNNNNN): format, category match, a plausible
 * build date, and warranty term (panels 25 y, inverters and batteries 10 y, BOS 5 y).
 */
export function validateSerial(serial: string, category: string, today = new Date()): { ok: true; built: string; expires: string } | { ok: false; error: string } {
  const m = serial.trim().toUpperCase().match(SERIAL);
  if (!m) return { ok: false, error: "Serial must look like SGI-2023-04-118742" };
  const [, letter, y, mo] = m;
  const want = CATEGORY_LETTER[category];
  if (want && letter !== want) return { ok: false, error: `Serial prefix SG${letter} does not match a ${category.toLowerCase()} unit (SG${want})` };
  const year = Number(y), month = Number(mo);
  if (month < 1 || month > 12) return { ok: false, error: "Serial has an invalid build month" };
  const built = new Date(Date.UTC(year, month - 1, 1));
  if (year < 2010 || built > today) return { ok: false, error: "Serial has an invalid build date" };
  const expires = new Date(Date.UTC(year + WARRANTY_YEARS[letter], month - 1, 1));
  const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  if (expires < today) return { ok: false, error: `Warranty expired ${fmt(expires)}` };
  return { ok: true, built: fmt(built), expires: fmt(expires) };
}

// ------------------------------------------------------------------ scripts
const line = (speaker: ScriptLine["speaker"], text: string, t: number): ScriptLine => ({ speaker, text, t, s: speaker === "Caller" ? scoreLine(text) : 0 });

export function faultScript(p: { caller: string; phone: string; account: string; site: string; siteId: string; sku: string | null; code: string; title: string; reset: boolean }): CallScript {
  const first = p.caller.split(" ")[0];
  return {
    kind: "fault", queue: "Inverter & Battery Tech Support", callerName: p.caller, callerPhone: p.phone, accountName: p.account,
    reason: `${p.code} at ${p.site}`, suggested: p.reset ? "Resolved" : "Field Tech Dispatched",
    meta: { siteId: p.siteId, sku: p.sku, code: p.code },
    lines: [
      line("System", "IVR: caller pressed 2 (Inverter & Battery Tech Support). Helios Voice AI collected the error code and routed to a human agent.", 0),
      line("Agent", `SolisGrid tech support, this is your agent. I can see ${p.site} on screen. How can I help, ${first}?`, 3),
      line("Caller", `Our inverter is down again and it refuses to reconnect. The display shows ${p.code}. We are losing the whole morning peak.`, 9),
      line("Agent", `I see it: ${p.code}, ${p.title.toLowerCase()}. Telemetry stopped pinging a few minutes ago. Let me pull the troubleshooting steps.`, 19),
      line("Caller", "This is the third time this quarter. It is not working and our operations team is frustrated.", 30),
      line("Agent", p.reset
        ? "I'm sending a remote reset sequence now and I'll watch the telemetry with you."
        : "This one can't be cleared remotely. I can reserve a replacement and get a certified technician to the site today.", 39),
      line("Caller", p.reset ? "Okay. If it comes back that would be great." : "Please do that. If someone can be here today, that works.", 50),
      line("Agent", "Done. You'll get a confirmation by text with the ticket number in a moment.", 58),
      line("Caller", "Thanks, I appreciate the quick help.", 64),
    ],
  };
}

export function palletScript(p: { caller: string; phone: string; account: string; sku: string; product: string; watts: string; pallets: number; perPallet: number }): CallScript {
  const units = p.pallets * p.perPallet;
  return {
    kind: "pallet", queue: "Wholesale Orders", callerName: p.caller, callerPhone: p.phone, accountName: p.account,
    reason: `Urgent order: ${p.pallets} pallets of ${p.sku}`, suggested: "Order Placed",
    meta: { sku: p.sku, qty: units },
    lines: [
      line("System", "IVR: caller pressed 1 (Wholesale Orders). Matched installer account by caller ID.", 0),
      line("Agent", `SolisGrid wholesale, I have your account open. What do you need today?`, 3),
      line("Caller", `We just won a big commercial job and need ${p.pallets} pallets of the ${p.watts} ${p.product.toLowerCase()} ASAP, ideally shipping Friday.`, 8),
      line("Agent", `${p.pallets} pallets is ${units} modules of ${p.sku}. Let me check warehouse availability and your credit line.`, 18),
      line("Caller", "Great. Can you hold them for us while we sign the contract?", 29),
      line("Agent", "Yes, I can reserve them right now so nobody else takes the allocation.", 36),
      line("Caller", "Perfect, that works. Thanks for moving fast.", 44),
    ],
  };
}

export function rmaScript(p: { caller: string; phone: string; account: string; sku: string; code: string; title: string; serial: string }): CallScript {
  return {
    kind: "rma", queue: "Warranty & RMA", callerName: p.caller, callerPhone: p.phone, accountName: p.account,
    reason: `Warranty claim ${p.sku} (${p.code})`, suggested: "RMA Issued",
    meta: { sku: p.sku, serial: p.serial, code: p.code },
    lines: [
      line("System", "IVR: caller pressed 4 (Warranty & RMA). Serial number captured by voice AI.", 0),
      line("Agent", "Warranty and RMA desk, I have your account here. What's going on with the unit?", 3),
      line("Caller", `A hybrid inverter at a customer site fails the relay check on every start. It shows ${p.code}. Serial is ${p.serial}.`, 8),
      line("Agent", `That's ${p.code}, ${p.title.toLowerCase()}. Let me validate the serial against warranty.`, 20),
      line("Caller", "We already did two power cycles, still nothing. The homeowner is not happy.", 29),
      line("Agent", "Understood. Once it validates I can issue an instant RMA and reserve a replacement from the nearest warehouse.", 37),
      line("Caller", "Sounds good, thank you.", 47),
    ],
  };
}

export function outboundScript(p: { caller: string; phone: string; account: string; purpose: string }): CallScript {
  const first = p.caller.split(" ")[0];
  return {
    kind: "outbound", queue: "Wholesale Orders", callerName: p.caller, callerPhone: p.phone, accountName: p.account,
    reason: p.purpose, suggested: "Callback Scheduled",
    meta: {},
    lines: [
      line("System", `Outbound call placed from the CTI softphone (${p.purpose}).`, 0),
      line("Agent", `Hi ${first}, it's SolisGrid calling about ${p.purpose.toLowerCase()}. Is now a good time?`, 4),
      line("Caller", "Sure, I have a few minutes. What's the latest?", 10),
      line("Agent", "I have your account and open items in front of me, so I can confirm next steps right now.", 16),
      line("Caller", "Good. Send me the details by email and let's lock it in this week.", 26),
      line("Agent", "Will do. I'll send a summary and put a follow-up on the calendar.", 33),
      line("Caller", "Thanks, appreciate it.", 39),
    ],
  };
}

"use server";

/**
 * SolisGrid One server actions. Every read/write runs as the signed-in user through the RLS-scoped
 * Supabase client (utils/supabase/server.ts), so the database decides what each user can touch.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { LOCAL_MODE } from "@/lib/local/mode";
import {
  faultScript, outboundScript, palletScript, rmaScript, draftTicketReply, validateSerial, type CallScript,
} from "@/lib/assist";
import {
  ACTIONS, DEAL_STAGES, DISPOSITIONS, INVOICE_STATUSES, MILESTONES, PRESENCES, PROJECT_TYPES, QUEUE_NAMES, TICKET_CHANNELS,
  TICKET_PRIORITIES, TICKET_STATUSES, TRIGGERS,
  type ActionKey, type ActionResult, type Agent, type Automation, type DealStage, type Disposition, type EnergySite,
  type InventoryItem, type KbArticle, type Milestone, type MonitorMode, type Presence, type ScreenPop, type SolarAccount,
  type Ticket, type TranscriptLine, type TriggerEvent,
} from "@/lib/types";
import { usd } from "@/lib/format";

type Sb = Awaited<ReturnType<typeof createClient>>;

const DEMO = { email: "demo@solisgrid.one", password: "SolisGrid2026!", name: "Alex Morgan" };

async function session() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Your session has expired. Sign in again.");
  return { supabase, user: data.user };
}

const fail = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : String(e) });
const refresh = () => revalidatePath("/dashboard", "layout");
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const oneOf = <T extends readonly string[]>(list: T, v: unknown): v is T[number] => typeof v === "string" && (list as readonly string[]).includes(v);

async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

// =====================================================================================
// Auth
// =====================================================================================
export async function signIn(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: str(formData, "email"), password: String(formData.get("password") ?? "") });
  if (error) redirect(`/login?error=${encodeURIComponent(error.message)}`);
  redirect("/dashboard");
}

export async function signUp(formData: FormData) {
  const supabase = await createClient();
  const fullName = str(formData, "full_name");
  const { data, error } = await supabase.auth.signUp({
    email: str(formData, "email"),
    password: String(formData.get("password") ?? ""),
    options: { data: { full_name: fullName } },
  });
  if (error) redirect(`/login?mode=signup&error=${encodeURIComponent(error.message)}`);
  if (!data.session) redirect(`/login?message=${encodeURIComponent("Check your email to confirm your account, then sign in.")}`);
  redirect("/dashboard");
}

/** Shared demo workspace. Local mode seeds it on first start; on Supabase it is created on first use. */
export async function signInDemo() {
  const supabase = await createClient();
  let { error } = await supabase.auth.signInWithPassword({ email: DEMO.email, password: DEMO.password });
  if (error && !LOCAL_MODE) {
    const up = await supabase.auth.signUp({ email: DEMO.email, password: DEMO.password, options: { data: { full_name: DEMO.name } } });
    error = up.error ?? (up.data.session ? null : { message: "Demo account needs email confirmation turned off in Supabase Auth." } as typeof error);
  }
  if (error) redirect(`/login?error=${encodeURIComponent(error.message)}`);
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

// =====================================================================================
// Public landing page: demo requests
// =====================================================================================
export type DemoFormState = { ok: boolean; error?: string; name?: string } | null;
const BUSINESS_TYPES = ["Solar Distributor", "C&I Energy Manager", "EPC / Installer", "Utility / Microgrid"] as const;

export async function submitDemoRequest(_prev: DemoFormState, formData: FormData): Promise<DemoFormState> {
  const row = {
    full_name: str(formData, "full_name"),
    work_email: str(formData, "work_email").toLowerCase(),
    company_name: str(formData, "company_name"),
    business_type: str(formData, "business_type"),
    monthly_volume_mw: str(formData, "monthly_volume_mw"),
  };
  if (row.full_name.length < 2) return { ok: false, error: "Enter your full name." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(row.work_email)) return { ok: false, error: "Enter a valid work email." };
  if (/@(gmail|yahoo|hotmail|outlook|icloud|aol)\./i.test(row.work_email)) return { ok: false, error: "Please use your work email address." };
  if (row.company_name.length < 2) return { ok: false, error: "Enter your company name." };
  if (!oneOf(BUSINESS_TYPES, row.business_type)) return { ok: false, error: "Choose your business type." };
  if (!row.monthly_volume_mw) return { ok: false, error: "Choose your monthly volume." };
  const supabase = await createClient();
  // Plain insert (no returning): anon may insert but has no read access to demo_requests.
  const { error } = await supabase.from("demo_requests").insert(row);
  if (error) return { ok: false, error: "We couldn't save your request. Please try again." };
  return { ok: true, name: row.full_name.split(" ")[0] };
}

// =====================================================================================
// Agent presence
// =====================================================================================
async function selfAgent(sb: Sb): Promise<Agent> {
  const agent = await must(sb.from("agent_roster").select("*").eq("is_self", true).maybeSingle());
  if (!agent) throw new Error("No agent profile found. Reset the workspace from the user menu.");
  return agent as Agent;
}

export async function setPresence(presence: Presence, caller?: string | null, queue?: string | null): Promise<ActionResult> {
  try {
    if (!oneOf(PRESENCES, presence)) throw new Error("Unknown presence");
    const { supabase } = await session();
    const me = await selfAgent(supabase);
    await must(supabase.from("agent_roster").update({
      presence, status_since: new Date().toISOString(),
      current_caller: presence === "On Call" ? caller ?? null : null,
      current_queue: presence === "On Call" ? queue ?? null : null,
    }).eq("id", me.id));
    refresh();
    return { ok: true };
  } catch (e) { return fail(e); }
}

// =====================================================================================
// Softphone: screen-pop, simulated calls, in-call actions, wrap-up
// =====================================================================================
async function loadScreenPop(sb: Sb, accountName: string): Promise<ScreenPop> {
  const account = (await must(sb.from("solar_accounts").select("*").eq("account_name", accountName).limit(1).maybeSingle())) as SolarAccount | null;
  const [deals, sites, tickets, kb] = await Promise.all([
    account ? must(sb.from("deals").select("*").eq("account_id", account.id).order("created_at", { ascending: false })) : [],
    account ? must(sb.from("energy_sites").select("*").eq("account_id", account.id).order("site_name")) : [],
    must(sb.from("tickets").select("*").eq("account_name", accountName).neq("status", "Resolved").order("created_at", { ascending: false }).limit(5)),
    must(sb.from("kb_articles").select("*").order("error_code")),
  ]);
  return { account, deals, sites, tickets, kb } as ScreenPop;
}

export async function getScreenPop(accountName: string): Promise<ActionResult<ScreenPop>> {
  try {
    const { supabase } = await session();
    return { ok: true, data: await loadScreenPop(supabase, accountName) };
  } catch (e) { return fail(e); }
}

const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

/** Builds an inbound call from live workspace data: a faulted site, an urgent pallet order, or a warranty claim. */
export async function simulateInboundCall(): Promise<ActionResult<{ script: CallScript; pop: ScreenPop }>> {
  try {
    const { supabase } = await session();
    const [accounts, sites, kb, panels] = await Promise.all([
      must(supabase.from("solar_accounts").select("*")) as Promise<SolarAccount[]>,
      must(supabase.from("energy_sites").select("*, account:solar_accounts(account_name, contact_name, contact_phone)").eq("grid_status", "Inverter Fault")) as Promise<EnergySite[]>,
      must(supabase.from("kb_articles").select("*")) as Promise<KbArticle[]>,
      must(supabase.from("solar_inventory").select("*").eq("category", "Solar Panels")) as Promise<InventoryItem[]>,
    ]);
    if (!accounts.length) throw new Error("Add an account first: there is nobody to call in.");
    const installers = accounts.filter((a) => a.account_type === "EPC Installer");
    const options: (() => CallScript | null)[] = [];

    const faulted = sites.filter((s) => s.fault_code && s.account);
    if (faulted.length) options.push(() => {
      const s = pick(faulted);
      const art = kb.find((k) => k.error_code === s.fault_code);
      return faultScript({
        caller: s.account!.contact_name ?? "Site manager", phone: s.account!.contact_phone ?? "+1 (555) 010-0000",
        account: s.account!.account_name, site: s.site_name, siteId: s.id, sku: s.inverter_sku, code: s.fault_code!, title: art?.title ?? "inverter fault",
        reset: art?.recommended_action === "Remote Reset",
      });
    });
    const panel = panels.filter((p) => p.stock_units - p.reserved_units >= p.units_per_pallet * 4);
    if (installers.length && panel.length) options.push(() => {
      const a = pick(installers), p = pick(panel);
      const pallets = Math.min(6, Math.floor((p.stock_units - p.reserved_units) / p.units_per_pallet));
      return palletScript({ caller: a.contact_name ?? "Buyer", phone: a.contact_phone ?? "", account: a.account_name, sku: p.sku, product: p.product_name, watts: p.wattage_or_capacity ?? "", pallets, perPallet: p.units_per_pallet });
    });
    const rmaArt = kb.find((k) => k.recommended_action === "Issue Instant RMA");
    if (installers.length && rmaArt) options.push(() => {
      const a = pick(installers);
      return rmaScript({ caller: a.contact_name ?? "Installer", phone: a.contact_phone ?? "", account: a.account_name, sku: rmaArt.applies_to_sku ?? "SG-INV-11.4H", code: rmaArt.error_code, title: rmaArt.title, serial: "SGI-2023-04-118742" });
    });
    if (!options.length) options.push(() => {
      const a = pick(accounts);
      return outboundScript({ caller: a.contact_name ?? "Customer", phone: a.contact_phone ?? "", account: a.account_name, purpose: "an account question" });
    });

    // Faults first when any site is down: that's the call a real desk gets.
    const script = (faulted.length && Math.random() < 0.5 ? options[0] : pick(options))()!;
    if (script.kind === "outbound") script.lines[0] = { ...script.lines[0], text: "Inbound call routed by IVR." };
    const pop = await loadScreenPop(supabase, script.accountName);
    await bumpQueue(supabase, script.queue, 1);
    return { ok: true, data: { script, pop } };
  } catch (e) { return fail(e); }
}

/** Click-to-call from an account, deal, site or ticket. */
export async function startOutboundCall(input: { accountName: string; contactName?: string | null; phone?: string | null; purpose: string }): Promise<ActionResult<{ script: CallScript; pop: ScreenPop }>> {
  try {
    const { supabase } = await session();
    const pop = await loadScreenPop(supabase, input.accountName);
    const script = outboundScript({
      caller: input.contactName ?? pop.account?.contact_name ?? "Contact",
      phone: input.phone ?? pop.account?.contact_phone ?? "",
      account: input.accountName,
      purpose: input.purpose,
    });
    return { ok: true, data: { script, pop } };
  } catch (e) { return fail(e); }
}

async function bumpQueue(sb: Sb, queue: string, delta: number) {
  const q = (await must(sb.from("call_queues").select("id, waiting_calls, longest_wait_seconds").eq("queue_name", queue).maybeSingle())) as
    { id: string; waiting_calls: number; longest_wait_seconds: number } | null;
  if (!q) return;
  const waiting = Math.max(0, q.waiting_calls + delta);
  await sb.from("call_queues").update({ waiting_calls: waiting, longest_wait_seconds: waiting ? Math.max(q.longest_wait_seconds, 8) : 0 }).eq("id", q.id);
}

/** Answering takes the call out of the queue. */
export async function answerCall(queue: string): Promise<ActionResult> {
  try {
    const { supabase } = await session();
    await bumpQueue(supabase, queue, -1);
    refresh();
    return { ok: true };
  } catch (e) { return fail(e); }
}

async function reserve(sb: Sb, sku: string, qty: number): Promise<InventoryItem> {
  const item = (await must(sb.rpc("reserve_stock", { p_sku: sku, p_qty: qty }))) as InventoryItem;
  if (qty > 0 && item.stock_units - item.reserved_units < item.reorder_point) {
    await runAutomations(sb, "inventory.low_stock", { sku: item.sku, product: item.product_name, available: item.stock_units - item.reserved_units });
  }
  return item;
}

export async function reserveStock(sku: string, qty: number, note?: string): Promise<ActionResult<InventoryItem>> {
  try {
    if (!Number.isInteger(qty) || qty === 0 || Math.abs(qty) > 100000) throw new Error("Enter a whole number of units");
    const { supabase } = await session();
    const item = await reserve(supabase, sku, qty);
    refresh();
    const verb = qty > 0 ? "Reserved" : "Released";
    return { ok: true, data: item, message: `${verb} ${Math.abs(qty)} × ${sku}${note ? ` for ${note}` : ""}. ${item.stock_units - item.reserved_units} available.` };
  } catch (e) { return fail(e); }
}

export async function issueInstantRma(input: { accountName: string; sku: string; reason: string; serial?: string }): Promise<ActionResult<{ ticket: string }>> {
  try {
    const { supabase } = await session();
    const item = (await must(supabase.from("solar_inventory").select("*").eq("sku", input.sku).maybeSingle())) as InventoryItem | null;
    if (!item) throw new Error(`SKU ${input.sku} is not in your catalog`);
    if (input.serial) {
      const v = validateSerial(input.serial, item.category);
      if (!v.ok) throw new Error(v.error);
    }
    await reserve(supabase, input.sku, 1);
    const t = (await must(supabase.from("tickets").insert({
      account_name: input.accountName, subject: `RMA: ${input.reason}${input.serial ? ` (serial ${input.serial.toUpperCase()})` : ""}`,
      equipment_sku: input.sku, channel: "Voice", priority: "High", status: "RMA Approved",
      ai_suggested_reply: `Your RMA is approved. A replacement ${item.product_name} (${input.sku}) is reserved at ${item.warehouse_location} and ships today with a prepaid return label.`,
    }).select("ticket_number").single())) as { ticket_number: string };
    refresh();
    return { ok: true, data: { ticket: t.ticket_number }, message: `RMA ${t.ticket_number} approved; replacement ${input.sku} reserved at ${item.warehouse_location}.` };
  } catch (e) { return fail(e); }
}

export async function dispatchFieldTech(input: { accountName: string; subject: string; sku?: string | null; siteId?: string | null }): Promise<ActionResult<{ ticket: string }>> {
  try {
    const { supabase } = await session();
    const t = (await must(supabase.from("tickets").insert({
      account_name: input.accountName, subject: `Field dispatch: ${input.subject}`, equipment_sku: input.sku ?? null,
      channel: "Voice", priority: "High", status: "Tech Dispatched",
      ai_suggested_reply: "A certified O&M technician is booked with a 4-hour ETA. You will receive their name and live arrival tracking by SMS.",
    }).select("ticket_number").single())) as { ticket_number: string };
    await supabase.from("notifications").insert({ kind: "info", title: `Technician dispatched to ${input.accountName}`, body: `${t.ticket_number}: ${input.subject}` });
    refresh();
    return { ok: true, data: { ticket: t.ticket_number }, message: `Technician dispatched (${t.ticket_number}), 4-hour ETA.` };
  } catch (e) { return fail(e); }
}

/** The "remote reset" KB action: clears the fault and brings the site back online. */
export async function remoteResetSite(siteId: string): Promise<ActionResult> {
  try {
    const { supabase } = await session();
    const site = (await must(supabase.from("energy_sites").select("*").eq("id", siteId).single())) as EnergySite;
    await must(supabase.from("energy_sites").update({
      grid_status: "Self-Consumption", fault_code: null, live_output_kw: Math.round(site.capacity_kw * 0.42), last_ping: new Date().toISOString(),
    }).eq("id", siteId));
    refresh();
    return { ok: true, message: `${site.site_name} is back online.` };
  } catch (e) { return fail(e); }
}

export async function saveCallWrapUp(input: {
  callerName: string; callerPhone: string; accountName: string; direction: "Inbound" | "Outbound" | "AI Voice Triage"; queue: string;
  durationSeconds: number; sentiment: "Positive" | "Neutral" | "Frustrated"; disposition: Disposition; transcript: TranscriptLine[]; summary: string;
}): Promise<ActionResult> {
  try {
    if (!oneOf(DISPOSITIONS, input.disposition)) throw new Error("Choose a disposition");
    if (!oneOf(QUEUE_NAMES, input.queue)) throw new Error("Unknown queue");
    const { supabase } = await session();
    await must(supabase.from("voice_calls").insert({
      caller_name: input.callerName, caller_phone: input.callerPhone, account_name: input.accountName, direction: input.direction,
      queue_name: input.queue, duration_seconds: Math.max(0, Math.round(input.durationSeconds)), sentiment: input.sentiment,
      disposition: input.disposition, transcript_json: input.transcript, ai_summary: input.summary.slice(0, 2000),
    }));
    const me = await selfAgent(supabase);
    const handled = me.calls_handled_today + 1;
    await must(supabase.from("agent_roster").update({
      calls_handled_today: handled,
      avg_handle_seconds: Math.round((me.avg_handle_seconds * me.calls_handled_today + input.durationSeconds) / handled),
      presence: "Available", status_since: new Date().toISOString(), current_caller: null, current_queue: null,
    }).eq("id", me.id));
    if (input.sentiment === "Frustrated") {
      await runAutomations(supabase, "call.frustrated_sentiment", { callerName: input.callerName, accountName: input.accountName });
    }
    refresh();
    return { ok: true, message: `Call logged as ${input.disposition}.` };
  } catch (e) { return fail(e); }
}

// =====================================================================================
// Pipeline & CPQ
// =====================================================================================
export async function moveDealStage(dealId: string, stage: DealStage): Promise<ActionResult> {
  try {
    if (!oneOf(DEAL_STAGES, stage)) throw new Error("Unknown stage");
    const { supabase } = await session();
    const prob: Record<DealStage, number> = {
      "Site Survey & Audit": 25, "Engineering & Quote": 45, "Permitting & Interconnection": 60, "Equipment Allocation": 80, "Commissioned / Won": 100,
    };
    const current = (await must(supabase.from("deals").select("ai_win_probability").eq("id", dealId).single())) as { ai_win_probability: number };
    // Keep the AI score when it is already ahead of the stage baseline.
    const next = stage === "Commissioned / Won" ? 100 : Math.max(prob[stage], Math.min(current.ai_win_probability, 95));
    await must(supabase.from("deals").update({ stage, ai_win_probability: next }).eq("id", dealId));
    refresh();
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function createDeal(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await session();
    const project_type = str(formData, "project_type");
    if (!oneOf(PROJECT_TYPES, project_type)) throw new Error("Choose a project type");
    const kw = Number(formData.get("system_size_kw") || 0), amount = Number(formData.get("amount") || 0);
    if (!str(formData, "title")) throw new Error("Give the deal a title");
    if (!(kw >= 0) || !(amount >= 0)) throw new Error("Size and amount must be positive numbers");
    await must(supabase.from("deals").insert({
      title: str(formData, "title"), account_id: str(formData, "account_id") || null, project_type, system_size_kw: kw, amount,
      price_per_watt: kw > 0 ? Number((amount / (kw * 1000)).toFixed(3)) : null, stage: "Site Survey & Audit", ai_win_probability: 25,
    }));
    refresh();
    return { ok: true, message: "Deal created." };
  } catch (e) { return fail(e); }
}

export async function saveQuote(dealId: string, q: { systemKw: number; pricePerWatt: number; amount: number }): Promise<ActionResult> {
  try {
    if (!(q.systemKw > 0 && q.pricePerWatt > 0 && q.amount > 0)) throw new Error("Quote needs a size, price per watt and total");
    const { supabase } = await session();
    const deal = (await must(supabase.from("deals").select("stage").eq("id", dealId).single())) as { stage: DealStage };
    const stage = deal.stage === "Site Survey & Audit" ? "Engineering & Quote" : deal.stage;
    await must(supabase.from("deals").update({ system_size_kw: q.systemKw, price_per_watt: q.pricePerWatt, amount: Math.round(q.amount * 100) / 100, stage }).eq("id", dealId));
    refresh();
    return { ok: true, message: `Quote saved: ${usd(q.amount)}.` };
  } catch (e) { return fail(e); }
}

/** Raises a Net-30 milestone invoice against the deal, after checking the account's available credit. */
export async function generateMilestoneInvoice(dealId: string, milestone: Milestone, percent: number): Promise<ActionResult<{ invoice: string }>> {
  try {
    if (!oneOf(MILESTONES, milestone)) throw new Error("Unknown milestone");
    if (!(percent > 0 && percent <= 100)) throw new Error("Milestone percent must be between 1 and 100");
    const { supabase } = await session();
    const deal = (await must(supabase.from("deals").select("id, title, amount, account:solar_accounts(id, account_name, credit_limit, credit_used)").eq("id", dealId).single())) as
      { id: string; title: string; amount: number; account: Pick<SolarAccount, "id" | "account_name" | "credit_limit" | "credit_used"> | null };
    if (!deal.account) throw new Error("Link the deal to an account before invoicing");
    const amount = Math.round(Number(deal.amount) * percent) / 100;
    if (amount <= 0) throw new Error("The deal has no amount yet: build a quote first");
    const available = Number(deal.account.credit_limit) - Number(deal.account.credit_used);
    if (amount > available) {
      throw new Error(`Credit check failed: ${usd(amount)} exceeds available credit of ${usd(Math.max(0, available))} for ${deal.account.account_name}`);
    }
    const inv = (await must(supabase.from("invoices").insert({
      account_name: deal.account.account_name, deal_id: deal.id, billing_milestone: milestone, amount, status: "Sent",
      due_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    }).select("invoice_number").single())) as { invoice_number: string };
    await must(supabase.from("solar_accounts").update({ credit_used: Number(deal.account.credit_used) + amount }).eq("id", deal.account.id));
    refresh();
    return { ok: true, data: { invoice: inv.invoice_number }, message: `${inv.invoice_number} sent: ${milestone}, ${usd(amount)} Net-30.` };
  } catch (e) { return fail(e); }
}

// =====================================================================================
// Warehouse ERP
// =====================================================================================
export async function receiveStock(sku: string, qty: number): Promise<ActionResult> {
  try {
    if (!Number.isInteger(qty) || qty <= 0) throw new Error("Enter a positive whole number");
    const { supabase } = await session();
    const item = (await must(supabase.from("solar_inventory").select("id, stock_units").eq("sku", sku).single())) as { id: string; stock_units: number };
    await must(supabase.from("solar_inventory").update({ stock_units: item.stock_units + qty }).eq("id", item.id));
    refresh();
    return { ok: true, message: `Received ${qty} × ${sku}.` };
  } catch (e) { return fail(e); }
}

export async function processWarrantyRma(formData: FormData): Promise<ActionResult<{ ticket: string }>> {
  const sku = str(formData, "sku"), serial = str(formData, "serial"), accountName = str(formData, "account_name"), reason = str(formData, "reason");
  if (!sku || !serial || !accountName || !reason) return { ok: false, error: "SKU, serial, account and failure reason are all required" };
  return issueInstantRma({ accountName, sku, reason, serial });
}

/** Instant serial lookup for the RMA form (no writes). */
export async function checkSerial(sku: string, serial: string): Promise<ActionResult<{ built: string; expires: string }>> {
  try {
    const { supabase } = await session();
    const item = (await must(supabase.from("solar_inventory").select("category").eq("sku", sku).maybeSingle())) as { category: string } | null;
    if (!item) throw new Error("Unknown SKU");
    const v = validateSerial(serial, item.category);
    return v.ok ? { ok: true, data: { built: v.built, expires: v.expires } } : { ok: false, error: v.error };
  } catch (e) { return fail(e); }
}

// =====================================================================================
// Energy fleet telemetry
// =====================================================================================
/** Solar output curve for the local hour (0 at night, 1 at solar noon). */
function solarFactor(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60;
  return h < 6 || h > 19.5 ? 0.04 : Math.max(0.04, Math.sin(((h - 6) / 13.5) * Math.PI));
}

/** Simulated IoT ingestion: moves output and SoC like a live fleet and refreshes last_ping. */
export async function pulseTelemetry(): Promise<ActionResult<EnergySite[]>> {
  try {
    const { supabase } = await session();
    const sites = (await must(supabase.from("energy_sites").select("*"))) as EnergySite[];
    const f = solarFactor();
    const hour = new Date().getHours();
    const now = new Date().toISOString();
    await Promise.all(sites.filter((s) => s.grid_status !== "Inverter Fault").map((s) => {
      const target = s.capacity_kw * f * 0.86;
      const output = Math.max(0, Math.min(s.capacity_kw, Number(s.live_output_kw) * 0.7 + target * 0.3 + (Math.random() - 0.5) * s.capacity_kw * 0.04));
      const charging = output > s.capacity_kw * 0.35 && !(hour >= 16 && hour < 21);
      const soc = Math.max(8, Math.min(100, s.battery_soc_percent + (charging ? 1 : -1) * (Math.random() < 0.6 ? 1 : 0)));
      const grid_status = hour >= 16 && hour < 21 ? "Peak Shaving" : soc >= 90 && output > s.capacity_kw * 0.5 ? "Exporting" : "Self-Consumption";
      return supabase.from("energy_sites").update({ live_output_kw: Math.round(output * 10) / 10, battery_soc_percent: soc, grid_status, last_ping: now }).eq("id", s.id);
    }));
    const fresh = (await must(supabase.from("energy_sites").select("*, account:solar_accounts(account_name, contact_name, contact_phone)").order("site_name"))) as EnergySite[];
    return { ok: true, data: fresh };
  } catch (e) { return fail(e); }
}

/** Puts a healthy site into fault (demo of the IoT alert path) and runs the matching automations. */
export async function simulateSiteFault(): Promise<ActionResult<{ site: string; ran: string[] }>> {
  try {
    const { supabase } = await session();
    const [sites, kb] = await Promise.all([
      must(supabase.from("energy_sites").select("*, account:solar_accounts(account_name, contact_name, contact_phone)").neq("grid_status", "Inverter Fault")) as Promise<EnergySite[]>,
      must(supabase.from("kb_articles").select("*").eq("equipment_category", "Hybrid Inverters")) as Promise<KbArticle[]>,
    ]);
    if (!sites.length) throw new Error("Every site is already in fault");
    if (!kb.length) throw new Error("Add an inverter KB article first");
    const site = pick(sites), art = pick(kb);
    await must(supabase.from("energy_sites").update({ grid_status: "Inverter Fault", fault_code: art.error_code, live_output_kw: 0 }).eq("id", site.id));
    const ran = await runAutomations(supabase, "energy_site.inverter_fault", {
      siteName: site.site_name, accountName: site.account?.account_name, contactName: site.account?.contact_name,
      contactPhone: site.account?.contact_phone, faultCode: art.error_code, faultTitle: art.title, sku: site.inverter_sku,
    });
    refresh();
    return { ok: true, data: { site: site.site_name, ran }, message: `${site.site_name} reported ${art.error_code}.` };
  } catch (e) { return fail(e); }
}

/** AI voice agent calls the site contact, walks the KB steps, and resolves or escalates. */
export async function triggerAiSiteCheck(siteId: string): Promise<ActionResult> {
  try {
    const { supabase } = await session();
    const site = (await must(supabase.from("energy_sites").select("*, account:solar_accounts(account_name, contact_name, contact_phone)").eq("id", siteId).single())) as EnergySite;
    if (site.grid_status !== "Inverter Fault" || !site.fault_code) throw new Error("This site is healthy: nothing to check");
    const art = (await must(supabase.from("kb_articles").select("*").eq("error_code", site.fault_code).maybeSingle())) as KbArticle | null;
    const contact = site.account?.contact_name ?? "the site manager";
    const resettable = art?.recommended_action === "Remote Reset";
    const transcript: TranscriptLine[] = [
      { speaker: "AI", text: `Hello ${contact.split(" ")[0]}, this is the SolisGrid voice assistant. ${site.site_name} reported ${site.fault_code}${art ? `, ${art.title.toLowerCase()}` : ""}.`, t: 0 },
      { speaker: "Caller", text: "Yes, we noticed the system went down. What do you need from us?", t: 9 },
      resettable
        ? { speaker: "AI", text: "I can run a remote reset now. Please stay on the line while the inverter restarts.", t: 15 }
        : { speaker: "AI", text: `${site.fault_code} needs an on-site inspection. I'm booking a certified technician and reserving a replacement part.`, t: 15 },
      resettable
        ? { speaker: "AI", text: "The inverter is reporting again and output is recovering. I'll keep monitoring.", t: 52 }
        : { speaker: "Caller", text: "Okay, please send the technician details by text.", t: 27 },
    ];
    let disposition: Disposition = "Callback Scheduled";
    if (resettable) {
      await must(supabase.from("energy_sites").update({ grid_status: "Self-Consumption", fault_code: null, live_output_kw: Math.round(site.capacity_kw * 0.4), last_ping: new Date().toISOString() }).eq("id", siteId));
      disposition = "Resolved";
    } else {
      await supabase.from("tickets").insert({
        account_name: site.account?.account_name ?? site.site_name, subject: `${site.site_name}: ${site.fault_code} on-site inspection`,
        equipment_sku: site.inverter_sku, channel: "Voice", priority: "High", status: "Tech Dispatched",
        ai_suggested_reply: `Technician booked for ${site.site_name}. ETA 4 hours.`,
      });
      disposition = "Field Tech Dispatched";
    }
    await must(supabase.from("voice_calls").insert({
      caller_name: contact, caller_phone: site.account?.contact_phone ?? null, account_name: site.account?.account_name ?? null,
      direction: "AI Voice Triage", queue_name: "Inverter & Battery Tech Support", duration_seconds: resettable ? 74 : 41,
      sentiment: "Neutral", disposition, transcript_json: transcript,
      ai_summary: resettable
        ? `AI outbound site check: remote reset cleared ${site.fault_code} at ${site.site_name}; site back online.`
        : `AI outbound site check: ${site.fault_code} at ${site.site_name} needs on-site work; technician dispatched.`,
    }));
    refresh();
    return { ok: true, message: resettable ? `AI cleared ${site.fault_code} remotely: ${site.site_name} is back online.` : `AI called ${contact}: technician dispatched for ${site.fault_code}.` };
  } catch (e) { return fail(e); }
}

export async function createDispatchTicket(siteId: string): Promise<ActionResult<{ ticket: string }>> {
  try {
    const { supabase } = await session();
    const site = (await must(supabase.from("energy_sites").select("*, account:solar_accounts(account_name, contact_name)").eq("id", siteId).single())) as EnergySite;
    const t = (await must(supabase.from("tickets").insert({
      account_name: site.account?.account_name ?? site.site_name, subject: `${site.site_name}: ${site.fault_code ?? "site alarm"} (high-priority dispatch)`,
      equipment_sku: site.inverter_sku, channel: "Installer Portal", priority: "Critical", status: "Tech Dispatched",
      ai_suggested_reply: `A technician is dispatched to ${site.site_name} with a replacement ${site.inverter_sku ?? "inverter"} on the truck.`,
    }).select("ticket_number").single())) as { ticket_number: string };
    await runAutomations(supabase, "ticket.critical_created", { ticketNumber: t.ticket_number, accountName: site.account?.account_name, siteName: site.site_name });
    refresh();
    return { ok: true, data: { ticket: t.ticket_number }, message: `Critical dispatch ticket ${t.ticket_number} created.` };
  } catch (e) { return fail(e); }
}

// =====================================================================================
// Contact center: queues, monitoring, dialer
// =====================================================================================
export async function updateQueue(id: string, patch: { sla_target_seconds?: number; sla_target_percent?: number; ai_deflection_enabled?: boolean; ivr_prompt?: string; skills?: string[] }): Promise<ActionResult> {
  try {
    const clean: Record<string, unknown> = {};
    if (patch.sla_target_seconds !== undefined) {
      if (!(patch.sla_target_seconds >= 5 && patch.sla_target_seconds <= 600)) throw new Error("SLA answer time must be 5 to 600 seconds");
      clean.sla_target_seconds = Math.round(patch.sla_target_seconds);
    }
    if (patch.sla_target_percent !== undefined) {
      if (!(patch.sla_target_percent >= 50 && patch.sla_target_percent <= 100)) throw new Error("SLA target must be 50 to 100%");
      clean.sla_target_percent = Math.round(patch.sla_target_percent);
    }
    if (patch.ai_deflection_enabled !== undefined) clean.ai_deflection_enabled = Boolean(patch.ai_deflection_enabled);
    if (patch.ivr_prompt !== undefined) {
      if (!patch.ivr_prompt.trim()) throw new Error("IVR prompt can't be empty");
      clean.ivr_prompt = patch.ivr_prompt.trim().slice(0, 300);
    }
    if (patch.skills !== undefined) clean.skills = patch.skills.map((s) => s.trim()).filter(Boolean).slice(0, 8);
    const { supabase } = await session();
    await must(supabase.from("call_queues").update(clean).eq("id", id));
    refresh();
    return { ok: true, message: "Queue updated." };
  } catch (e) { return fail(e); }
}

export async function setMonitorMode(agentId: string, mode: MonitorMode | null): Promise<ActionResult> {
  try {
    if (mode !== null && !["Listen", "Whisper", "Barge-In"].includes(mode)) throw new Error("Unknown monitor mode");
    const { supabase } = await session();
    await must(supabase.from("agent_roster").update({ monitor_mode: mode }).eq("id", agentId));
    refresh();
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function createCampaign(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await session();
    const name = str(formData, "campaign_name"), segment = str(formData, "target_segment"), script = str(formData, "voicemail_script");
    const leads = Number(formData.get("total_leads") || 0);
    if (!name || !segment) throw new Error("Name and target segment are required");
    if (!Number.isInteger(leads) || leads < 1 || leads > 50000) throw new Error("Lead count must be 1 to 50,000");
    if (script.length < 20) throw new Error("Write a voicemail drop script (at least 20 characters)");
    await must(supabase.from("dialer_campaigns").insert({ campaign_name: name, target_segment: segment, total_leads: leads, voicemail_script: script, caller_id: str(formData, "caller_id") || null }));
    refresh();
    return { ok: true, message: "Campaign created." };
  } catch (e) { return fail(e); }
}

export async function setCampaignStatus(id: string, status: "Running" | "Paused" | "Completed"): Promise<ActionResult> {
  try {
    const { supabase } = await session();
    await must(supabase.from("dialer_campaigns").update({ status }).eq("id", id));
    refresh();
    return { ok: true };
  } catch (e) { return fail(e); }
}

const PROSPECTS = [
  ["Lone Star Cold Chain", "Bianca Flores"], ["Red River Fabrication", "Gary Whitman"], ["Bayou Packaging", "Sienna Clark"],
  ["Cascade Bottling", "Owen Patel"], ["Iron Range Castings", "Mia Johansson"], ["Mesa Fresh Produce", "Diego Herrera"],
  ["Summit Plastics", "Hannah Lee"], ["Keystone Dairy", "Paul Novak"], ["Great Lakes Millwork", "Ava Kowalski"], ["Gulf Coast Seafood", "Andre Thibodeaux"],
] as const;

/** Power dialer: dials the next lead. Outcome follows the campaign's own connect pattern. */
export async function dialNextLead(campaignId: string, mode: "dial" | "voicemail"): Promise<ActionResult<{ outcome: string }>> {
  try {
    const { supabase } = await session();
    const c = (await must(supabase.from("dialer_campaigns").select("*").eq("id", campaignId).single())) as import("@/lib/types").DialerCampaign;
    if (c.status !== "Running") throw new Error("Start the campaign before dialing");
    if (c.dialed >= c.total_leads) throw new Error("Every lead in this campaign has been dialed");
    const [company, contact] = PROSPECTS[c.dialed % PROSPECTS.length];
    const connected = mode === "dial" && c.dialed % 3 === 0;
    const meeting = connected && c.connected % 4 === 3;
    const patch = {
      dialed: c.dialed + 1,
      connected: c.connected + (connected ? 1 : 0),
      voicemail_drops: c.voicemail_drops + (connected ? 0 : 1),
      meetings_booked: c.meetings_booked + (meeting ? 1 : 0),
      status: c.dialed + 1 >= c.total_leads ? "Completed" : c.status,
    };
    await must(supabase.from("dialer_campaigns").update(patch).eq("id", c.id));
    await must(supabase.from("voice_calls").insert({
      caller_name: contact, account_name: company, direction: "Outbound", queue_name: "Wholesale Orders",
      duration_seconds: connected ? 140 + (c.dialed % 5) * 37 : 31, sentiment: connected ? "Positive" : "Neutral",
      disposition: meeting ? "Order Placed" : "Callback Scheduled",
      transcript_json: connected
        ? [{ speaker: "Agent", text: `Hi ${contact.split(" ")[0]}, calling about cutting demand charges with rooftop solar and storage.`, t: 0 },
           { speaker: "Caller", text: meeting ? "Good timing, let's book the energy audit." : "Interesting. Send me something and call back next week.", t: 12 }]
        : [{ speaker: "System", text: `Voicemail drop: "${c.voicemail_script.slice(0, 160)}"`, t: 0 }],
      ai_summary: connected
        ? `${c.campaign_name}: connected with ${contact} at ${company}${meeting ? "; energy audit meeting booked" : "; callback requested"}.`
        : `${c.campaign_name}: voicemail drop left for ${contact} at ${company}.`,
    }));
    refresh();
    const outcome = meeting ? `Connected: meeting booked with ${company}` : connected ? `Connected with ${contact}, ${company}` : `Voicemail dropped for ${contact}, ${company}`;
    return { ok: true, data: { outcome }, message: outcome };
  } catch (e) { return fail(e); }
}

// =====================================================================================
// Omnichannel desk
// =====================================================================================
export async function createTicket(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await session();
    const channel = str(formData, "channel"), priority = str(formData, "priority");
    if (!oneOf(TICKET_CHANNELS, channel)) throw new Error("Choose a channel");
    if (!oneOf(TICKET_PRIORITIES, priority)) throw new Error("Choose a priority");
    if (!str(formData, "subject")) throw new Error("Add a subject");
    const kb = (await must(supabase.from("kb_articles").select("*"))) as KbArticle[];
    const accountName = str(formData, "account_name") || null;
    const contact = accountName ? ((await must(supabase.from("solar_accounts").select("contact_name").eq("account_name", accountName).maybeSingle())) as { contact_name: string } | null)?.contact_name : null;
    const draft = { account_name: accountName, subject: str(formData, "subject"), status: "Open", equipment_sku: str(formData, "equipment_sku") || null };
    const t = (await must(supabase.from("tickets").insert({
      ...draft, channel, priority, status: "AI Triaged", ai_suggested_reply: draftTicketReply(draft, kb, contact),
    }).select("ticket_number").single())) as { ticket_number: string };
    if (priority === "Critical") await runAutomations(supabase, "ticket.critical_created", { ticketNumber: t.ticket_number, accountName });
    refresh();
    return { ok: true, message: `Ticket ${t.ticket_number} created and AI-triaged.` };
  } catch (e) { return fail(e); }
}

export async function updateTicket(id: string, patch: { status?: string; priority?: string }): Promise<ActionResult> {
  try {
    const clean: Record<string, string> = {};
    if (patch.status !== undefined) { if (!oneOf(TICKET_STATUSES, patch.status)) throw new Error("Unknown status"); clean.status = patch.status; }
    if (patch.priority !== undefined) { if (!oneOf(TICKET_PRIORITIES, patch.priority)) throw new Error("Unknown priority"); clean.priority = patch.priority; }
    const { supabase } = await session();
    await must(supabase.from("tickets").update(clean).eq("id", id));
    refresh();
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function regenerateAiReply(id: string): Promise<ActionResult<{ reply: string }>> {
  try {
    const { supabase } = await session();
    const [t, kb] = await Promise.all([
      must(supabase.from("tickets").select("*").eq("id", id).single()) as Promise<Ticket>,
      must(supabase.from("kb_articles").select("*")) as Promise<KbArticle[]>,
    ]);
    const contact = t.account_name ? ((await must(supabase.from("solar_accounts").select("contact_name").eq("account_name", t.account_name).maybeSingle())) as { contact_name: string } | null)?.contact_name : null;
    const reply = draftTicketReply(t, kb, contact);
    await must(supabase.from("tickets").update({ ai_suggested_reply: reply, status: t.status === "Open" ? "AI Triaged" : t.status }).eq("id", id));
    refresh();
    return { ok: true, data: { reply } };
  } catch (e) { return fail(e); }
}

export async function sendTicketReply(id: string, body: string, resolve: boolean): Promise<ActionResult> {
  try {
    if (body.trim().length < 2) throw new Error("Write a reply first");
    const { supabase } = await session();
    const patch: Record<string, string> = { last_reply: body.trim().slice(0, 4000) };
    if (resolve) patch.status = "Resolved";
    await must(supabase.from("tickets").update(patch).eq("id", id));
    refresh();
    return { ok: true, message: resolve ? "Reply sent and ticket resolved." : "Reply sent." };
  } catch (e) { return fail(e); }
}

// =====================================================================================
// Milestone books
// =====================================================================================
export async function createInvoice(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await session();
    const milestone = str(formData, "billing_milestone"), amount = Number(formData.get("amount") || 0), accountName = str(formData, "account_name");
    if (!oneOf(MILESTONES, milestone)) throw new Error("Choose a billing milestone");
    if (!(amount > 0)) throw new Error("Amount must be greater than zero");
    if (!accountName) throw new Error("Choose an account");
    const due = str(formData, "due_date") || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    await must(supabase.from("invoices").insert({ account_name: accountName, billing_milestone: milestone, amount, due_date: due, status: "Draft" }));
    refresh();
    return { ok: true, message: "Draft invoice created." };
  } catch (e) { return fail(e); }
}

export async function setInvoiceStatus(id: string, status: string): Promise<ActionResult> {
  try {
    if (!oneOf(INVOICE_STATUSES, status)) throw new Error("Unknown status");
    const { supabase } = await session();
    const inv = (await must(supabase.from("invoices").select("*").eq("id", id).single())) as import("@/lib/types").Invoice;
    await must(supabase.from("invoices").update({ status }).eq("id", id));
    if (status === "Paid" && inv.status !== "Paid" && inv.account_name) {
      // Payment frees up the installer's credit line.
      const acct = (await must(supabase.from("solar_accounts").select("id, credit_used").eq("account_name", inv.account_name).maybeSingle())) as { id: string; credit_used: number } | null;
      if (acct) await supabase.from("solar_accounts").update({ credit_used: Math.max(0, Number(acct.credit_used) - Number(inv.amount)) }).eq("id", acct.id);
    }
    if (status === "Overdue" && inv.status !== "Overdue") {
      await runAutomations(supabase, "invoice.overdue", { invoiceNumber: inv.invoice_number, accountName: inv.account_name, amount: Number(inv.amount) });
    }
    refresh();
    return { ok: true, message: `${inv.invoice_number} marked ${status}.` };
  } catch (e) { return fail(e); }
}

/** Flags every sent invoice past its due date as overdue (runs the overdue automations). */
export async function sweepOverdueInvoices(): Promise<ActionResult<{ count: number }>> {
  try {
    const { supabase } = await session();
    const today = new Date().toISOString().slice(0, 10);
    const due = (await must(supabase.from("invoices").select("id").eq("status", "Sent").lt("due_date", today))) as { id: string }[];
    for (const d of due) await setInvoiceStatus(d.id, "Overdue");
    refresh();
    return { ok: true, data: { count: due.length }, message: due.length ? `${due.length} invoice(s) flagged overdue.` : "No sent invoices are past due." };
  } catch (e) { return fail(e); }
}

// =====================================================================================
// Cross-app flow builder
// =====================================================================================
type FlowContext = {
  siteName?: string | null; accountName?: string | null; contactName?: string | null; contactPhone?: string | null; faultCode?: string | null;
  faultTitle?: string | null; sku?: string | null; product?: string; available?: number; ticketNumber?: string; invoiceNumber?: string; amount?: number; callerName?: string;
};

/** Runs every active automation for a trigger. Actions don't re-fire triggers, so flows can't loop. */
async function runAutomations(sb: Sb, trigger: TriggerEvent, ctx: FlowContext): Promise<string[]> {
  const flows = (await must(sb.from("workflow_automations").select("*").eq("trigger_event", trigger).eq("is_active", true))) as Automation[];
  const ran: string[] = [];
  for (const f of flows) {
    for (const a of f.actions) ran.push(await runAction(sb, a, ctx));
    await sb.from("workflow_automations").update({ run_count: f.run_count + 1, last_run_at: new Date().toISOString() }).eq("id", f.id);
  }
  return ran;
}

async function runAction(sb: Sb, action: ActionKey, c: FlowContext): Promise<string> {
  const where = c.siteName ?? c.accountName ?? "workspace";
  switch (action) {
    case "create_critical_ticket": {
      const t = (await must(sb.from("tickets").insert({
        account_name: c.accountName ?? c.siteName ?? null,
        subject: c.faultCode ? `${where}: ${c.faultCode} ${c.faultTitle ? `(${c.faultTitle})` : ""}`.trim() : `Critical alert: ${where}`,
        equipment_sku: c.sku ?? null, channel: "Installer Portal", priority: "Critical", status: "AI Triaged",
        ai_suggested_reply: c.faultCode ? `Telemetry shows ${c.faultCode} at ${where}. A replacement unit is reserved and a technician can be on site within 4 hours.` : null,
      }).select("ticket_number").single())) as { ticket_number: string };
      return `Created critical ticket ${t.ticket_number}`;
    }
    case "reserve_replacement_sku": {
      if (!c.sku) return "Skipped reservation: no inverter SKU on record";
      const { error } = await sb.rpc("reserve_stock", { p_sku: c.sku, p_qty: 1 });
      return error ? `Could not reserve ${c.sku}: ${error.message}` : `Reserved 1 × ${c.sku}`;
    }
    case "notify_site_manager":
      await sb.from("notifications").insert({ kind: "critical", title: `Site alert sent to ${c.contactName ?? "site manager"}`, body: `${where}${c.faultCode ? `: ${c.faultCode}` : ""}. SMS + email to ${c.contactPhone ?? "contact on file"}.` });
      return `Notified ${c.contactName ?? "site manager"}`;
    case "schedule_ai_site_check":
      await sb.from("voice_calls").insert({
        caller_name: c.contactName ?? null, account_name: c.accountName ?? null, direction: "AI Voice Triage", queue_name: c.invoiceNumber ? "Wholesale Orders" : "Inverter & Battery Tech Support",
        duration_seconds: 0, sentiment: "Neutral", disposition: "Callback Scheduled",
        transcript_json: [{ speaker: "System", text: `AI outbound call scheduled by automation for ${where}.`, t: 0 }],
        ai_summary: c.invoiceNumber ? `AI payment reminder call scheduled for ${c.invoiceNumber}.` : `AI site check scheduled for ${where}.`,
      });
      return "Scheduled AI outbound call";
    case "escalate_to_supervisor":
      await sb.from("notifications").insert({ kind: "warning", title: `Supervisor review: frustrated caller`, body: `${c.callerName ?? "Caller"} at ${c.accountName ?? "unknown account"}. Listen to the recording and follow up today.` });
      return "Escalated to supervisor";
    case "notify_purchasing":
      await sb.from("notifications").insert({ kind: "warning", title: `Low stock: ${c.sku}`, body: `${c.product ?? c.sku}: ${c.available ?? 0} units available. Purchasing alerted to raise a PO.` });
      return `Alerted purchasing about ${c.sku}`;
    case "send_payment_reminder":
      await sb.from("notifications").insert({ kind: "info", title: `Payment reminder sent for ${c.invoiceNumber ?? "invoice"}`, body: `${c.accountName ?? ""} · ${c.amount != null ? usd(c.amount) : ""}` });
      return `Sent payment reminder${c.invoiceNumber ? ` for ${c.invoiceNumber}` : ""}`;
  }
}

export async function createAutomation(input: { name: string; trigger: string; actions: string[] }): Promise<ActionResult> {
  try {
    if (!input.name.trim()) throw new Error("Name the flow");
    if (!(input.trigger in TRIGGERS)) throw new Error("Choose a trigger");
    const actions = [...new Set(input.actions)].filter((a) => a in ACTIONS);
    if (!actions.length) throw new Error("Add at least one action");
    const { supabase } = await session();
    await must(supabase.from("workflow_automations").insert({ name: input.name.trim(), trigger_event: input.trigger, actions }));
    refresh();
    return { ok: true, message: "Flow published." };
  } catch (e) { return fail(e); }
}

export async function toggleAutomation(id: string, active: boolean): Promise<ActionResult> {
  try {
    const { supabase } = await session();
    await must(supabase.from("workflow_automations").update({ is_active: active }).eq("id", id));
    refresh();
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function deleteAutomation(id: string): Promise<ActionResult> {
  try {
    const { supabase } = await session();
    await must(supabase.from("workflow_automations").delete().eq("id", id));
    refresh();
    return { ok: true, message: "Flow deleted." };
  } catch (e) { return fail(e); }
}

/** Runs one flow now against real sample context from the workspace. */
export async function testAutomation(id: string): Promise<ActionResult<{ ran: string[] }>> {
  try {
    const { supabase } = await session();
    const f = (await must(supabase.from("workflow_automations").select("*").eq("id", id).single())) as Automation;
    const site = ((await must(supabase.from("energy_sites").select("*, account:solar_accounts(account_name, contact_name, contact_phone)").order("grid_status").limit(1))) as EnergySite[])[0];
    const ctx: FlowContext = {
      siteName: site?.site_name, accountName: site?.account?.account_name, contactName: site?.account?.contact_name,
      contactPhone: site?.account?.contact_phone, faultCode: site?.fault_code ?? "F-217", faultTitle: "test run", sku: site?.inverter_sku,
      product: site?.inverter_sku ?? undefined, available: 0, invoiceNumber: "INV-TEST", amount: 0, callerName: site?.account?.contact_name ?? "Test caller",
    };
    const ran: string[] = [];
    for (const a of f.actions) ran.push(await runAction(supabase, a, ctx));
    await supabase.from("workflow_automations").update({ run_count: f.run_count + 1, last_run_at: new Date().toISOString() }).eq("id", f.id);
    refresh();
    return { ok: true, data: { ran }, message: `Test run: ${ran.join(" · ")}` };
  } catch (e) { return fail(e); }
}

// =====================================================================================
// Workspace
// =====================================================================================
export async function markNotificationsRead(): Promise<ActionResult> {
  try {
    const { supabase } = await session();
    await must(supabase.from("notifications").update({ is_read: true }).eq("is_read", false));
    refresh();
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function resetWorkspace(): Promise<ActionResult> {
  try {
    const { supabase } = await session();
    await must(supabase.rpc("reset_my_workspace"));
    refresh();
    return { ok: true, message: "Sample workspace restored." };
  } catch (e) { return fail(e); }
}

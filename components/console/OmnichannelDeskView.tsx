"use client";
import { useState } from "react";
import { CheckCheck, Globe, Loader2, Mail, MessageCircle, Phone, Plus, RefreshCw, Search, Send, Sparkles } from "lucide-react";
import { createTicket, regenerateAiReply, sendTicketReply, updateTicket } from "@/app/actions/solisgrid";
import { TICKET_CHANNELS, TICKET_PRIORITIES, TICKET_STATUSES, type Ticket } from "@/lib/types";
import { cx, relTime } from "@/lib/format";
import { CallButton } from "./CallButton";
import { Empty, Modal, PageHeader, StatusChip, useAction } from "./ui";

const CHANNEL_ICON = { Voice: Phone, WhatsApp: MessageCircle, "Installer Portal": Globe, Email: Mail } as const;
const PRIORITY_RANK = { Critical: 0, High: 1, Medium: 2, Low: 3 } as const;
type Contact = { account_name: string; contact_name: string | null; contact_phone: string | null };

export function OmnichannelDeskView({ tickets, contacts, skus }: { tickets: Ticket[]; contacts: Contact[]; skus: string[] }) {
  const [channel, setChannel] = useState<string>("All");
  const [status, setStatus] = useState<string>("Unresolved");
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(tickets[0]?.id ?? null);
  const [creating, setCreating] = useState(false);

  const list = tickets
    .filter((t) => channel === "All" || t.channel === channel)
    .filter((t) => status === "All" || (status === "Unresolved" ? t.status !== "Resolved" : t.status === status))
    .filter((t) => !q || `${t.ticket_number} ${t.subject} ${t.account_name}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.created_at.localeCompare(a.created_at));
  const selected = tickets.find((t) => t.id === selectedId) ?? list[0] ?? null;

  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Module 5 · Service desk" title="Omnichannel Desk" description="Voice, WhatsApp, installer portal and email in one queue, with AI-drafted replies grounded in the troubleshooting knowledge base.">
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus className="size-4" />New ticket</button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Channel" className="flex flex-wrap gap-1 rounded-lg border border-line bg-white p-1">
          {["All", ...TICKET_CHANNELS].map((c) => {
            const Icon = c === "All" ? null : CHANNEL_ICON[c as keyof typeof CHANNEL_ICON];
            return (
              <button key={c} type="button" role="tab" aria-selected={channel === c} onClick={() => setChannel(c)} className={cx("flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold", channel === c ? "bg-pine text-white" : "text-ink/70 hover:text-pine")}>
                {Icon && <Icon className="size-3.5" />}{c}<span className="kpi text-xs opacity-60">{tickets.filter((t) => (c === "All" || t.channel === c) && t.status !== "Resolved").length}</span>
              </button>
            );
          })}
        </div>
        <label className="sr-only" htmlFor="desk-status">Status</label>
        <select id="desk-status" className="field h-10 w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
          {["Unresolved", "All", ...TICKET_STATUSES].map((s) => <option key={s}>{s}</option>)}
        </select>
        <div className="flex h-10 min-w-56 flex-1 items-center gap-2 rounded-lg border border-line bg-white px-3 sm:max-w-xs">
          <Search className="size-4 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tickets" aria-label="Search tickets" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <ul className="card max-h-[680px] overflow-y-auto" aria-label="Tickets">
          {list.length === 0 && <li className="p-4"><Empty>No tickets match these filters.</Empty></li>}
          {list.map((t) => {
            const Icon = CHANNEL_ICON[t.channel];
            return (
              <li key={t.id}>
                <button type="button" onClick={() => setSelectedId(t.id)} aria-current={selected?.id === t.id}
                  className={cx("w-full border-b border-line px-4 py-3 text-left transition-colors last:border-0", selected?.id === t.id ? "bg-pine/[0.06] shadow-[inset_3px_0_0_var(--color-terracotta)]" : "hover:bg-alabaster")}>
                  <div className="flex items-center justify-between gap-2 text-xs text-muted">
                    <span className="flex items-center gap-1.5"><Icon className="size-3.5" /><span className="kpi">{t.ticket_number}</span></span>
                    <span>{relTime(t.created_at)}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm font-semibold">{t.subject}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5"><StatusChip value={t.priority} /><StatusChip value={t.status} /><span className="truncate text-xs text-muted">{t.account_name}</span></div>
                </button>
              </li>
            );
          })}
        </ul>
        {selected ? <TicketDetail key={selected.id} t={selected} contact={contacts.find((c) => c.account_name === selected.account_name)} /> : <div className="card p-8"><Empty>Select a ticket.</Empty></div>}
      </div>

      <Modal open={creating} onClose={() => setCreating(false)} title="New ticket" subtitle="The AI triages it and drafts a reply from the knowledge base.">
        <NewTicketForm contacts={contacts} skus={skus} onDone={() => setCreating(false)} />
      </Modal>
    </div>
  );
}

function TicketDetail({ t, contact }: { t: Ticket; contact?: Contact }) {
  const { run, busy } = useAction();
  const [reply, setReply] = useState(t.ai_suggested_reply ?? "");
  const Icon = CHANNEL_ICON[t.channel];
  return (
    <article className="card flex flex-col p-5">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs text-muted"><Icon className="size-3.5" />{t.channel} · <span className="kpi">{t.ticket_number}</span> · {relTime(t.created_at)}</p>
          <h2 className="mt-1 text-xl font-bold">{t.subject}</h2>
          <p className="mt-1 text-sm text-muted">{t.account_name}{contact?.contact_name ? ` · ${contact.contact_name}` : ""}{t.equipment_sku ? <> · <span className="font-mono">{t.equipment_sku}</span></> : null}</p>
        </div>
        {contact && t.account_name && <CallButton label="Call" target={{ accountName: t.account_name, contactName: contact.contact_name, phone: contact.contact_phone, purpose: `ticket ${t.ticket_number}` }} />}
      </header>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:max-w-md">
        <div>
          <label className="label" htmlFor="t-status">Status</label>
          <select id="t-status" className="field h-9 py-0" value={t.status} onChange={(e) => run(() => updateTicket(t.id, { status: e.target.value }), { quiet: true })}>
            {TICKET_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="t-pri">Priority</label>
          <select id="t-pri" className="field h-9 py-0" value={t.priority} onChange={(e) => run(() => updateTicket(t.id, { priority: e.target.value }), { quiet: true })}>
            {TICKET_PRIORITIES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>
      {t.last_reply && (
        <div className="mt-5 rounded-lg bg-alabaster p-4">
          <p className="text-xs font-semibold text-muted">Last reply sent</p>
          <p className="mt-1 text-sm whitespace-pre-line">{t.last_reply}</p>
        </div>
      )}
      <div className="mt-5 flex-1">
        <div className="mb-2 flex items-center justify-between">
          <label htmlFor="t-reply" className="flex items-center gap-1.5 text-sm font-semibold"><Sparkles className="size-4 text-terracotta" />AI draft reply</label>
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy("regen")} onClick={() => run(() => regenerateAiReply(t.id), { key: "regen", quiet: true, onOk: (d) => d && setReply(d.reply) })}>
            {busy("regen") ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}Regenerate
          </button>
        </div>
        <textarea id="t-reply" rows={10} className="field leading-relaxed" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply…" />
      </div>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" className="btn btn-outline" disabled={busy("send") || !reply.trim()} onClick={() => run(() => sendTicketReply(t.id, reply, false), { key: "send" })}>
          {busy("send") ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Send via {t.channel === "Voice" ? "SMS" : t.channel}
        </button>
        <button type="button" className="btn btn-primary" disabled={busy("resolve") || !reply.trim() || t.status === "Resolved"} onClick={() => run(() => sendTicketReply(t.id, reply, true), { key: "resolve" })}>
          {busy("resolve") ? <Loader2 className="size-4 animate-spin" /> : <CheckCheck className="size-4" />}Send &amp; resolve
        </button>
      </div>
    </article>
  );
}

function NewTicketForm({ contacts, skus, onDone }: { contacts: Contact[]; skus: string[]; onDone: () => void }) {
  const { run, pending } = useAction();
  return (
    <form className="grid gap-4" action={async (fd) => { const res = await run(() => createTicket(fd)); if (res.ok) onDone(); }}>
      <div><label className="label" htmlFor="nt-subj">Subject</label><input id="nt-subj" name="subject" required className="field" placeholder="e.g. Inverter shows E-041 after storm" /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="nt-acct">Account</label><select id="nt-acct" name="account_name" className="field">{contacts.map((c) => <option key={c.account_name}>{c.account_name}</option>)}</select></div>
        <div><label className="label" htmlFor="nt-sku">Equipment SKU</label><select id="nt-sku" name="equipment_sku" className="field"><option value="">None</option>{skus.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div><label className="label" htmlFor="nt-ch">Channel</label><select id="nt-ch" name="channel" className="field">{TICKET_CHANNELS.map((c) => <option key={c}>{c}</option>)}</select></div>
        <div><label className="label" htmlFor="nt-pri">Priority</label><select id="nt-pri" name="priority" className="field" defaultValue="Medium">{TICKET_PRIORITIES.map((c) => <option key={c}>{c}</option>)}</select></div>
      </div>
      <button type="submit" className="btn btn-primary" disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}Create &amp; AI-triage</button>
    </form>
  );
}

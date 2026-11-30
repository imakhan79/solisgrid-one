/** Row shapes for supabase/schema.sql (kept in sync by hand; regenerate with `supabase gen types`). */

export const DEAL_STAGES = [
  "Site Survey & Audit",
  "Engineering & Quote",
  "Permitting & Interconnection",
  "Equipment Allocation",
  "Commissioned / Won",
] as const;
export type DealStage = (typeof DEAL_STAGES)[number];

export const PROJECT_TYPES = ["Bulk Equipment Order", "C&I Solar + Storage", "PPA / Microgrid", "O&M Contract"] as const;
export const INVENTORY_CATEGORIES = ["Solar Panels", "Hybrid Inverters", "LFP Battery Storage", "Racking & BOS"] as const;
export const GRID_STATUSES = ["Exporting", "Self-Consumption", "Peak Shaving", "Inverter Fault"] as const;
export const QUEUE_NAMES = ["Wholesale Orders", "Inverter & Battery Tech Support", "Net Metering & Permitting", "Warranty & RMA"] as const;
export const DISPOSITIONS = ["Order Placed", "RMA Issued", "Field Tech Dispatched", "Callback Scheduled", "Resolved"] as const;
export const PRESENCES = ["Available", "On Call", "After-Call Work", "Break", "Offline"] as const;
export const TICKET_CHANNELS = ["Voice", "WhatsApp", "Installer Portal", "Email"] as const;
export const TICKET_PRIORITIES = ["Low", "Medium", "High", "Critical"] as const;
export const TICKET_STATUSES = ["Open", "AI Triaged", "RMA Approved", "Tech Dispatched", "Resolved"] as const;
export const MILESTONES = ["Equipment Deposit", "Warehouse Dispatch", "PTO Commissioning", "O&M Retainer"] as const;
export const INVOICE_STATUSES = ["Draft", "Sent", "Paid", "Overdue"] as const;

export type Presence = (typeof PRESENCES)[number];
export type QueueName = (typeof QUEUE_NAMES)[number];
export type Disposition = (typeof DISPOSITIONS)[number];
export type Milestone = (typeof MILESTONES)[number];

export type SolarAccount = {
  id: string; account_name: string; account_type: "EPC Installer" | "Commercial Facility" | "Regional Distributor";
  contact_name: string | null; contact_phone: string | null; credit_limit: number; credit_used: number;
  active_capacity_kw: number; region: string | null; created_at: string;
};
export type Deal = {
  id: string; account_id: string | null; title: string; project_type: (typeof PROJECT_TYPES)[number];
  system_size_kw: number; amount: number; stage: DealStage; ai_win_probability: number; price_per_watt: number | null; created_at: string;
  account?: Pick<SolarAccount, "id" | "account_name" | "contact_name" | "contact_phone" | "credit_limit" | "credit_used"> | null;
};
export type InventoryItem = {
  id: string; sku: string; product_name: string; category: (typeof INVENTORY_CATEGORIES)[number]; wattage_or_capacity: string | null;
  warehouse_location: string | null; stock_units: number; reserved_units: number; unit_wholesale_price: number;
  units_per_pallet: number; reorder_point: number;
};
export type EnergySite = {
  id: string; account_id: string | null; site_name: string; capacity_kw: number; live_output_kw: number; battery_soc_percent: number;
  grid_status: (typeof GRID_STATUSES)[number]; fault_code: string | null; inverter_sku: string | null; last_ping: string;
  account?: Pick<SolarAccount, "account_name" | "contact_name" | "contact_phone"> | null;
};
export type TranscriptLine = { speaker: "Caller" | "Agent" | "AI" | "System"; text: string; t: number };
export type Sentiment = "Positive" | "Neutral" | "Frustrated";
export type VoiceCall = {
  id: string; call_sid: string; caller_name: string | null; caller_phone: string | null; account_name: string | null;
  direction: "Inbound" | "Outbound" | "AI Voice Triage"; queue_name: QueueName | null; duration_seconds: number;
  sentiment: Sentiment | null; disposition: Disposition | null; transcript_json: TranscriptLine[];
  ai_summary: string | null; created_at: string;
};
export type Ticket = {
  id: string; ticket_number: string; account_name: string | null; subject: string; equipment_sku: string | null;
  channel: (typeof TICKET_CHANNELS)[number]; priority: (typeof TICKET_PRIORITIES)[number]; status: (typeof TICKET_STATUSES)[number];
  ai_suggested_reply: string | null; last_reply: string | null; created_at: string;
};
export type Invoice = {
  id: string; invoice_number: string; account_name: string | null; deal_id: string | null; billing_milestone: Milestone;
  amount: number; status: (typeof INVOICE_STATUSES)[number]; due_date: string; created_at: string;
};
export type CallQueue = {
  id: string; queue_name: QueueName; ivr_digit: number; ivr_prompt: string; skills: string[]; sla_target_seconds: number;
  sla_target_percent: number; waiting_calls: number; longest_wait_seconds: number; service_level_percent: number; ai_deflection_enabled: boolean;
};
export type DialerCampaign = {
  id: string; campaign_name: string; target_segment: string; status: "Draft" | "Running" | "Paused" | "Completed";
  total_leads: number; dialed: number; connected: number; voicemail_drops: number; meetings_booked: number; voicemail_script: string;
  caller_id: string | null; created_at: string;
};
export type MonitorMode = "Listen" | "Whisper" | "Barge-In";
export type Agent = {
  id: string; agent_name: string; agent_type: "Human" | "AI Voice"; is_self: boolean; skills: string[]; presence: Presence;
  current_caller: string | null; current_queue: string | null; status_since: string; calls_handled_today: number;
  avg_handle_seconds: number; monitor_mode: MonitorMode | null;
};
export type KbArticle = {
  id: string; error_code: string; title: string; equipment_category: string; applies_to_sku: string | null; symptoms: string;
  resolution_steps: string[]; recommended_action: "Remote Reset" | "Issue Instant RMA" | "Reserve Warehouse Stock" | "Dispatch Field Tech";
};

export const TRIGGERS = {
  "energy_site.inverter_fault": "When an energy site reports an inverter fault",
  "ticket.critical_created": "When a critical ticket is created",
  "call.frustrated_sentiment": "When a call ends with frustrated sentiment",
  "inventory.low_stock": "When a SKU falls below its reorder point",
  "invoice.overdue": "When an invoice becomes overdue",
} as const;
export type TriggerEvent = keyof typeof TRIGGERS;

export const ACTIONS = {
  create_critical_ticket: { label: "Create critical ticket", app: "Omnichannel Desk" },
  reserve_replacement_sku: { label: "Reserve replacement inverter SKU", app: "Warehouse ERP" },
  notify_site_manager: { label: "Notify site manager", app: "Customer 360" },
  schedule_ai_site_check: { label: "Schedule AI outbound call", app: "AI Contact Center" },
  escalate_to_supervisor: { label: "Escalate to supervisor", app: "AI Contact Center" },
  notify_purchasing: { label: "Alert purchasing", app: "Warehouse ERP" },
  send_payment_reminder: { label: "Send payment reminder", app: "Milestone Books" },
} as const;
export type ActionKey = keyof typeof ACTIONS;

export type Automation = {
  id: string; name: string; trigger_event: TriggerEvent; actions: ActionKey[]; is_active: boolean; run_count: number;
  last_run_at: string | null; created_at: string;
};
export type AppNotification = { id: string; kind: "info" | "success" | "warning" | "critical"; title: string; body: string | null; is_read: boolean; created_at: string };

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };

/** Everything the softphone screen-pop needs about one caller. */
export type ScreenPop = {
  account: SolarAccount | null;
  deals: Deal[];
  sites: EnergySite[];
  tickets: Ticket[];
  kb: KbArticle[];
};

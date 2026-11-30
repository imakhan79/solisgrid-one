-- =====================================================================================
-- SolisGrid One: Solar Distribution CRM / ERP, Energy Management & Omnichannel Contact Center
-- Supabase PostgreSQL schema, Row Level Security, onboarding seed, and Realtime publication.
--
-- Tenancy model: every workspace row carries user_id (defaults to auth.uid()) and RLS limits
-- each signed-in user to their own rows. demo_requests is the only table the public (anon)
-- role can touch, and it can only INSERT into it.
-- Idempotent: safe to run more than once.
-- =====================================================================================

-- ------------------------------------------------------------------ helpers
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ------------------------------------------------------------------ 1. demo_requests (public lead capture)
create table if not exists public.demo_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  work_email text not null check (work_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(work_email) <= 254),
  company_name text not null check (char_length(company_name) between 2 and 160),
  business_type text not null check (business_type in ('Solar Distributor', 'C&I Energy Manager', 'EPC / Installer', 'Utility / Microgrid')),
  monthly_volume_mw text not null check (char_length(monthly_volume_mw) <= 40),
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 2. solar_accounts (Customer 360)
create table if not exists public.solar_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_name text not null check (char_length(account_name) between 1 and 160),
  account_type text not null check (account_type in ('EPC Installer', 'Commercial Facility', 'Regional Distributor')),
  contact_name text,
  contact_phone text,
  credit_limit numeric(14, 2) not null default 0 check (credit_limit >= 0),
  credit_used numeric(14, 2) not null default 0 check (credit_used >= 0),
  active_capacity_kw numeric(12, 2) not null default 0 check (active_capacity_kw >= 0),
  region text,
  created_at timestamptz not null default now()
);
create index if not exists solar_accounts_user_idx on public.solar_accounts (user_id, account_name);

-- ------------------------------------------------------------------ 3. deals (pipeline)
create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid references public.solar_accounts (id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  project_type text not null check (project_type in ('Bulk Equipment Order', 'C&I Solar + Storage', 'PPA / Microgrid', 'O&M Contract')),
  system_size_kw numeric(12, 2) not null default 0 check (system_size_kw >= 0),
  amount numeric(14, 2) not null default 0 check (amount >= 0),
  stage text not null default 'Site Survey & Audit'
    check (stage in ('Site Survey & Audit', 'Engineering & Quote', 'Permitting & Interconnection', 'Equipment Allocation', 'Commissioned / Won')),
  ai_win_probability int not null default 20 check (ai_win_probability between 0 and 100),
  price_per_watt numeric(8, 3),
  created_at timestamptz not null default now()
);
create index if not exists deals_user_idx on public.deals (user_id, stage);
create index if not exists deals_account_idx on public.deals (account_id);

-- ------------------------------------------------------------------ 4. solar_inventory (warehouse ERP)
create table if not exists public.solar_inventory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sku text not null,
  product_name text not null,
  category text not null check (category in ('Solar Panels', 'Hybrid Inverters', 'LFP Battery Storage', 'Racking & BOS')),
  wattage_or_capacity text,
  warehouse_location text,
  stock_units int not null default 0 check (stock_units >= 0),
  reserved_units int not null default 0 check (reserved_units >= 0),
  unit_wholesale_price numeric(12, 2) not null default 0 check (unit_wholesale_price >= 0),
  units_per_pallet int not null default 1 check (units_per_pallet >= 1),
  reorder_point int not null default 0 check (reorder_point >= 0),
  constraint solar_inventory_reserved_le_stock check (reserved_units <= stock_units),
  unique (user_id, sku)
);

-- ------------------------------------------------------------------ 5. energy_sites (fleet telemetry)
create table if not exists public.energy_sites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid references public.solar_accounts (id) on delete set null,
  site_name text not null,
  capacity_kw numeric(12, 2) not null check (capacity_kw > 0),
  live_output_kw numeric(12, 2) not null default 0 check (live_output_kw >= 0),
  battery_soc_percent int not null default 50 check (battery_soc_percent between 0 and 100),
  grid_status text not null default 'Self-Consumption'
    check (grid_status in ('Exporting', 'Self-Consumption', 'Peak Shaving', 'Inverter Fault')),
  fault_code text,
  inverter_sku text,
  last_ping timestamptz not null default now()
);
create index if not exists energy_sites_user_idx on public.energy_sites (user_id, grid_status);

-- ------------------------------------------------------------------ 6. voice_calls (contact center log)
create table if not exists public.voice_calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  call_sid text not null default ('CA' || replace(gen_random_uuid()::text, '-', '')),
  caller_name text,
  caller_phone text,
  account_name text,
  direction text not null check (direction in ('Inbound', 'Outbound', 'AI Voice Triage')),
  queue_name text check (queue_name in ('Wholesale Orders', 'Inverter & Battery Tech Support', 'Net Metering & Permitting', 'Warranty & RMA')),
  duration_seconds int not null default 0 check (duration_seconds >= 0),
  sentiment text check (sentiment in ('Positive', 'Neutral', 'Frustrated')),
  disposition text check (disposition in ('Order Placed', 'RMA Issued', 'Field Tech Dispatched', 'Callback Scheduled', 'Resolved')),
  transcript_json jsonb not null default '[]'::jsonb,
  ai_summary text,
  created_at timestamptz not null default now()
);
create index if not exists voice_calls_user_idx on public.voice_calls (user_id, created_at desc);

-- ------------------------------------------------------------------ 7. tickets (service desk & RMA)
create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ticket_number text not null default ('SG-' || lpad((floor(random() * 90000) + 10000)::int::text, 5, '0')),
  account_name text,
  subject text not null check (char_length(subject) between 1 and 300),
  equipment_sku text,
  channel text not null check (channel in ('Voice', 'WhatsApp', 'Installer Portal', 'Email')),
  priority text not null default 'Medium' check (priority in ('Low', 'Medium', 'High', 'Critical')),
  status text not null default 'Open' check (status in ('Open', 'AI Triaged', 'RMA Approved', 'Tech Dispatched', 'Resolved')),
  ai_suggested_reply text,
  last_reply text,
  created_at timestamptz not null default now()
);
create index if not exists tickets_user_idx on public.tickets (user_id, status, created_at desc);

-- ------------------------------------------------------------------ 8. invoices (milestone billing)
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  invoice_number text not null default ('INV-' || to_char(now(), 'YYYY') || '-' || lpad((floor(random() * 9000) + 1000)::int::text, 4, '0')),
  account_name text,
  deal_id uuid references public.deals (id) on delete set null,
  billing_milestone text not null check (billing_milestone in ('Equipment Deposit', 'Warehouse Dispatch', 'PTO Commissioning', 'O&M Retainer')),
  amount numeric(14, 2) not null check (amount > 0),
  status text not null default 'Draft' check (status in ('Draft', 'Sent', 'Paid', 'Overdue')),
  due_date date not null default (current_date + 30),
  created_at timestamptz not null default now()
);
create index if not exists invoices_user_idx on public.invoices (user_id, status, due_date);

-- ------------------------------------------------------------------ 9a. call_queues (IVR skills-based routing)
create table if not exists public.call_queues (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  queue_name text not null check (queue_name in ('Wholesale Orders', 'Inverter & Battery Tech Support', 'Net Metering & Permitting', 'Warranty & RMA')),
  ivr_digit int not null check (ivr_digit between 0 and 9),
  ivr_prompt text not null,
  skills text[] not null default '{}',
  sla_target_seconds int not null default 30 check (sla_target_seconds between 5 and 600),
  sla_target_percent int not null default 80 check (sla_target_percent between 50 and 100),
  waiting_calls int not null default 0 check (waiting_calls >= 0),
  longest_wait_seconds int not null default 0 check (longest_wait_seconds >= 0),
  service_level_percent int not null default 90 check (service_level_percent between 0 and 100),
  ai_deflection_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (user_id, queue_name)
);

-- ------------------------------------------------------------------ 9b. dialer_campaigns (outbound power dialer)
create table if not exists public.dialer_campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  campaign_name text not null check (char_length(campaign_name) between 1 and 160),
  target_segment text not null,
  status text not null default 'Draft' check (status in ('Draft', 'Running', 'Paused', 'Completed')),
  total_leads int not null default 0 check (total_leads >= 0),
  dialed int not null default 0 check (dialed >= 0),
  connected int not null default 0 check (connected >= 0),
  voicemail_drops int not null default 0 check (voicemail_drops >= 0),
  meetings_booked int not null default 0 check (meetings_booked >= 0),
  voicemail_script text not null default '',
  caller_id text,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 9c. agent_roster (human + AI presence wallboard)
create table if not exists public.agent_roster (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  agent_name text not null,
  agent_type text not null default 'Human' check (agent_type in ('Human', 'AI Voice')),
  is_self boolean not null default false,
  skills text[] not null default '{}',
  presence text not null default 'Available' check (presence in ('Available', 'On Call', 'After-Call Work', 'Break', 'Offline')),
  current_caller text,
  current_queue text,
  status_since timestamptz not null default now(),
  calls_handled_today int not null default 0 check (calls_handled_today >= 0),
  avg_handle_seconds int not null default 0 check (avg_handle_seconds >= 0),
  monitor_mode text check (monitor_mode in ('Listen', 'Whisper', 'Barge-In'))
);
create unique index if not exists agent_roster_one_self on public.agent_roster (user_id) where is_self;

-- ------------------------------------------------------------------ 9d. kb_articles (inverter troubleshooting)
create table if not exists public.kb_articles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  error_code text not null,
  title text not null,
  equipment_category text not null check (equipment_category in ('Solar Panels', 'Hybrid Inverters', 'LFP Battery Storage', 'Racking & BOS')),
  applies_to_sku text,
  symptoms text not null,
  resolution_steps text[] not null default '{}',
  recommended_action text not null check (recommended_action in ('Remote Reset', 'Issue Instant RMA', 'Reserve Warehouse Stock', 'Dispatch Field Tech')),
  created_at timestamptz not null default now(),
  unique (user_id, error_code)
);

-- ------------------------------------------------------------------ 9e. workflow_automations (cross-app flow builder)
create table if not exists public.workflow_automations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  trigger_event text not null check (trigger_event in (
    'energy_site.inverter_fault', 'ticket.critical_created', 'call.frustrated_sentiment', 'inventory.low_stock', 'invoice.overdue')),
  actions text[] not null check (cardinality(actions) between 1 and 6),
  is_active boolean not null default true,
  run_count int not null default 0,
  last_run_at timestamptz,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ notifications (automation + system alerts)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'info' check (kind in ('info', 'success', 'warning', 'critical')),
  title text not null,
  body text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

drop trigger if exists call_queues_touch on public.call_queues;
create trigger call_queues_touch before update on public.call_queues for each row execute function public.touch_updated_at();

-- =====================================================================================
-- Row Level Security
-- =====================================================================================
alter table public.demo_requests enable row level security;
drop policy if exists "Anyone can request a demo" on public.demo_requests;
create policy "Anyone can request a demo" on public.demo_requests
  for insert to anon, authenticated with check (true);
-- No select/update/delete policies: submissions are readable only with the service role.

do $$
declare t text;
begin
  foreach t in array array['solar_accounts', 'deals', 'solar_inventory', 'energy_sites', 'voice_calls', 'tickets', 'invoices',
                           'call_queues', 'dialer_campaigns', 'agent_roster', 'kb_articles', 'workflow_automations', 'notifications']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "Owner full access" on public.%I', t);
    execute format(
      'create policy "Owner full access" on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- A deal may only point at an account the same user owns (RLS hides others, the FK alone would not).
create or replace function public.deals_check_account() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.account_id is not null and not exists (
    select 1 from public.solar_accounts a where a.id = new.account_id and a.user_id = new.user_id) then
    raise exception 'Account not found' using errcode = '23503';
  end if;
  return new;
end $$;
drop trigger if exists deals_account_owner on public.deals;
create trigger deals_account_owner before insert or update of account_id on public.deals
  for each row execute function public.deals_check_account();

-- =====================================================================================
-- Onboarding seed: every new signup gets a realistic sample workspace
-- =====================================================================================
create or replace function public.seed_solisgrid_workspace(p_user uuid, p_agent_name text default 'You')
returns void language plpgsql security definer set search_path = public as $$
declare
  a1 uuid := gen_random_uuid(); a2 uuid := gen_random_uuid(); a3 uuid := gen_random_uuid(); a4 uuid := gen_random_uuid();
  a5 uuid := gen_random_uuid(); a6 uuid := gen_random_uuid(); a7 uuid := gen_random_uuid(); a8 uuid := gen_random_uuid();
  d1 uuid := gen_random_uuid(); d4 uuid := gen_random_uuid();
begin
  insert into public.solar_accounts (id, user_id, account_name, account_type, contact_name, contact_phone, credit_limit, credit_used, active_capacity_kw, region, created_at) values
    (a1, p_user, 'Sunbelt Solar Installers',  'EPC Installer',        'Marcus Reyes',   '+1 (602) 555-0142', 250000, 182400, 4200,  'Southwest',     now() - interval '410 days'),
    (a2, p_user, 'Harborview Cold Storage',   'Commercial Facility',  'Dana Whitfield', '+1 (510) 555-0187', 120000,  38500, 1850,  'West Coast',    now() - interval '220 days'),
    (a3, p_user, 'Prairie Grid Distributors', 'Regional Distributor', 'Tom Lindqvist',  '+1 (316) 555-0119', 600000, 412000, 12600, 'Midwest',       now() - interval '640 days'),
    (a4, p_user, 'Coastal Current EPC',       'EPC Installer',        'Aisha Bello',    '+1 (843) 555-0164', 180000, 171300, 2900,  'Southeast',     now() - interval '300 days'),
    (a5, p_user, 'Meridian Logistics Park',   'Commercial Facility',  'Priya Raman',    '+1 (972) 555-0133', 300000,  96000, 3400,  'Texas',         now() - interval '150 days'),
    (a6, p_user, 'Northstar Microgrid Co-op', 'Commercial Facility',  'Erik Haugen',    '+1 (612) 555-0171', 220000,  54000, 2600,  'Upper Midwest', now() - interval '95 days'),
    (a7, p_user, 'Desert Bloom Renewables',   'EPC Installer',        'Luis Ortega',    '+1 (505) 555-0128', 150000,  67200, 1700,  'Southwest',     now() - interval '510 days'),
    (a8, p_user, 'Granite State Foods',       'Commercial Facility',  'Rachel Nguyen',  '+1 (603) 555-0190',  90000,  12000, 980,   'Northeast',     now() - interval '60 days');

  insert into public.deals (id, user_id, account_id, title, project_type, system_size_kw, amount, stage, ai_win_probability, price_per_watt, created_at) values
    (d1, p_user, a1, 'Q1 module restock: 18 pallets TOPCon 580 W', 'Bulk Equipment Order', 324, 171720, 'Equipment Allocation', 86, 0.53, now() - interval '18 days'),
    (gen_random_uuid(), p_user, a2, 'Harborview 1.2 MW rooftop + 2 MWh LFP', 'C&I Solar + Storage', 1200, 1584000, 'Engineering & Quote', 58, 1.32, now() - interval '34 days'),
    (gen_random_uuid(), p_user, a3, 'Prairie Grid annual inverter allocation', 'Bulk Equipment Order', 2750, 467500, 'Permitting & Interconnection', 64, 0.17, now() - interval '41 days'),
    (d4, p_user, a4, 'Coastal Current residential BOS bundle', 'Bulk Equipment Order', 410, 98400, 'Engineering & Quote', 47, 0.24, now() - interval '9 days'),
    (gen_random_uuid(), p_user, a5, 'Meridian peak-shaving storage retrofit', 'C&I Solar + Storage', 850, 1105000, 'Site Survey & Audit', 31, 1.30, now() - interval '6 days'),
    (gen_random_uuid(), p_user, a6, 'Northstar community microgrid PPA', 'PPA / Microgrid', 2400, 2880000, 'Permitting & Interconnection', 52, 1.20, now() - interval '77 days'),
    (gen_random_uuid(), p_user, a7, 'Desert Bloom hybrid inverter program', 'Bulk Equipment Order', 640, 108800, 'Commissioned / Won', 100, 0.17, now() - interval '120 days'),
    (gen_random_uuid(), p_user, a8, 'Granite State 5-year O&M contract', 'O&M Contract', 980, 147000, 'Site Survey & Audit', 38, 0.15, now() - interval '3 days'),
    (gen_random_uuid(), p_user, a2, 'Harborview O&M retainer renewal', 'O&M Contract', 1850, 64750, 'Commissioned / Won', 100, 0.035, now() - interval '200 days'),
    (gen_random_uuid(), p_user, a3, 'Prairie Grid racking & BOS frame contract', 'Bulk Equipment Order', 1500, 135000, 'Equipment Allocation', 79, 0.09, now() - interval '22 days');

  insert into public.solar_inventory (user_id, sku, product_name, category, wattage_or_capacity, warehouse_location, stock_units, reserved_units, unit_wholesale_price, units_per_pallet, reorder_point) values
    (p_user, 'SG-PNL-450MH',  'Mono PERC Half-Cut Module',            'Solar Panels',        '450 W',      'PHX-A12-03', 4216, 1302, 0.24 * 450, 31, 1200),
    (p_user, 'SG-PNL-580TB',  'Bifacial TOPCon Module',               'Solar Panels',        '580 W',      'PHX-A14-01', 2604,  558, 0.29 * 580, 31,  900),
    (p_user, 'SG-PNL-410BB',  'All-Black Residential Module',         'Solar Panels',        '410 W',      'DAL-B02-07',  868,  620, 0.31 * 410, 31,  600),
    (p_user, 'SG-INV-11.4H',  'Split-Phase Hybrid Inverter',          'Hybrid Inverters',    '11.4 kW',    'DAL-C05-02',  148,   61, 2180, 4, 60),
    (p_user, 'SG-INV-50T3',   'Three-Phase C&I Hybrid Inverter',      'Hybrid Inverters',    '50 kW',      'PHX-C01-04',   36,   14, 6950, 2, 12),
    (p_user, 'SG-INV-125T3',  'Three-Phase String Inverter',          'Hybrid Inverters',    '125 kW',     'PHX-C01-06',   11,    8, 11800, 1, 6),
    (p_user, 'SG-BAT-14.3R',  'LFP Rack Battery Module',              'LFP Battery Storage', '14.3 kWh',   'DAL-D01-01',  212,   88, 4350, 6, 80),
    (p_user, 'SG-BAT-215C',   'C&I LFP Storage Cabinet',              'LFP Battery Storage', '215 kWh',    'PHX-D03-02',   14,    9, 52800, 1, 6),
    (p_user, 'SG-BOS-RL10',   'Rail-Less Roof Mount Kit (10 modules)','Racking & BOS',       '10 modules', 'DAL-E04-11',  740,  210, 386, 24, 200),
    (p_user, 'SG-BOS-BALFR',  'Ballasted Flat-Roof Racking (per kW)', 'Racking & BOS',       '1 kW',       'PHX-E07-02', 3900,  950, 92, 100, 1000),
    (p_user, 'SG-BOS-RSD2',   'Rapid Shutdown Module Pair',           'Racking & BOS',       '2 modules',  'DAL-E02-05', 1680,  402, 74, 120, 500),
    (p_user, 'SG-BOS-CMB6',   'DC Combiner Box, 6-String',            'Racking & BOS',       '6 strings',  'PHX-E01-09',   92,   31, 615, 8, 40);

  insert into public.energy_sites (user_id, account_id, site_name, capacity_kw, live_output_kw, battery_soc_percent, grid_status, fault_code, inverter_sku, last_ping) values
    (p_user, a2, 'Harborview Cold Storage: Oakland DC',  1850, 1312, 78, 'Exporting',        null,    'SG-INV-125T3', now() - interval '6 seconds'),
    (p_user, a5, 'Meridian Logistics: Building C',       1400,    0, 41, 'Inverter Fault',   'F-217', 'SG-INV-50T3',  now() - interval '4 minutes'),
    (p_user, a5, 'Meridian Logistics: Building A',       2000, 1488, 66, 'Peak Shaving',     null,    'SG-INV-125T3', now() - interval '9 seconds'),
    (p_user, a6, 'Northstar Co-op: Feeder 3 Microgrid',  2600, 1704, 92, 'Self-Consumption', null,    'SG-INV-125T3', now() - interval '3 seconds'),
    (p_user, a8, 'Granite State Foods: Packing Plant',    980,  611, 55, 'Self-Consumption', null,    'SG-INV-50T3',  now() - interval '12 seconds'),
    (p_user, a1, 'Sunbelt Fleet: Mesa Retail Center',     720,  498, 83, 'Exporting',        null,    'SG-INV-50T3',  now() - interval '5 seconds'),
    (p_user, a7, 'Desert Bloom: Las Cruces Clinic',       410,    0, 12, 'Inverter Fault',   'E-041', 'SG-INV-11.4H', now() - interval '11 minutes'),
    (p_user, a2, 'Harborview: Fremont Annex',             640,  402, 71, 'Peak Shaving',     null,    'SG-INV-50T3',  now() - interval '7 seconds');

  insert into public.kb_articles (user_id, error_code, title, equipment_category, applies_to_sku, symptoms, resolution_steps, recommended_action) values
    (p_user, 'F-217', 'DC insulation resistance low (ISO fault)', 'Hybrid Inverters', 'SG-INV-50T3',
      'Inverter trips at sunrise, refuses to reconnect; ISO reading under 1 MΩ, usually after rain.',
      array['Read ISO value from inverter event log', 'Isolate strings one at a time to find the leaking string', 'Inspect MC4 connectors and rooftop junction boxes for water ingress', 'If ISO stays under 1 MΩ with all strings open, the inverter DC stage has failed'],
      'Dispatch Field Tech'),
    (p_user, 'E-041', 'Battery BMS communication lost', 'LFP Battery Storage', 'SG-BAT-14.3R',
      'Inverter shows battery offline, SoC frozen, charging stops; CAN link LED dark.',
      array['Power-cycle the battery stack using the documented black-start sequence', 'Check CAN cable termination resistor (120 Ω) at the last module', 'Confirm BMS firmware matches inverter compatibility list', 'Swap the BMS master module if the link does not return'],
      'Remote Reset'),
    (p_user, 'F-108', 'Grid over-voltage disconnect', 'Hybrid Inverters', 'SG-INV-11.4H',
      'Repeated disconnects at midday export peak; grid voltage above 1.10 pu in log.',
      array['Confirm voltage at point of interconnection with a meter', 'Enable volt-var curve per utility interconnection profile', 'Request a utility transformer tap check if voltage stays high'],
      'Remote Reset'),
    (p_user, 'W-302', 'Over-temperature derate, cooling fan failure', 'Hybrid Inverters', 'SG-INV-125T3',
      'Output capped near 60% in afternoon heat; fan RPM reads zero.',
      array['Check fan RPM telemetry and heatsink temperature', 'Clear debris from intake filters', 'Ship replacement fan assembly from stock if RPM is zero'],
      'Reserve Warehouse Stock'),
    (p_user, 'E-115', 'DC arc fault detected', 'Racking & BOS', 'SG-BOS-RSD2',
      'Inverter latched off with arc-fault flag; burnt smell reported near array.',
      array['Do not reset remotely: arc faults require on-site inspection', 'Open rapid shutdown and isolate the array', 'Inspect connectors and rapid shutdown pairs for heat damage'],
      'Dispatch Field Tech'),
    (p_user, 'F-260', 'Grid relay self-test failure', 'Hybrid Inverters', 'SG-INV-11.4H',
      'Inverter fails relay check on every start; no export at all.',
      array['Retry relay self-test twice after a full power cycle', 'If the self-test still fails, the relay board is faulty: replace the unit under warranty'],
      'Issue Instant RMA');

  insert into public.tickets (user_id, ticket_number, account_name, subject, equipment_sku, channel, priority, status, ai_suggested_reply, created_at) values
    (p_user, 'SG-10421', 'Meridian Logistics Park', 'Building C inverter offline since sunrise (F-217)', 'SG-INV-50T3', 'Voice', 'Critical', 'AI Triaged',
      'Hi Priya, our telemetry confirms an F-217 insulation fault on Building C. A certified O&M technician can be on site within 4 hours to isolate the leaking string. Shall I confirm the dispatch?', now() - interval '38 minutes'),
    (p_user, 'SG-10418', 'Desert Bloom Renewables', 'Clinic battery shows offline, SoC frozen at 12%', 'SG-BAT-14.3R', 'WhatsApp', 'High', 'Open',
      'Hi Luis, this matches an E-041 BMS communication loss. Please try the black-start power cycle (steps attached). If the CAN link stays dark we will ship a replacement BMS master module today.', now() - interval '2 hours'),
    (p_user, 'SG-10415', 'Sunbelt Solar Installers', 'Need 6 pallets of 450 W modules moved up to Friday', 'SG-PNL-450MH', 'Installer Portal', 'Medium', 'Open',
      'Hi Marcus, 6 pallets (186 modules) are available in Phoenix bay A12. I can reserve them now and book Friday dispatch; this keeps you within your credit limit.', now() - interval '5 hours'),
    (p_user, 'SG-10409', 'Coastal Current EPC', 'Relay self-test failure on two 11.4 kW units', 'SG-INV-11.4H', 'Email', 'High', 'RMA Approved',
      'Hi Aisha, both serials validated under warranty. Replacement units are reserved and ship today; prepaid return labels are attached.', now() - interval '1 day'),
    (p_user, 'SG-10402', 'Harborview Cold Storage', 'Net metering application status for Fremont Annex', null, 'Email', 'Low', 'Resolved',
      'Hi Dana, the utility approved the NEM application on the 14th; PTO is scheduled for next week.', now() - interval '3 days'),
    (p_user, 'SG-10398', 'Granite State Foods', 'Inverter derating every afternoon', 'SG-INV-50T3', 'Voice', 'Medium', 'Tech Dispatched',
      'Hi Rachel, this looks like a W-302 fan failure. A technician is scheduled for tomorrow 9 to 11 am with a replacement fan assembly.', now() - interval '2 days'),
    (p_user, 'SG-10391', 'Prairie Grid Distributors', 'Credit limit increase request for Q1 allocation', null, 'Email', 'Medium', 'Open',
      'Hi Tom, finance can review a limit increase to $750,000 with your latest financials; current exposure is $412,000.', now() - interval '6 hours'),
    (p_user, 'SG-10388', 'Northstar Microgrid Co-op', 'Interconnection study documents for Feeder 3', null, 'Installer Portal', 'Low', 'AI Triaged',
      'Hi Erik, the interconnection study and single-line diagram are in the project document vault. The utility comment period closes on the 22nd.', now() - interval '1 day');

  insert into public.invoices (user_id, invoice_number, account_name, deal_id, billing_milestone, amount, status, due_date, created_at) values
    (p_user, 'INV-2026-0412', 'Sunbelt Solar Installers',  d1,   'Equipment Deposit',  51516,   'Paid',    current_date - 20, now() - interval '50 days'),
    (p_user, 'INV-2026-0431', 'Sunbelt Solar Installers',  d1,   'Warehouse Dispatch', 85860,   'Sent',    current_date + 12, now() - interval '18 days'),
    (p_user, 'INV-2026-0398', 'Prairie Grid Distributors', null, 'Warehouse Dispatch', 140250,  'Overdue', current_date - 9,  now() - interval '39 days'),
    (p_user, 'INV-2026-0440', 'Harborview Cold Storage',   null, 'O&M Retainer',       5395.83, 'Sent',    current_date + 21, now() - interval '9 days'),
    (p_user, 'INV-2026-0386', 'Desert Bloom Renewables',   null, 'PTO Commissioning',  32640,   'Paid',    current_date - 45, now() - interval '75 days'),
    (p_user, 'INV-2026-0445', 'Coastal Current EPC',       d4,   'Equipment Deposit',  29520,   'Draft',   current_date + 30, now() - interval '1 day'),
    (p_user, 'INV-2026-0402', 'Meridian Logistics Park',   null, 'O&M Retainer',       8900,    'Overdue', current_date - 3,  now() - interval '33 days'),
    (p_user, 'INV-2026-0437', 'Northstar Microgrid Co-op', null, 'Equipment Deposit',  144000,  'Sent',    current_date + 6,  now() - interval '24 days'),
    (p_user, 'INV-2026-0421', 'Granite State Foods',       null, 'O&M Retainer',       2450,    'Paid',    current_date - 12, now() - interval '42 days');

  insert into public.voice_calls (user_id, caller_name, caller_phone, account_name, direction, queue_name, duration_seconds, sentiment, disposition, transcript_json, ai_summary, created_at) values
    (p_user, 'Priya Raman', '+1 (972) 555-0133', 'Meridian Logistics Park', 'AI Voice Triage', 'Inverter & Battery Tech Support', 214, 'Frustrated', 'Field Tech Dispatched',
      '[{"speaker":"AI","text":"SolisGrid support. I can see Building C reported an F-217 fault at 6:52 am. Is the inverter display showing an insulation warning?","t":0},
        {"speaker":"Caller","text":"Yes, ISO fault, and it will not come back on. We are losing the whole morning peak.","t":9},
        {"speaker":"AI","text":"Understood. F-217 after overnight rain is usually a wet string connector. I have opened a critical ticket and a certified technician can be on site within four hours.","t":21},
        {"speaker":"Caller","text":"Please do. Four hours is fine if it gets fixed today.","t":37}]'::jsonb,
      'AI triaged F-217 insulation fault at Meridian Building C; critical ticket SG-10421 opened and field technician dispatched with 4-hour ETA.', now() - interval '41 minutes'),
    (p_user, 'Marcus Reyes', '+1 (602) 555-0142', 'Sunbelt Solar Installers', 'Inbound', 'Wholesale Orders', 386, 'Positive', 'Order Placed',
      '[{"speaker":"Caller","text":"I need eighteen pallets of the 580 watt TOPCon for a Q1 push.","t":0},
        {"speaker":"Agent","text":"Eighteen pallets is 558 modules, about 324 kW. You have $67,600 open credit, so I will take a 30% deposit on this one.","t":14},
        {"speaker":"Caller","text":"Works for us. Ship to Mesa.","t":40}]'::jsonb,
      'Sunbelt ordered 18 pallets (558 modules, 324 kW) of SG-PNL-580TB; 30% equipment deposit invoiced; ship to Mesa yard.', now() - interval '18 days'),
    (p_user, 'Aisha Bello', '+1 (843) 555-0164', 'Coastal Current EPC', 'Inbound', 'Warranty & RMA', 271, 'Neutral', 'RMA Issued',
      '[{"speaker":"Caller","text":"Two of the 11.4 kW hybrids fail the relay self-test every morning.","t":0},
        {"speaker":"Agent","text":"That is F-260. Both serials are in warranty, so I am issuing an instant RMA and reserving two replacements.","t":18}]'::jsonb,
      'F-260 relay self-test failure on two SG-INV-11.4H units; RMA approved and two replacements reserved from Dallas.', now() - interval '1 day'),
    (p_user, 'Rachel Nguyen', '+1 (603) 555-0190', 'Granite State Foods', 'Inbound', 'Inverter & Battery Tech Support', 498, 'Frustrated', 'Field Tech Dispatched',
      '[{"speaker":"Caller","text":"Output drops to about sixty percent every afternoon.","t":0},
        {"speaker":"Agent","text":"Telemetry shows fan RPM at zero, which is a W-302 derate. I am booking a technician with a replacement fan.","t":22}]'::jsonb,
      'W-302 over-temperature derate at Granite State packing plant; fan assembly reserved and technician scheduled.', now() - interval '2 days'),
    (p_user, 'Dana Whitfield', '+1 (510) 555-0187', 'Harborview Cold Storage', 'Inbound', 'Net Metering & Permitting', 192, 'Positive', 'Resolved',
      '[{"speaker":"Caller","text":"Any news on the Fremont net metering approval?","t":0},
        {"speaker":"Agent","text":"Approved on the 14th, PTO is booked for next week.","t":11}]'::jsonb,
      'Confirmed NEM approval and PTO date for Harborview Fremont Annex.', now() - interval '3 days'),
    (p_user, 'Tom Lindqvist', '+1 (316) 555-0119', 'Prairie Grid Distributors', 'Outbound', 'Wholesale Orders', 344, 'Neutral', 'Callback Scheduled',
      '[{"speaker":"Agent","text":"Calling about the overdue dispatch invoice and your Q1 inverter allocation.","t":0},
        {"speaker":"Caller","text":"Finance releases payment Thursday. Call me Friday about the allocation.","t":15}]'::jsonb,
      'Prairie Grid committed to pay INV-2026-0398 Thursday; callback set for Friday on Q1 inverter allocation.', now() - interval '4 hours'),
    (p_user, 'Luis Ortega', '+1 (505) 555-0128', 'Desert Bloom Renewables', 'AI Voice Triage', 'Inverter & Battery Tech Support', 156, 'Neutral', 'Callback Scheduled',
      '[{"speaker":"AI","text":"The clinic battery lost BMS communication at 9:14. Can you reach the battery room to try a black-start?","t":0},
        {"speaker":"Caller","text":"Not until this afternoon. Call me back at two.","t":12}]'::jsonb,
      'E-041 BMS comm loss at Las Cruces clinic; customer will attempt black-start, AI callback scheduled 2 pm.', now() - interval '2 hours'),
    (p_user, 'Erik Haugen', '+1 (612) 555-0171', 'Northstar Microgrid Co-op', 'Inbound', 'Net Metering & Permitting', 233, 'Positive', 'Resolved',
      '[{"speaker":"Caller","text":"Where do I find the Feeder 3 interconnection study?","t":0},
        {"speaker":"Agent","text":"It is in your project document vault, along with the single-line diagram.","t":9}]'::jsonb,
      'Pointed Northstar to the Feeder 3 interconnection study in the document vault.', now() - interval '1 day');

  insert into public.call_queues (user_id, queue_name, ivr_digit, ivr_prompt, skills, sla_target_seconds, sla_target_percent, waiting_calls, longest_wait_seconds, service_level_percent, ai_deflection_enabled) values
    (p_user, 'Wholesale Orders', 1, 'For wholesale orders, quotes and stock availability, press 1.', array['CPQ', 'Credit', 'Logistics'], 20, 85, 1, 14, 91, false),
    (p_user, 'Inverter & Battery Tech Support', 2, 'For inverter or battery faults, press 2. Have your error code ready.', array['Inverters', 'LFP Storage', 'Error Codes'], 30, 80, 1, 22, 84, true),
    (p_user, 'Net Metering & Permitting', 3, 'For net metering, permitting and interconnection, press 3.', array['Permitting', 'Utility Interconnection'], 60, 80, 0, 0, 96, true),
    (p_user, 'Warranty & RMA', 4, 'For warranty claims and returns, press 4. Please have the serial number ready.', array['Warranty', 'RMA', 'Serial Validation'], 45, 80, 0, 0, 93, true);

  insert into public.agent_roster (user_id, agent_name, agent_type, is_self, skills, presence, current_caller, current_queue, status_since, calls_handled_today, avg_handle_seconds) values
    (p_user, coalesce(nullif(p_agent_name, ''), 'You'), 'Human', true, array['CPQ', 'Inverters', 'Warranty'], 'Available', null, null, now(), 6, 312),
    (p_user, 'Jordan Ellis',  'Human', false, array['CPQ', 'Credit', 'Logistics'], 'On Call', 'Marcus Reyes', 'Wholesale Orders', now() - interval '3 minutes 12 seconds', 14, 286),
    (p_user, 'Camila Torres', 'Human', false, array['Inverters', 'LFP Storage', 'Error Codes'], 'On Call', 'Rachel Nguyen', 'Inverter & Battery Tech Support', now() - interval '7 minutes 40 seconds', 11, 455),
    (p_user, 'Noah Brennan',  'Human', false, array['Permitting', 'Utility Interconnection'], 'After-Call Work', null, null, now() - interval '50 seconds', 9, 371),
    (p_user, 'Hana Sato',     'Human', false, array['Warranty', 'RMA', 'Serial Validation'], 'Available', null, null, now() - interval '4 minutes', 12, 298),
    (p_user, 'Owen Price',    'Human', false, array['CPQ', 'Logistics'], 'Break', null, null, now() - interval '9 minutes', 8, 340),
    (p_user, 'Helios Voice AI · Tier 1', 'AI Voice', false, array['Error Codes', 'Inverters', 'LFP Storage'], 'On Call', 'Building C site manager', 'Inverter & Battery Tech Support', now() - interval '1 minute 5 seconds', 63, 188),
    (p_user, 'Helios Voice AI · Orders', 'AI Voice', false, array['CPQ', 'Logistics'], 'Available', null, null, now() - interval '30 seconds', 41, 141);

  insert into public.dialer_campaigns (user_id, campaign_name, target_segment, status, total_leads, dialed, connected, voicemail_drops, meetings_booked, voicemail_script, caller_id) values
    (p_user, 'Texas cold-storage roofs over 200,000 sq ft', 'C&I: refrigerated warehouses', 'Running', 420, 188, 61, 74, 9,
      'Hi, this is SolisGrid One. Refrigerated warehouses in Texas are cutting demand charges 20 to 30 percent with rooftop solar and LFP peak shaving. We have a no-cost energy audit slot this month; call us back at 214-555-0100.', '+1 (214) 555-0100'),
    (p_user, 'Midwest manufacturers with demand charges above $18/kW', 'C&I: manufacturing', 'Paused', 260, 97, 30, 41, 4,
      'Hi, SolisGrid One here. Manufacturers on your utility tariff are using battery peak shaving to cut $18 per kW demand charges. Reply or call 316-555-0100 for a free interval-data analysis.', '+1 (316) 555-0100'),
    (p_user, 'Northeast food processors: storage retrofit', 'C&I: food & beverage', 'Draft', 180, 0, 0, 0, 0,
      'Hi, this is SolisGrid One. Food processors in New England are pairing storage with existing solar to ride through outages. We would love to share a 10-minute case study; call 603-555-0100.', '+1 (603) 555-0100');

  insert into public.workflow_automations (user_id, name, trigger_event, actions, is_active, run_count, last_run_at) values
    (p_user, 'Inverter fault: ticket, replacement stock and site alert', 'energy_site.inverter_fault',
      array['create_critical_ticket', 'reserve_replacement_sku', 'notify_site_manager'], true, 7, now() - interval '41 minutes'),
    (p_user, 'Frustrated caller: supervisor escalation', 'call.frustrated_sentiment', array['escalate_to_supervisor'], true, 12, now() - interval '2 days'),
    (p_user, 'Low stock: alert purchasing', 'inventory.low_stock', array['notify_purchasing'], true, 3, now() - interval '6 days'),
    (p_user, 'Overdue invoice: AI payment reminder call', 'invoice.overdue', array['send_payment_reminder', 'schedule_ai_site_check'], false, 0, null);

  insert into public.notifications (user_id, kind, title, body, created_at) values
    (p_user, 'critical', 'Inverter fault at Meridian Building C', 'F-217 insulation fault. Ticket SG-10421 opened, SG-INV-50T3 replacement reserved, Priya Raman notified.', now() - interval '41 minutes'),
    (p_user, 'warning', 'Invoice INV-2026-0398 is 9 days overdue', 'Prairie Grid Distributors · $140,250', now() - interval '4 hours'),
    (p_user, 'info', 'Dialer: 9 meetings booked', 'Texas cold-storage roofs campaign', now() - interval '1 day');
end $$;

revoke all on function public.seed_solisgrid_workspace(uuid, text) from public, anon, authenticated;

-- Seed on signup.
create or replace function public.handle_new_solisgrid_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.seed_solisgrid_workspace(new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, ''), '@', 1)));
  return new;
end $$;
drop trigger if exists on_auth_user_created_solisgrid on auth.users;
create trigger on_auth_user_created_solisgrid after insert on auth.users
  for each row execute function public.handle_new_solisgrid_user();

-- Let a signed-in user restore their sample workspace.
create or replace function public.reset_my_workspace() returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  agent text;
begin
  if uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select agent_name into agent from public.agent_roster where user_id = uid and is_self;
  delete from public.notifications where user_id = uid;
  delete from public.workflow_automations where user_id = uid;
  delete from public.dialer_campaigns where user_id = uid;
  delete from public.agent_roster where user_id = uid;
  delete from public.call_queues where user_id = uid;
  delete from public.voice_calls where user_id = uid;
  delete from public.invoices where user_id = uid;
  delete from public.tickets where user_id = uid;
  delete from public.kb_articles where user_id = uid;
  delete from public.energy_sites where user_id = uid;
  delete from public.solar_inventory where user_id = uid;
  delete from public.deals where user_id = uid;
  delete from public.solar_accounts where user_id = uid;
  perform public.seed_solisgrid_workspace(uid, agent);
end $$;
revoke all on function public.reset_my_workspace() from public, anon;
grant execute on function public.reset_my_workspace() to authenticated;

-- Stock reservation with a row lock, so two agents can't reserve the same last units.
create or replace function public.reserve_stock(p_sku text, p_qty int) returns public.solar_inventory
language plpgsql security invoker set search_path = public as $$
declare item public.solar_inventory;
begin
  if p_qty = 0 then raise exception 'Quantity must not be zero'; end if;
  select * into item from public.solar_inventory where sku = p_sku and user_id = auth.uid() for update;
  if not found then raise exception 'SKU % not found', p_sku using errcode = 'P0002'; end if;
  if item.reserved_units + p_qty > item.stock_units then
    raise exception 'Only % units of % available', item.stock_units - item.reserved_units, p_sku using errcode = '23514';
  end if;
  if item.reserved_units + p_qty < 0 then
    raise exception 'Only % units of % are reserved', item.reserved_units, p_sku using errcode = '23514';
  end if;
  update public.solar_inventory set reserved_units = reserved_units + p_qty where id = item.id returning * into item;
  return item;
end $$;
revoke all on function public.reserve_stock(text, int) from public, anon;
grant execute on function public.reserve_stock(text, int) to authenticated;

-- =====================================================================================
-- Realtime (Supabase only; skipped when the publication does not exist, e.g. local mode)
-- =====================================================================================
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['energy_sites', 'voice_calls', 'tickets', 'agent_roster', 'call_queues', 'notifications', 'solar_inventory']
    loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

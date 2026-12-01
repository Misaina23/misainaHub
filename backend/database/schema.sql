-- ============================================================================
-- MisainaHUB ERP — PostgreSQL 16 Microservices Database Schema
-- Schemas isolated per bounded context (Microservices Database-per-Schema)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE SCHEMA IF NOT EXISTS auth_svc;
CREATE SCHEMA IF NOT EXISTS hr_svc;
CREATE SCHEMA IF NOT EXISTS sales_svc;
CREATE SCHEMA IF NOT EXISTS inventory_svc;
CREATE SCHEMA IF NOT EXISTS finance_svc;
CREATE SCHEMA IF NOT EXISTS bigdata_svc;
CREATE SCHEMA IF NOT EXISTS docs_svc;
CREATE SCHEMA IF NOT EXISTS entraide_svc;

-- ----------------------------------------------------------------------------
-- 1. AUTH & RBAC SERVICE (auth_svc)
-- ----------------------------------------------------------------------------
CREATE TABLE auth_svc.organizations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(180) NOT NULL,
  structure_type VARCHAR(40) NOT NULL DEFAULT 'PME',
  nif VARCHAR(32) NOT NULL UNIQUE,
  stat VARCHAR(32) NOT NULL UNIQUE,
  plan_tier VARCHAR(24) NOT NULL DEFAULT 'premium' CHECK (plan_tier IN ('gratuit', 'pro', 'premium')),
  enabled_modules TEXT[] NOT NULL DEFAULT ARRAY['hr','sales','inventory','projects','finance','bigdata','documents','entraide'],
  currency CHAR(3) NOT NULL DEFAULT 'MGA',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE auth_svc.roles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES auth_svc.organizations(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, name)
);

CREATE TABLE auth_svc.role_permissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  role_id UUID NOT NULL REFERENCES auth_svc.roles(id) ON DELETE CASCADE,
  resource VARCHAR(64) NOT NULL,
  can_read BOOLEAN NOT NULL DEFAULT FALSE,
  can_create BOOLEAN NOT NULL DEFAULT FALSE,
  can_update BOOLEAN NOT NULL DEFAULT FALSE,
  can_delete BOOLEAN NOT NULL DEFAULT FALSE,
  can_approve BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (role_id, resource)
);

CREATE TABLE auth_svc.users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES auth_svc.organizations(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES auth_svc.roles(id),
  full_name VARCHAR(160) NOT NULL,
  email VARCHAR(180) NOT NULL,
  department VARCHAR(120) NOT NULL DEFAULT 'Opérations',
  password_hash TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'suspended')),
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, email)
);

CREATE TABLE auth_svc.audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES auth_svc.organizations(id) ON DELETE CASCADE,
  actor_name VARCHAR(160) NOT NULL,
  actor_role VARCHAR(64) NOT NULL,
  service_name VARCHAR(64) NOT NULL,
  action VARCHAR(120) NOT NULL,
  resource_ref VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_org_created ON auth_svc.audit_logs(organization_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. HR & MADAGASCAR PAYROLL SERVICE (hr_svc)
-- ----------------------------------------------------------------------------
CREATE TABLE hr_svc.employees (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  matricule VARCHAR(32) NOT NULL UNIQUE,
  full_name VARCHAR(160) NOT NULL,
  department VARCHAR(80) NOT NULL,
  job_title VARCHAR(120) NOT NULL,
  contract_type VARCHAR(40) NOT NULL CHECK (contract_type IN ('CDI', 'CDD', 'Stagiaire', 'Stage', 'Fonctionnaire', 'Agent public (ECD/EFA)', 'Consultant')),
  gross_salary_mga BIGINT NOT NULL CHECK (gross_salary_mga >= 0),
  dependents INTEGER NOT NULL DEFAULT 0 CHECK (dependents >= 0),
  cnaps_number VARCHAR(40),
  ostie_number VARCHAR(40),
  hire_date DATE NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'on_leave', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE hr_svc.payroll_runs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID NOT NULL REFERENCES hr_svc.employees(id) ON DELETE CASCADE,
  period_month CHAR(7) NOT NULL, -- YYYY-MM
  gross_mga BIGINT NOT NULL,
  cnaps_employee_mga BIGINT NOT NULL,
  cnaps_employer_mga BIGINT NOT NULL,
  ostie_employee_mga BIGINT NOT NULL,
  ostie_employer_mga BIGINT NOT NULL,
  fmfp_employer_mga BIGINT NOT NULL,
  irsa_tax_mga BIGINT NOT NULL,
  net_payable_mga BIGINT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'validated' CHECK (status IN ('draft', 'validated', 'paid')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, period_month)
);

CREATE TABLE hr_svc.leave_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID NOT NULL REFERENCES hr_svc.employees(id) ON DELETE CASCADE,
  leave_type VARCHAR(48) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  days_count INTEGER NOT NULL CHECK (days_count > 0),
  reason TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE hr_svc.attendance_rules (
  organization_id UUID PRIMARY KEY,
  schedule_start CHAR(5) NOT NULL DEFAULT '08:00',
  schedule_end CHAR(5) NOT NULL DEFAULT '17:00',
  tolerance_minutes INTEGER NOT NULL DEFAULT 15,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE hr_svc.attendance_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES hr_svc.employees(id) ON DELETE CASCADE,
  event_type VARCHAR(12) NOT NULL CHECK (event_type IN ('entry', 'exit')),
  attendance_date DATE NOT NULL,
  event_time CHAR(5) NOT NULL,
  recorded_by VARCHAR(160) NOT NULL,
  source VARCHAR(32) NOT NULL DEFAULT 'Badge / Matricule',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE hr_svc.attendance_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES hr_svc.employees(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  first_entry CHAR(5),
  last_exit CHAR(5),
  worked_minutes INTEGER NOT NULL DEFAULT 0,
  late_minutes INTEGER NOT NULL DEFAULT 0,
  overtime_minutes INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(24) NOT NULL CHECK (status IN ('present', 'late', 'absent', 'on_leave', 'incomplete')),
  status_label VARCHAR(80) NOT NULL,
  notes TEXT,
  UNIQUE (employee_id, attendance_date)
);

CREATE TABLE hr_svc.hr_contracts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  reference VARCHAR(40) NOT NULL,
  employee_id UUID NOT NULL REFERENCES hr_svc.employees(id) ON DELETE CASCADE,
  contract_type VARCHAR(40) NOT NULL,
  public_equivalent_grade VARCHAR(80),
  start_date DATE NOT NULL,
  end_date DATE,
  trial_period_days INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'Actif',
  renewal_count INTEGER NOT NULL DEFAULT 0,
  termination_reason TEXT,
  termination_date DATE,
  handover_to_employee_id UUID REFERENCES hr_svc.employees(id) ON DELETE SET NULL,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE hr_svc.service_assets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  asset_code VARCHAR(40) NOT NULL,
  name VARCHAR(180) NOT NULL,
  category VARCHAR(48) NOT NULL,
  serial_or_plate VARCHAR(80),
  condition VARCHAR(24) NOT NULL DEFAULT 'Bon',
  return_policy VARCHAR(24) NOT NULL CHECK (return_policy IN ('À rendre', 'Non restituable')),
  status VARCHAR(40) NOT NULL DEFAULT 'Disponible',
  assigned_employee_id UUID REFERENCES hr_svc.employees(id) ON DELETE SET NULL,
  assigned_at DATE,
  returned_at DATE,
  linked_inventory_sku VARCHAR(48),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. SALES, CRM & MOBILE MONEY BILLING SERVICE (sales_svc)
-- ----------------------------------------------------------------------------
CREATE TABLE sales_svc.crm_leads (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  company_name VARCHAR(180) NOT NULL,
  contact_name VARCHAR(140) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  city VARCHAR(80) NOT NULL DEFAULT 'Antananarivo',
  stage VARCHAR(32) NOT NULL CHECK (stage IN ('Prospection', 'Qualification', 'Devis envoyé', 'Négociation', 'Gagné')),
  estimated_value_mga BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sales_svc.invoices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  invoice_number VARCHAR(40) NOT NULL UNIQUE,
  client_name VARCHAR(180) NOT NULL,
  client_nif VARCHAR(32),
  discount_percent NUMERIC(5, 2) DEFAULT 0,
  subtotal_ht_mga BIGINT NOT NULL,
  tva_mga BIGINT NOT NULL,
  total_ttc_mga BIGINT NOT NULL,
  payment_method VARCHAR(32) NOT NULL CHECK (payment_method IN ('MVola', 'Orange Money', 'Airtel Money', 'Virement', 'Espèces')),
  payment_reference VARCHAR(80),
  status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (status IN ('paid', 'pending', 'overdue', 'cancelled')),
  issued_at DATE NOT NULL DEFAULT CURRENT_DATE,
  due_at DATE NOT NULL,
  stock_deducted BOOLEAN NOT NULL DEFAULT FALSE,
  linked_quote_number VARCHAR(40),
  linked_document_ref VARCHAR(48),
  project_name VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sales_svc.quotes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  quote_number VARCHAR(40) NOT NULL UNIQUE,
  client_name VARCHAR(180) NOT NULL,
  client_nif VARCHAR(32),
  discount_percent NUMERIC(5, 2) DEFAULT 0,
  subtotal_ht_mga BIGINT NOT NULL,
  tva_mga BIGINT NOT NULL,
  total_ttc_mga BIGINT NOT NULL,
  valid_until DATE NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'Brouillon',
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  converted_invoice_number VARCHAR(40),
  project_name VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sales_svc.invoice_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id UUID NOT NULL REFERENCES sales_svc.invoices(id) ON DELETE CASCADE,
  inventory_item_id UUID NOT NULL,
  sku VARCHAR(48) NOT NULL,
  name VARCHAR(180) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_mga BIGINT NOT NULL CHECK (unit_price_mga >= 0),
  line_total_mga BIGINT NOT NULL CHECK (line_total_mga >= 0)
);

-- ----------------------------------------------------------------------------
-- 4. INVENTORY & PURCHASING SERVICE (inventory_svc)
-- ----------------------------------------------------------------------------
CREATE TABLE inventory_svc.items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  sku VARCHAR(48) NOT NULL UNIQUE,
  name VARCHAR(180) NOT NULL,
  category VARCHAR(80) NOT NULL,
  warehouse VARCHAR(80) NOT NULL,
  quantity_on_hand INTEGER NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
  reorder_threshold INTEGER NOT NULL DEFAULT 10,
  unit_price_mga BIGINT NOT NULL CHECK (unit_price_mga >= 0),
  supplier_name VARCHAR(140) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE inventory_svc.stock_movements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  inventory_item_id UUID NOT NULL REFERENCES inventory_svc.items(id) ON DELETE CASCADE,
  sku VARCHAR(48) NOT NULL,
  movement_type VARCHAR(32) NOT NULL,
  quantity_delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  reference VARCHAR(120) NOT NULL,
  actor_name VARCHAR(160) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 5. FINANCE, PROJECTS KANBAN & LEGAL SERVICE (finance_svc)
-- ----------------------------------------------------------------------------
CREATE TABLE finance_svc.ledger_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  account_code VARCHAR(16) NOT NULL, -- PCG 2005 Madagascar (ex: 512, 701, 641)
  label VARCHAR(200) NOT NULL,
  entry_type VARCHAR(16) NOT NULL CHECK (entry_type IN ('credit', 'debit')),
  amount_mga BIGINT NOT NULL CHECK (amount_mga > 0),
  channel VARCHAR(40) NOT NULL,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE finance_svc.kanban_tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  project_name VARCHAR(120) NOT NULL,
  title VARCHAR(200) NOT NULL,
  assignee VARCHAR(120) NOT NULL,
  priority VARCHAR(16) NOT NULL CHECK (priority IN ('Basse', 'Normale', 'Haute', 'Critique')),
  column_status VARCHAR(24) NOT NULL CHECK (column_status IN ('todo', 'in_progress', 'review', 'done')),
  sprint_label VARCHAR(40) NOT NULL DEFAULT 'Sprint 14',
  indicator_code VARCHAR(32),
  logical_level VARCHAR(32),
  due_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE finance_svc.meal_indicators (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  code VARCHAR(32) NOT NULL,
  project_name VARCHAR(120) NOT NULL,
  title VARCHAR(220) NOT NULL,
  logical_level VARCHAR(32) NOT NULL CHECK (logical_level IN ('Impact', 'Effet (Outcome)', 'Produit (Output)', 'Activité')),
  unit VARCHAR(48) NOT NULL,
  baseline_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  baseline_date DATE NOT NULL,
  target_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  actual_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  verification_source VARCHAR(200) NOT NULL,
  frequency VARCHAR(24) NOT NULL CHECK (frequency IN ('Mensuelle', 'Trimestrielle', 'Semestrielle', 'Annuelle')),
  responsible VARCHAR(120) NOT NULL,
  last_measured_at DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE finance_svc.meal_learning_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  reference VARCHAR(48) NOT NULL,
  project_name VARCHAR(120) NOT NULL,
  log_type VARCHAR(40) NOT NULL CHECK (log_type IN ('Retour bénéficiaire', 'Leçon apprise', 'Évaluation terrain', 'Plainte / Correction')),
  channel VARCHAR(80) NOT NULL,
  summary TEXT NOT NULL,
  corrective_action TEXT NOT NULL,
  recorded_by VARCHAR(120) NOT NULL,
  recorded_at DATE NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('Ouvert', 'En traitement', 'Clôturé')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE finance_svc.funding_sources (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  reference VARCHAR(48) NOT NULL,
  title VARCHAR(200) NOT NULL,
  funding_type VARCHAR(48) NOT NULL,
  donor_or_source VARCHAR(160) NOT NULL,
  project_name VARCHAR(120),
  pledged_amount_mga BIGINT NOT NULL CHECK (pledged_amount_mga > 0),
  received_amount_mga BIGINT NOT NULL DEFAULT 0 CHECK (received_amount_mga >= 0),
  channel VARCHAR(40) NOT NULL DEFAULT 'Virement',
  payment_reference VARCHAR(64),
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  status VARCHAR(32) NOT NULL DEFAULT 'Promis',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE finance_svc.finance_expenses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  reference VARCHAR(48) NOT NULL,
  label VARCHAR(200) NOT NULL,
  category VARCHAR(64) NOT NULL,
  pcg_account VARCHAR(16) NOT NULL,
  amount_mga BIGINT NOT NULL CHECK (amount_mga > 0),
  beneficiary VARCHAR(160) NOT NULL,
  payment_method VARCHAR(32) NOT NULL,
  payment_reference VARCHAR(64),
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  funding_source_id UUID REFERENCES finance_svc.funding_sources(id) ON DELETE SET NULL,
  project_name VARCHAR(120),
  legal_contract_id UUID,
  status VARCHAR(24) NOT NULL DEFAULT 'Engagée' CHECK (status IN ('Engagée', 'Payée')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE finance_svc.legal_contracts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  reference VARCHAR(48),
  contract_kind VARCHAR(64),
  title VARCHAR(180) NOT NULL,
  counterparty VARCHAR(160) NOT NULL,
  category VARCHAR(64) NOT NULL,
  amount_mga BIGINT,
  start_date DATE,
  expires_at DATE NOT NULL,
  project_name VARCHAR(120),
  funding_source_id UUID REFERENCES finance_svc.funding_sources(id) ON DELETE SET NULL,
  linked_document_id UUID,
  linked_document_ref VARCHAR(48),
  notes TEXT,
  status VARCHAR(24) NOT NULL CHECK (status IN ('Conforme', 'À renouveler', 'En révision', 'Clôturé')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. BIG DATA & PREDICTIVE ANALYTICS SERVICE (bigdata_svc)
-- ----------------------------------------------------------------------------
CREATE TABLE bigdata_svc.ingestion_pipelines (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  pipeline_name VARCHAR(120) NOT NULL,
  source_schema VARCHAR(48) NOT NULL,
  records_processed BIGINT NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(24) NOT NULL DEFAULT 'streaming',
  last_run_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE bigdata_svc.predictive_snapshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  horizon_days INTEGER NOT NULL DEFAULT 90,
  projected_revenue_mga BIGINT NOT NULL DEFAULT 0,
  projected_payroll_mga BIGINT NOT NULL DEFAULT 0,
  anomaly_count INTEGER NOT NULL DEFAULT 0,
  insights_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. DOCUMENT EXCHANGE, ONLINE SIGNATURE & STAMP SERVICE (docs_svc)
-- ----------------------------------------------------------------------------
CREATE TABLE docs_svc.documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  reference VARCHAR(48) NOT NULL,
  title VARCHAR(200) NOT NULL,
  category VARCHAR(64) NOT NULL,
  target_type VARCHAR(40) NOT NULL CHECK (target_type IN ('Client', 'Établissement public', 'Interne')),
  counterparty VARCHAR(160) NOT NULL,
  summary_content TEXT NOT NULL,
  file_name VARCHAR(180) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'En attente de visa',
  signed_by_first_name VARCHAR(100),
  signed_by_full_name VARCHAR(160),
  signed_at TIMESTAMPTZ,
  signature_svg_path TEXT,
  stamp_applied BOOLEAN NOT NULL DEFAULT FALSE,
  stamp_image_url TEXT,
  verification_hash VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 8. ENTRAIDE SERVICE: PAID/FREE TRAININGS & DISTRIBUTIONS (entraide_svc)
-- ----------------------------------------------------------------------------
CREATE TABLE entraide_svc.trainings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  title VARCHAR(200) NOT NULL,
  category VARCHAR(80) NOT NULL,
  trainer VARCHAR(140) NOT NULL,
  trainer_employee_id UUID,
  trainer_matricule VARCHAR(32),
  session_date DATE NOT NULL,
  location VARCHAR(140) NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 30,
  is_paid BOOLEAN NOT NULL DEFAULT FALSE,
  fee_mga BIGINT NOT NULL DEFAULT 0,
  project_name VARCHAR(120),
  meal_indicator_id UUID,
  meal_indicator_code VARCHAR(48),
  auto_sync_meal BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE entraide_svc.training_enrollments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  training_id UUID NOT NULL REFERENCES entraide_svc.trainings(id) ON DELETE CASCADE,
  participant_name VARCHAR(160) NOT NULL,
  participant_type VARCHAR(48) NOT NULL DEFAULT 'Bénéficiaire externe',
  employee_id UUID,
  locality VARCHAR(120),
  phone VARCHAR(40),
  attendance_status VARCHAR(32) NOT NULL DEFAULT 'Inscrit',
  amount_paid_mga BIGINT NOT NULL DEFAULT 0,
  payment_method VARCHAR(32) NOT NULL DEFAULT 'Gratuit',
  payment_reference VARCHAR(64),
  linked_invoice_number VARCHAR(40),
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE entraide_svc.distributions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  reference VARCHAR(48) NOT NULL,
  distribution_type VARCHAR(64),
  item_name VARCHAR(180) NOT NULL,
  category VARCHAR(80) NOT NULL,
  beneficiary_group VARCHAR(160) NOT NULL,
  region VARCHAR(100) NOT NULL,
  quantity_distributed INTEGER NOT NULL CHECK (quantity_distributed > 0),
  unit_label VARCHAR(40) NOT NULL DEFAULT 'unités',
  unit_value_mga BIGINT NOT NULL DEFAULT 0,
  distribution_date DATE NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('Planifiée', 'En cours', 'Distribuée')),
  responsible_employee_id UUID,
  responsible_name VARCHAR(140),
  responsible_matricule VARCHAR(32),
  project_name VARCHAR(120),
  meal_indicator_id UUID,
  meal_indicator_code VARCHAR(48),
  auto_sync_meal BOOLEAN NOT NULL DEFAULT TRUE,
  funding_source_id UUID,
  payment_method VARCHAR(32),
  payment_reference VARCHAR(64),
  linked_expense_ref VARCHAR(48),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


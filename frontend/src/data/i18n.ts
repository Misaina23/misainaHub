import type { ErpModuleKey, PermissionAction, PermissionResource } from '../types/erp';
import {
  BUSINESS_DOMAINS,
  COMPARISON_ROWS,
  FAQ_ITEMS,
  PRICING_PLANS,
  TARGET_PROFILES,
  type BusinessDomain,
} from './domains';
import { SELECTABLE_ERP_MODULES, type SelectableErpModule, type StructureType } from './modules';

export type AppLang = 'fr' | 'en';

export function getLocalizedDomains(lang: AppLang): BusinessDomain[] {
  if (lang === 'fr') return BUSINESS_DOMAINS;
  const enMap: Record<string, { name: string; summary: string; modules: string[] }> = {
    'rh-paie': {
      name: 'Human Resources & Payroll',
      summary: 'Employee records, contracts, leave balances, attendance, expense records, and payroll calculations based on entered data.',
      modules: ['Employee records', 'Payroll calculation', 'Leave & balances', 'Attendance records', 'Expense records', 'Training sessions'],
    },
    'ventes-crm': {
      name: 'Sales, CRM & Invoicing',
      summary: 'Lead pipeline, quotes, Ariary invoices with 20% VAT, customer-declared payments, and customer requests.',
      modules: ['Lead pipeline', 'Proforma quotes', 'Ariary invoicing (VAT)', 'Declared and reviewed payments', 'CSV statement matching', 'Registered customer requests'],
    },
    'achats-stocks': {
      name: 'Purchasing, Suppliers & Inventory',
      summary: 'SKU catalog across three warehouses, supplier orders, traceable partial receipts, and exact invoice matching before creating a committed expense.',
      modules: ['SKU catalog across three warehouses', 'Low-stock alerts', 'Supplier purchase orders', 'Traceable partial receipts', 'Purchase cost per line', 'Exact invoice-to-received-order matching', 'Committed expense after matching'],
    },
    'finance-compta': {
      name: 'Finance, Grants & Legal',
      summary: 'Operational tracking of MGA funding and expenses, CSV exports, budgets by donor/project, contracts, audit trail, and NIF/STAT expiry dates.',
      modules: ['Received and committed funding', 'Expenses by donor and project', 'Export recorded data as CSV', 'Contract register and renewals', 'NIF / STAT expiry dates', 'Audit trail'],
    },
    'projets-kanban': {
      name: 'Projects, MEAL & Kanban',
      summary: 'MEAL projects, Kanban activities, time entries, milestones/deliverables, budget tracking, and known net estimates based on recorded data.',
      modules: ['MEAL projects and activities', 'Field Kanban board', 'Time entries and indicative hourly cost', 'Milestones and due dates', 'Linked budgets and expenses', 'Progress reports'],
    },
    juridique: {
      name: 'Legal & Compliance',
      summary: 'Contract register and status, organization-entered NIF/STAT expiry dates, and audit history.',
      modules: ['Contract register', 'Contract status and dates', 'Manually entered NIF / STAT expiry dates', 'Audit history'],
    },
    'pilotage-bi': {
      name: 'Big Data, BI & Forecasting',
      summary: 'Indicators calculated from invoices, employees, inventory, and commitments, a 90-day known-flows scenario, and Excel/CSV analysis.',
      modules: ['Paid invoices and receivables', 'Payroll and commitments', '90-day known-flows scenario', 'Overdue invoice and low-stock alerts', 'Pivot tables and charts', 'Import, quality checks, and Excel/CSV export'],
    },
    'logistique-parc': {
      name: 'Inventory & Goods Receipts',
      summary: 'Track stock items across three warehouses and review receipts and stock movements.',
      modules: ['Multi-warehouse SKU catalog', 'Stock movement history', 'Goods receipts with purchase cost'],
    },
    'offres-messagerie': {
      name: 'Notifications & Document Exchange',
      summary: 'Internal activity notifications, document exchange, and customer requests.',
      modules: ['Activity notifications', 'Document exchange', 'Document review workflows', 'Registered customer requests'],
    },
    'programme-jeunesse': {
      name: 'Training & Mutual Aid',
      summary: 'Training sessions, participant enrollment and attendance, plus project-linked donations and distributions.',
      modules: ['Training catalog', 'Enrollment and attendance', 'Donation and distribution programs', 'Links to projects and MEAL indicators'],
    },
    'gouvernance-donnees': {
      name: 'Data Governance & Quality',
      summary: 'Role-based permissions, audit logs for recorded actions, organization isolation, and targeted consistency checks.',
      modules: ['Role/action permissions', 'Timestamped audit logs', 'Organization-level isolation', 'Targeted consistency checks'],
    },
    'locations-transport': {
      name: 'Rentals & Transport',
      summary: 'Private housing and vehicle listings, availability, rental agreements, and registered customer requests.',
      modules: ['Housing and rooms', 'Motorbikes and cars', 'Daily / monthly / trip pricing', 'Availability', 'Rental contracts and customer requests'],
    },
    'admin-rbac': {
      name: 'Admin, RBAC & Audit Trail',
      summary: 'Granular role and action access control, expiring sessions, and audit logs for recorded actions.',
      modules: ['Role & permission matrix', 'Timestamped audit logs', 'Expiring sessions', 'Multi-organization isolation', 'Resource/action checks', 'API health status'],
    },
  };
  return BUSINESS_DOMAINS.map((d) => {
    const t = enMap[d.id];
    return t ? { ...d, name: t.name, summary: t.summary, modules: t.modules } : d;
  });
}

export function getLocalizedTargetProfiles(lang: AppLang) {
  if (lang === 'fr') return TARGET_PROFILES;
  return [
    {
      title: 'Small Businesses & Retail',
      description: 'Leads, proforma quotes, Ariary invoices, and customer-declared payments in one workspace.',
      scope: 'CRM · Quotes · Invoicing',
    },
    {
      title: 'Structured SMEs',
      description: 'Employee records, leave requests, payroll calculations based on entered data, and team administration.',
      scope: 'Payroll · HR · Team',
    },
    {
      title: 'Startups & Agencies',
      description: 'Kanban projects, MEAL milestones, time tracking, and commercial CRM with granular role permissions.',
      scope: 'Projects · CRM · Team',
    },
    {
      title: 'NGOs & Associations',
      description: 'Donor-funded projects, indicators, distributions, expenses, and administrative expiry dates entered in the workspace.',
      scope: 'MEAL · Aid & Training · Finance',
    },
    {
      title: 'Consultants & Firms',
      description: 'Leads, quotes, invoices, and customer-declared payment submissions in a web workspace.',
      scope: 'CRM · Quotes · Invoicing',
    },
  ];
}

export function getLocalizedComparisonRows(lang: AppLang) {
  if (lang === 'fr') return COMPARISON_ROWS;
  return [
    {
      without: 'Excel files emailed around with conflicting versions',
      withMhub: 'ERP modules brought together in one workspace',
    },
    {
      without: 'CNaPS, OSTIE, and IRSA tax brackets recalculated manually every month',
      withMhub: 'Indicative payroll calculations based on recorded employee data',
    },
    {
      without: 'Invoices and payment status tracked across separate files',
      withMhub: 'Invoices, declared payments, and review status tracked in Sales',
    },
    {
      without: 'Leave and purchase approvals lost in paper trails or chats',
      withMhub: 'Requests and reviews tracked with an audit history',
    },
    {
      without: 'Everyone sees everything, or nobody has up-to-date numbers',
      withMhub: 'Granular RBAC permissions per role and instant executive dashboards',
    },
  ];
}

export function getLocalizedPricingPlans(lang: AppLang) {
  if (lang === 'fr') return PRICING_PLANS;
  return PRICING_PLANS.map((p) => {
    if (p.id === 'essentiel') {
      return {
        ...p,
        name: 'Essentials',
        audience: 'Start with the business domains that fit your needs.',
        serviceLevel: 'Standard support',
        cta: 'Choose Essentials',
        features: [
          'Unlimited members and selectable domains at no extra charge',
          'Transport, HR & payroll, sales, finance, and Big Data BI',
          'Standard support',
        ],
      };
    }
    if (p.id === 'pro') {
      return {
        ...p,
        name: 'Pro',
        audience: 'For teams looking for enhanced support.',
        serviceLevel: 'Priority support',
        cta: 'Choose Pro',
        features: [
          'Unlimited members and selectable domains at no extra charge',
          'All domains, including Transport and Big Data BI',
          'Priority support',
        ],
      };
    }
    return {
      ...p,
      name: 'Premium',
      audience: 'For organizations seeking personalized support.',
      serviceLevel: 'Personalized assistance',
      cta: 'Choose Premium',
      features: [
        'Unlimited members and selectable domains at no extra charge',
        'All domains, including Transport and Big Data BI',
        'Personalized assistance',
      ],
    };
  });
}

export function getLocalizedFaqItems(lang: AppLang) {
  if (lang === 'fr') return FAQ_ITEMS;
  return [
    {
      q: 'What is MisainaHUB and why is it built for Madagascar?',
      a: 'MisainaHUB is a modular workspace for employee records, payroll calculations based on entered data, Ariary invoicing, inventory, MEAL projects, funding, and document exchange. Customer-declared Mobile Money payments require organization review; statements can be matched through CSV import.',
    },
    {
      q: 'How does MisainaHUB’s modular architecture work?',
      a: 'Business domains currently run in a modular monolith behind one gateway. The gateway stores data in a local JSON file, persisted with a Docker volume in Compose. PostgreSQL, Redis, and the separate service containers in the repository are not currently used by the gateway.',
    },
    {
      q: 'Which payment methods are supported for subscriptions and client invoices?',
      a: 'Subscription payments are currently in MVola sandbox testing and remain pending until verified by the MisainaHUB owner. Other payment methods may be used for your organization’s invoicing operations.',
    },
    {
      q: 'How are HR and financial data secured?',
      a: 'Every organization operates inside an isolated private workspace with granular role-based access control (RBAC) per resource and a timestamped audit log recording every critical action.',
    },
  ];
}

export function getLocalizedSelectableModules(lang: AppLang): SelectableErpModule[] {
  if (lang === 'fr') return SELECTABLE_ERP_MODULES;
  const map: Record<ErpModuleKey, { label: string; description: string }> = {
    hr: {
      label: 'HR & Madagascar Payroll',
      description: 'Employee records, leave, attendance, and indicative payroll calculations from entered data.',
    },
    sales: {
      label: 'Sales, CRM, Rentals & Transport',
      description: 'Lead pipeline, quotes, 20% VAT invoices, rentals, and transport requests.',
    },
    inventory: {
      label: 'Purchasing & Inventory',
      description: 'Supplier purchase orders, partial receipts, tracked stock movements, and exact invoice matching before recording a committed expense.',
    },
    projects: {
      label: 'Projects MEAL & Kanban',
      description: 'MEAL projects and activities, Kanban board, time entries, milestones, budget tracking, and known-flow estimates.',
    },
    finance: {
      label: 'Finance, Grants & Legal',
      description: 'Operational MGA funding and expense tracking with CSV export, donor/project budgets, contracts, NIF/STAT expiry dates, and audit history.',
    },
    bigdata: {
      label: 'Big Data & BI Forecasts',
      description: 'ERP indicators, a 90-day known-flows scenario, operational alerts, and Excel/CSV analysis.',
    },
    documents: {
      label: 'Documents, Signature & Stamp',
      description: 'Client & public-sector file exchange, auto first-name signature, and online stamp.',
    },
    entraide: {
      label: 'Trainings & Grants / Mutual Aid',
      description: 'Trainings and CSR, public, or NGO grants/donations linked to Projects, MEAL & Finance.',
    },
  };
  return SELECTABLE_ERP_MODULES.map((m) => ({
    ...m,
    label: map[m.key].label,
    description: map[m.key].description,
  }));
}

export function getStructureTypeLabel(st: StructureType, lang: AppLang): string {
  if (lang === 'fr') return st;
  const map: Record<StructureType, string> = {
    PME: 'SME',
    'Grande entreprise': 'Large Enterprise',
    Startup: 'Startup',
    'Établissement public': 'Public Institution',
    Indépendant: 'Self-Employed',
    ONG: 'NGO',
    Association: 'Association',
  };
  return map[st] || st;
}

export function getNavLabel(id: string, lang: AppLang): string {
  if (lang === 'fr') {
    const fr: Record<string, string> = {
      dashboard: 'Tableau de bord',
      hr: 'RH & Paie IRSA',
      sales: 'Ventes & Ariary',
      inventory: 'Achats & Stocks',
      projects: 'Projets Kanban',
      finance: 'Finance & Audit',
      documents: 'Documents & Signature',
      entraide: 'Entraide & Formations',
      bigdata: 'Big Data & BI',
      permissions: 'Équipe & Permissions',
      architecture: 'Docker & Services',
    };
    return fr[id] || id;
  }
  const en: Record<string, string> = {
    dashboard: 'Dashboard',
    hr: 'HR & IRSA Payroll',
    sales: 'Sales & Ariary',
    inventory: 'Purchasing & Stock',
    projects: 'Projects Kanban',
    finance: 'Finance & Audit',
    documents: 'Documents & Signature',
    entraide: 'Mutual Aid & Training',
    bigdata: 'Big Data & BI',
    permissions: 'Team & Permissions',
    architecture: 'Docker & Services',
  };
  return en[id] || id;
}

export function getResourceLabel(id: PermissionResource, lang: AppLang): string {
  if (lang === 'fr') {
    const fr: Record<PermissionResource, string> = {
      rh_paie: 'RH & Paie IRSA',
      conges: 'Congés & Absences',
      ventes_factures: 'Facturation Ariary',
      crm: 'CRM & Prospects',
      achats_stocks: 'Achats & Stocks',
      projets_kanban: 'Projets Kanban',
      finance_juridique: 'Finance & Juridique',
      bigdata_bi: 'Big Data & Prévisions BI',
      documents_sign: 'Documents, Signature & Tampon',
      entraide_social: 'Entraide (Formations & Dons)',
      permissions_admin: 'Équipe & Permissions',
    };
    return fr[id] || id;
  }
  const en: Record<PermissionResource, string> = {
    rh_paie: 'HR & IRSA Payroll',
    conges: 'Leave & Absences',
    ventes_factures: 'Ariary Invoicing',
    crm: 'CRM & Leads',
    achats_stocks: 'Purchasing & Stock',
    projets_kanban: 'Projects Kanban',
    finance_juridique: 'Finance & Legal',
    bigdata_bi: 'Big Data & BI Forecasts',
    documents_sign: 'Documents, Signature & Stamp',
    entraide_social: 'Mutual Aid & Training',
    permissions_admin: 'Team & Permissions',
  };
  return en[id] || id;
}

export function getActionLabel(id: PermissionAction, lang: AppLang): string {
  if (lang === 'fr') {
    const fr: Record<PermissionAction, string> = {
      read: 'Lecture',
      create: 'Création',
      update: 'Modif.',
      delete: 'Suppr.',
      approve: 'Approb.',
    };
    return fr[id] || id;
  }
  const en: Record<PermissionAction, string> = {
    read: 'Read',
    create: 'Create',
    update: 'Edit',
    delete: 'Delete',
    approve: 'Approve',
  };
  return en[id] || id;
}

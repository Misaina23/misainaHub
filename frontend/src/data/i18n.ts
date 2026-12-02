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
      summary: 'Employee records, contracts, leave balances, attendance, expenses, and automatic CNaPS, OSTIE, FMFP, and IRSA payroll.',
      modules: ['Employee records', 'IRSA / CNaPS / OSTIE payslips', 'Leave & balances', 'Biometric attendance', 'Expense claims', 'Training & Reviews'],
    },
    'ventes-crm': {
      name: 'Sales, CRM & Invoicing',
      summary: 'Sales pipeline, rentals and transport requests, quotes, Ariary invoices with 20% VAT, and Mobile Money collections.',
      modules: ['Lead pipeline', 'Quotes & Sales orders', 'Rentals & transport', 'Ariary invoicing (VAT)', 'Mobile Money', 'Automated reminders'],
    },
    'achats-stocks': {
      name: 'Purchasing, Suppliers & Inventory',
      summary: 'Purchase requests, vendor quotes, goods receipts, invoice matching, and real-time multi-warehouse tracking.',
      modules: ['Multi-warehouse SKU catalog', 'Critical threshold alerts', 'Vendor purchase orders', 'Goods receipts', 'WAC / FIFO valuation', 'Cycle counts'],
    },
    'finance-compta': {
      name: 'Finance & PCG 2005 Accounting',
      summary: 'Madagascar PCG 2005 chart of accounts, sub-ledgers, multi-bank treasury, fixed assets, and fiscal year closing.',
      modules: ['Auto sales/purchase entries', 'Bank & cash treasury', 'Mobile Money reconciliation', 'Fixed assets', 'Trial balance & ledger', 'VAT / Tax filings'],
    },
    'projets-kanban': {
      name: 'Projects, Sprints & Kanban',
      summary: 'MEAL framework (indicators, baseline, targets, accountability), collaborative Kanban boards, and mission tracking.',
      modules: ['MEAL Indicators & Baselines', 'Target progress & MoV', 'Collaborative Kanban boards', 'Accountability & Learning logs', 'Team workload', 'Progress reports'],
    },
    juridique: {
      name: 'Legal & Compliance',
      summary: 'Commercial contract register, NIF/STAT renewals, litigation tracking, IP, and corporate governance.',
      modules: ['Contract register', 'Renewal alerts', 'Litigation files', 'NIF / STAT / RCS compliance', 'Board minutes', 'Intellectual property'],
    },
    'pilotage-bi': {
      name: 'Big Data, BI & Forecasting',
      summary: 'Real-time CDC pipelines, analytical lakehouse, 90-day Ariary cashflow forecasts, and automated anomaly detection.',
      modules: ['CDC bigdata_svc pipelines', '90-day cashflow forecast', 'IRSA hiring simulations', 'Product margin analytics', 'PDF/CSV accounting export', 'Anomaly alerts'],
    },
    'logistique-parc': {
      name: 'Logistics & Fleet Management',
      summary: 'Equipment tracking, internal loans, mileage logs, preventive maintenance, and fuel allocations.',
      modules: ['Cars & motorbikes fleet', 'Maintenance logs', 'Fuel & tax stickers', 'IT equipment loans', 'General services'],
    },
    'offres-messagerie': {
      name: 'Catalogs & Internal Messaging',
      summary: 'Unified product/service sheets, B2B/B2C price lists, and contextual messaging tied to records.',
      modules: ['MGA price lists', 'Invoice/project threads', 'Email & SMS templates', 'Approval alerts', 'Online quote sharing', 'Client portal'],
    },
    'programme-jeunesse': {
      name: 'Youth & Talent Program',
      summary: 'Intern management, micro-tasks, bonus wallets, Mobile Money payouts, and ambassador networks.',
      modules: ['Young talent pool', 'Missions & Micro-tasks', 'Payout wallets', 'Verified MVola withdrawals', 'Ambassador tracking', 'Internship certificates'],
    },
    'gouvernance-donnees': {
      name: 'Data Governance & Quality',
      summary: 'HR access controls, business data consistency checks, and workspace action logging.',
      modules: ['HR access controls', 'NIF/SKU duplicate check', 'Action audit trail', 'Local JSON storage', 'Organization-level isolation', 'Local exports'],
    },
    'locations-transport': {
      name: 'Rentals & Transport',
      summary: 'Private housing and vehicle listings, availability, rental agreements, and registered customer requests.',
      modules: ['Housing and rooms', 'Motorbikes and cars', 'Daily / monthly / trip pricing', 'Availability', 'Rental contracts and customer requests'],
    },
    'admin-rbac': {
      name: 'Admin, RBAC & Audit Trail',
      summary: 'Granular role and action access control, secure sessions, and full audit logging on every mutation.',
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
      description: 'Quotes, Ariary invoices, POS cash register, and treasury: replace scattered notebooks and spreadsheets.',
      scope: 'Sales · Inventory · Treasury',
    },
    {
      title: 'Structured SMEs',
      description: 'CNaPS/OSTIE/IRSA payroll, HR, purchasing, and PCG 2005 accounting in one modular ERP.',
      scope: 'Payroll · HR · Purchasing · Accounting',
    },
    {
      title: 'Startups & Agencies',
      description: 'Kanban projects, MEAL milestones, time tracking, and commercial CRM with granular role permissions.',
      scope: 'Projects · CRM · Team',
    },
    {
      title: 'NGOs & Associations',
      description: 'Rigorous donor MEAL tracking, justified expenses, field teams across regions, and legal compliance.',
      scope: 'MEAL · Aid & Training · Compliance',
    },
    {
      title: 'Consultants & Firms',
      description: 'Clients, billable engagements, signed official files, and Mobile Money collections in the web interface.',
      scope: 'Clients · Documents · Invoicing',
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
      withMhub: 'Payslips and CNaPS/OSTIE/IRSA declarations computed in one click',
    },
    {
      without: 'Invoices re-entered twice between sales and accounting',
      withMhub: 'PCG 2005 journal entries generated automatically upon approval',
    },
    {
      without: 'Leave and purchase approvals lost in paper trails or chats',
      withMhub: 'Structured approval workflows with alerts and timestamped audit logs',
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
      a: 'MisainaHUB is a modular ERP platform unifying payroll, HR, Ariary invoicing, PCG 2005 accounting, purchasing, inventory, CRM, Big Data BI, e-signature, and mutual aid. CNaPS (1%/13%), OSTIE (1%/5%), FMFP (1%), progressive IRSA brackets, and Mobile Money payments are built in natively.',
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
      description: 'Employees, leave requests, CNaPS, OSTIE, FMFP, and IRSA payslips.',
    },
    sales: {
      label: 'Sales, CRM, Rentals & Transport',
      description: 'Lead pipeline, quotes, 20% VAT invoices, rentals, and transport requests.',
    },
    inventory: {
      label: 'Purchasing & Inventory',
      description: 'Suppliers, purchase orders, and multi-warehouse stock alerts.',
    },
    projects: {
      label: 'Projects & Kanban',
      description: 'MEAL framework (indicators, baseline, targets, accountability) and Kanban activity board.',
    },
    finance: {
      label: 'Finance & Legal',
      description: 'PCG 2005 accounting, contracts, compliance, and audit trail.',
    },
    bigdata: {
      label: 'Big Data & BI Forecasts',
      description: 'Real-time CDC pipelines, 90-day forecasts, and anomaly detection.',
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

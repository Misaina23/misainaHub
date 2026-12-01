import type { ErpModuleKey } from '../types/erp';

export interface SelectableErpModule {
  key: ErpModuleKey;
  label: string;
  description: string;
  microservice: string;
}

export const SELECTABLE_ERP_MODULES: SelectableErpModule[] = [
  {
    key: 'hr',
    label: 'RH & Paie Malgache',
    description: 'Employés, congés, bulletins CNaPS, OSTIE, FMFP et IRSA.',
    microservice: 'hr-payroll-service',
  },
  {
    key: 'sales',
    label: 'Ventes, CRM & Ariary',
    description: 'Pipeline prospects, devis, factures TVA 20% et Mobile Money.',
    microservice: 'sales-crm-service',
  },
  {
    key: 'inventory',
    label: 'Achats & Stocks',
    description: 'Fournisseurs, bons de commande et dépôts multi-entrepôts.',
    microservice: 'inventory-service',
  },
  {
    key: 'projects',
    label: 'Projets & Kanban',
    description: 'Tableaux Kanban, sprints, tâches et suivi d’avancement.',
    microservice: 'finance-projects-service',
  },
  {
    key: 'finance',
    label: 'Finance & Juridique',
    description: 'Comptabilité PCG 2005, contrats, conformité et audit.',
    microservice: 'finance-projects-service',
  },
  {
    key: 'bigdata',
    label: 'Big Data & Prévisions BI',
    description: 'Pipelines CDC temps réel, prévisions 90j et détection d’anomalies.',
    microservice: 'bigdata-analytics-service',
  },
];

export type StructureType =
  | 'PME'
  | 'Grande entreprise'
  | 'Startup'
  | 'Indépendant'
  | 'ONG'
  | 'Association';

export const DEFAULT_MODULES_FOR_STRUCTURE: Record<StructureType, ErpModuleKey[]> = {
  PME: ['hr', 'sales', 'inventory', 'projects', 'finance', 'bigdata'],
  'Grande entreprise': ['hr', 'sales', 'inventory', 'projects', 'finance', 'bigdata'],
  Startup: ['hr', 'sales', 'projects', 'finance', 'bigdata'],
  ONG: ['hr', 'projects', 'finance', 'bigdata'],
  Association: ['hr', 'projects', 'finance'],
  Indépendant: ['sales', 'projects', 'finance'],
};

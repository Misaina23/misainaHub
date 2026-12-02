import type { ErpModuleKey } from '../types/erp';

export interface SelectableErpModule {
  key: ErpModuleKey;
  label: string;
  description: string;
  moduleGroup: string;
}

export const SELECTABLE_ERP_MODULES: SelectableErpModule[] = [
  {
    key: 'hr',
    label: 'RH & Paie Malgache',
    description: 'Dossiers employés, congés, présences et calcul indicatif de paie à partir des données saisies.',
    moduleGroup: 'RH & Paie',
  },
  {
    key: 'sales',
    label: 'Ventes, CRM, Locations & Transport',
    description: 'Pipeline prospects, devis, factures TVA 20%, locations et demandes de transport.',
    moduleGroup: 'Ventes & CRM',
  },
  {
    key: 'inventory',
    label: 'Achats & Stocks',
    description: 'Commandes fournisseurs, réceptions partielles, mouvements de stock tracés et rapprochement exact des factures avant création d’une dépense engagée.',
    moduleGroup: 'Achats & Stocks',
  },
  {
    key: 'projects',
    label: 'Projets MEAL & Kanban',
    description: 'Projets et activités MEAL, tableau Kanban, temps passé, jalons/livrables, suivi budgétaire et estimation des flux connus.',
    moduleGroup: 'Projets & MEAL',
  },
  {
    key: 'finance',
    label: 'Finance, Subventions & Juridique',
    description: 'Suivi opérationnel des financements et dépenses en Ariary avec export CSV, budgets bailleurs/projets, contrats, échéances NIF/STAT et journal d’audit.',
    moduleGroup: 'Finance & Juridique',
  },
  {
    key: 'bigdata',
    label: 'Big Data & Prévisions BI',
    description: 'Indicateurs ERP, scénario de flux à 90 jours, contrôles opérationnels et analyse Excel/CSV.',
    moduleGroup: 'Big Data & BI',
  },
  {
    key: 'documents',
    label: 'Documents, Signature & Tampon',
    description: 'Échange de dossiers (clients & secteur public), signature auto par prénom et cachet.',
    moduleGroup: 'Documents',
  },
  {
    key: 'entraide',
    label: 'Formations & Dons / Entraide',
    description: 'Formations et dons/dotations RSE, secteur public ou ONG liés aux projets, MEAL et Finance.',
    moduleGroup: 'Entraide & Formation',
  },
];

export type StructureType =
  | 'PME'
  | 'Grande entreprise'
  | 'Startup'
  | 'Établissement public'
  | 'Indépendant'
  | 'ONG'
  | 'Association';

export const DEFAULT_MODULES_FOR_STRUCTURE: Record<StructureType, ErpModuleKey[]> = {
  PME: ['hr', 'sales', 'inventory', 'projects', 'finance', 'bigdata', 'documents', 'entraide'],
  'Grande entreprise': [
    'hr',
    'sales',
    'inventory',
    'projects',
    'finance',
    'bigdata',
    'documents',
    'entraide',
  ],
  Startup: ['hr', 'sales', 'projects', 'finance', 'bigdata', 'documents'],
  'Établissement public': ['hr', 'inventory', 'projects', 'finance', 'bigdata', 'documents', 'entraide'],
  ONG: ['hr', 'projects', 'finance', 'bigdata', 'documents', 'entraide'],
  Association: ['hr', 'projects', 'finance', 'documents', 'entraide'],
  Indépendant: ['sales', 'projects', 'finance', 'documents'],
};

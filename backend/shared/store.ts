import fs from 'fs';
import path from 'path';

export type ErpModuleKey =
  | 'hr'
  | 'sales'
  | 'inventory'
  | 'projects'
  | 'finance'
  | 'bigdata';

export type PermissionResource =
  | 'rh_paie'
  | 'conges'
  | 'ventes_factures'
  | 'crm'
  | 'achats_stocks'
  | 'projets_kanban'
  | 'finance_juridique'
  | 'bigdata_bi'
  | 'permissions_admin';

export type PermissionAction = 'read' | 'create' | 'update' | 'delete' | 'approve';

export type RolePermissionsMap = Record<PermissionResource, Record<PermissionAction, boolean>>;

export interface OrgRoleDefinition {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: RolePermissionsMap;
}

export interface OrgMemberRecord {
  id: string;
  fullName: string;
  email: string;
  roleId: string;
  department: string;
  status: 'active' | 'invited' | 'suspended';
  joinedAt: string;
}

export interface EmployeeRecord {
  id: string;
  matricule: string;
  fullName: string;
  department: string;
  jobTitle: string;
  contractType: 'CDI' | 'CDD' | 'Stage' | 'Consultant';
  grossSalaryMga: number;
  dependents: number;
  cnapsNumber: string;
  ostieNumber: string;
  hireDate: string;
  status: 'active' | 'on_leave' | 'inactive';
}

export interface LeaveRequestRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  clientName: string;
  clientNif: string;
  subtotalHtMga: number;
  tvaMga: number;
  totalTtcMga: number;
  paymentMethod: 'MVola' | 'Orange Money' | 'Airtel Money' | 'Virement' | 'Espèces';
  paymentReference: string;
  status: 'paid' | 'pending' | 'overdue';
  issuedAt: string;
  dueAt: string;
}

export interface CrmLeadRecord {
  id: string;
  companyName: string;
  contactName: string;
  phone: string;
  city: string;
  stage: 'Prospection' | 'Qualification' | 'Devis envoyé' | 'Négociation' | 'Gagné';
  estimatedValueMga: number;
}

export interface InventoryItemRecord {
  id: string;
  sku: string;
  name: string;
  category: string;
  warehouse: 'Antananarivo - Analakely' | 'Tamatave - Port' | 'Antsirabe - Zone Ind.';
  quantityOnHand: number;
  reorderThreshold: number;
  unitPriceMga: number;
  supplierName: string;
}

export interface KanbanTaskRecord {
  id: string;
  projectName: string;
  title: string;
  assignee: string;
  priority: 'Basse' | 'Normale' | 'Haute' | 'Critique';
  columnStatus: 'todo' | 'in_progress' | 'review' | 'done';
  sprintLabel: string;
  dueDate: string;
}

export interface LegalContractRecord {
  id: string;
  title: string;
  counterparty: string;
  category: string;
  expiresAt: string;
  status: 'Conforme' | 'À renouveler' | 'En révision';
}

export interface AuditLogRecord {
  id: string;
  actorName: string;
  actorRole: string;
  serviceName: string;
  action: string;
  resourceRef: string;
  createdAt: string;
}

export interface BigDataPipelineMetric {
  id: string;
  name: string;
  sourceSchema: string;
  recordsIngested: number;
  latencyMs: number;
  status: 'Actif' | 'En pause';
}

export interface BigDataReport {
  lastAggregatedAt: string;
  eventsProcessed24h: number;
  dataVolumeMb: number;
  projectedCashflow90dMga: number;
  projectedPayroll90dMga: number;
  anomalyAlerts: Array<{
    severity: 'info' | 'warning' | 'critical';
    domain: string;
    message: string;
  }>;
  pipelines: BigDataPipelineMetric[];
  channelDistribution: Array<{
    channel: string;
    totalMga: number;
    sharePercent: number;
  }>;
}

export interface OrganizationWorkspace {
  id: string;
  slug: string;
  name: string;
  structureType: 'PME' | 'Grande entreprise' | 'Startup' | 'ONG' | 'Association' | 'Indépendant';
  city: string;
  nif: string;
  stat: string;
  plan: 'gratuit' | 'pro' | 'premium';
  trialDaysRemaining: number;
  ownerEmail: string;
  createdAt: string;
  enabledModules: ErpModuleKey[];
  roles: OrgRoleDefinition[];
  members: OrgMemberRecord[];
  employees: EmployeeRecord[];
  leaves: LeaveRequestRecord[];
  invoices: InvoiceRecord[];
  leads: CrmLeadRecord[];
  inventory: InventoryItemRecord[];
  tasks: KanbanTaskRecord[];
  contracts: LegalContractRecord[];
  auditLogs: AuditLogRecord[];
  bigData: BigDataReport;
}

export interface MultiTenantStore {
  organizations: OrganizationWorkspace[];
}

export const ALL_ERP_MODULES: ErpModuleKey[] = [
  'hr',
  'sales',
  'inventory',
  'projects',
  'finance',
  'bigdata',
];

export const DEFAULT_MODULES_BY_STRUCTURE: Record<
  OrganizationWorkspace['structureType'],
  ErpModuleKey[]
> = {
  PME: ['hr', 'sales', 'inventory', 'projects', 'finance', 'bigdata'],
  'Grande entreprise': ['hr', 'sales', 'inventory', 'projects', 'finance', 'bigdata'],
  Startup: ['hr', 'sales', 'projects', 'finance', 'bigdata'],
  ONG: ['hr', 'projects', 'finance', 'bigdata'],
  Association: ['hr', 'projects', 'finance'],
  Indépendant: ['sales', 'projects', 'finance'],
};

export function createFullPermissions(enabled: boolean): RolePermissionsMap {
  const actions = (): Record<PermissionAction, boolean> => ({
    read: enabled,
    create: enabled,
    update: enabled,
    delete: enabled,
    approve: enabled,
  });
  return {
    rh_paie: actions(),
    conges: actions(),
    ventes_factures: actions(),
    crm: actions(),
    achats_stocks: actions(),
    projets_kanban: actions(),
    finance_juridique: actions(),
    bigdata_bi: actions(),
    permissions_admin: actions(),
  };
}

export function buildDefaultRoles(): OrgRoleDefinition[] {
  const adminPerms = createFullPermissions(true);

  const hrPerms = createFullPermissions(false);
  hrPerms.rh_paie = { read: true, create: true, update: true, delete: false, approve: true };
  hrPerms.conges = { read: true, create: true, update: true, delete: false, approve: true };
  hrPerms.projets_kanban = { read: true, create: true, update: true, delete: false, approve: false };
  hrPerms.bigdata_bi = { read: true, create: false, update: false, delete: false, approve: false };

  const accPerms = createFullPermissions(false);
  accPerms.rh_paie = { read: true, create: false, update: false, delete: false, approve: false };
  accPerms.ventes_factures = { read: true, create: true, update: true, delete: false, approve: true };
  accPerms.achats_stocks = { read: true, create: false, update: false, delete: false, approve: true };
  accPerms.finance_juridique = { read: true, create: true, update: true, delete: false, approve: true };
  accPerms.bigdata_bi = { read: true, create: true, update: false, delete: false, approve: false };

  const salesPerms = createFullPermissions(false);
  salesPerms.ventes_factures = { read: true, create: true, update: true, delete: false, approve: false };
  salesPerms.crm = { read: true, create: true, update: true, delete: true, approve: false };
  salesPerms.achats_stocks = { read: true, create: false, update: false, delete: false, approve: false };
  salesPerms.projets_kanban = { read: true, create: true, update: true, delete: false, approve: false };

  return [
    {
      id: 'role-owner',
      name: 'Propriétaire / Administrateur',
      description: 'Accès complet aux modules activés, utilisateurs et matrice de permissions.',
      isSystem: true,
      permissions: adminPerms,
    },
    {
      id: 'role-hr',
      name: 'Responsable RH & Paie',
      description: 'Gestion des collaborateurs, paie CNaPS/OSTIE/IRSA et approbation des congés.',
      isSystem: false,
      permissions: hrPerms,
    },
    {
      id: 'role-accountant',
      name: 'Comptable PCG 2005',
      description: 'Encaissements Mobile Money, facturation, écritures comptables et Big Data BI.',
      isSystem: false,
      permissions: accPerms,
    },
    {
      id: 'role-sales',
      name: 'Commercial & CRM',
      description: 'Pipeline prospects, devis en Ariary, factures clients et suivi projets.',
      isSystem: false,
      permissions: salesPerms,
    },
  ];
}

export function computeBigDataReport(org: OrganizationWorkspace): BigDataReport {
  const paidInvoices = org.invoices.filter((i) => i.status === 'paid');
  const monthlyPaid = paidInvoices.reduce((s, i) => s + i.totalTtcMga, 0);
  const pipelineWeighted = Math.round(
    org.leads.reduce((s, l) => s + l.estimatedValueMga * 0.45, 0)
  );
  const monthlyPayroll = org.employees.reduce((s, e) => s + e.grossSalaryMga * 1.19, 0);

  const channelTotals = new Map<string, number>();
  for (const inv of org.invoices) {
    channelTotals.set(
      inv.paymentMethod,
      (channelTotals.get(inv.paymentMethod) || 0) + inv.totalTtcMga
    );
  }
  const grandTotal = Array.from(channelTotals.values()).reduce((a, b) => a + b, 0) || 1;
  const channelDistribution = Array.from(channelTotals.entries()).map(([channel, totalMga]) => ({
    channel,
    totalMga,
    sharePercent: Math.round((totalMga / grandTotal) * 100),
  }));

  const anomalies: BigDataReport['anomalyAlerts'] = [];
  const lowStocks = org.inventory.filter((i) => i.quantityOnHand <= i.reorderThreshold);
  if (lowStocks.length > 0) {
    anomalies.push({
      severity: 'warning',
      domain: 'Stocks & Achats',
      message: `${lowStocks.length} référence(s) sous le seuil critique (${lowStocks.map((s) => s.sku).join(', ')}).`,
    });
  }
  const overdueInvoices = org.invoices.filter((i) => i.status === 'overdue');
  if (overdueInvoices.length > 0) {
    anomalies.push({
      severity: 'critical',
      domain: 'Trésorerie & Ventes',
      message: `${overdueInvoices.length} facture(s) en retard d’encaissement détectée(s).`,
    });
  }
  const pendingLeaves = org.leaves.filter((l) => l.status === 'pending');
  if (pendingLeaves.length > 0) {
    anomalies.push({
      severity: 'info',
      domain: 'RH & Paie',
      message: `${pendingLeaves.length} demande(s) de congé en attente d’approbation avant clôture paie.`,
    });
  }
  if (anomalies.length === 0) {
    anomalies.push({
      severity: 'info',
      domain: 'Gouvernance',
      message: 'Aucune anomalie opérationnelle détectée sur les flux actifs.',
    });
  }

  const baseEvents =
    org.employees.length * 1420 +
    org.invoices.length * 3850 +
    org.inventory.length * 2940 +
    org.tasks.length * 980 +
    org.auditLogs.length * 410 +
    12500;

  return {
    lastAggregatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    eventsProcessed24h: baseEvents,
    dataVolumeMb: Number((baseEvents * 0.018).toFixed(1)),
    projectedCashflow90dMga: Math.round(monthlyPaid * 3 + pipelineWeighted),
    projectedPayroll90dMga: Math.round(monthlyPayroll * 3),
    anomalyAlerts: anomalies,
    pipelines: [
      {
        id: 'pipe-cdc-pg',
        name: 'PostgreSQL CDC -> Lakehouse',
        sourceSchema: 'auth_svc + finance_svc',
        recordsIngested: baseEvents,
        latencyMs: 38,
        status: 'Actif',
      },
      {
        id: 'pipe-mm-stream',
        name: 'Flux Paiements Mobile Money',
        sourceSchema: 'sales_svc',
        recordsIngested: org.invoices.length * 1240 + 3400,
        latencyMs: 24,
        status: org.enabledModules.includes('sales') ? 'Actif' : 'En pause',
      },
      {
        id: 'pipe-hr-irsa',
        name: 'Agrégateur Paie & Pointage',
        sourceSchema: 'hr_svc',
        recordsIngested: org.employees.length * 980 + 1800,
        latencyMs: 42,
        status: org.enabledModules.includes('hr') ? 'Actif' : 'En pause',
      },
    ],
    channelDistribution,
  };
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.join(DATA_DIR, 'misainahub-multitenant-v3.json');

function buildInitialOrganizations(): OrganizationWorkspace[] {
  const org1: OrganizationWorkspace = {
    id: 'org-madatech',
    slug: 'madatech-distribution',
    name: 'MadaTech Distribution SARL',
    structureType: 'PME',
    city: 'Antananarivo',
    nif: '3001849201',
    stat: '46901 11 2021 0 10492',
    plan: 'premium',
    trialDaysRemaining: 7,
    ownerEmail: 'hery@madatech.mg',
    createdAt: '2026-10-12',
    enabledModules: ['hr', 'sales', 'inventory', 'projects', 'finance', 'bigdata'],
    roles: buildDefaultRoles(),
    members: [
      {
        id: 'mem-1',
        fullName: 'Hery Andriamanana',
        email: 'hery@madatech.mg',
        roleId: 'role-owner',
        department: 'Direction Technique',
        status: 'active',
        joinedAt: '2026-10-12',
      },
      {
        id: 'mem-2',
        fullName: 'Mialy Razafindrabe',
        email: 'mialy.rh@madatech.mg',
        roleId: 'role-hr',
        department: 'Ressources Humaines',
        status: 'active',
        joinedAt: '2026-10-14',
      },
      {
        id: 'mem-3',
        fullName: 'Fanja Rakotomalala',
        email: 'fanja.compta@madatech.mg',
        roleId: 'role-accountant',
        department: 'Finance & Comptabilité',
        status: 'active',
        joinedAt: '2026-10-15',
      },
      {
        id: 'mem-4',
        fullName: 'Tovo Rasolofo',
        email: 'tovo.sales@madatech.mg',
        roleId: 'role-sales',
        department: 'Ventes & CRM',
        status: 'active',
        joinedAt: '2026-10-18',
      },
    ],
    employees: [
      {
        id: 'emp-1',
        matricule: 'MH-001',
        fullName: 'Hery Andriamanana',
        department: 'Direction Technique',
        jobTitle: 'Architecte Microservices',
        contractType: 'CDI',
        grossSalaryMga: 3_200_000,
        dependents: 2,
        cnapsNumber: 'CNAPS-MG-88412',
        ostieNumber: 'OSTIE-44102',
        hireDate: '2022-03-15',
        status: 'active',
      },
      {
        id: 'emp-2',
        matricule: 'MH-002',
        fullName: 'Fanja Rakotomalala',
        department: 'Finance & Comptabilité',
        jobTitle: 'Chef Comptable PCG 2005',
        contractType: 'CDI',
        grossSalaryMga: 2_450_000,
        dependents: 1,
        cnapsNumber: 'CNAPS-MG-77319',
        ostieNumber: 'OSTIE-38291',
        hireDate: '2021-09-01',
        status: 'active',
      },
      {
        id: 'emp-3',
        matricule: 'MH-003',
        fullName: 'Tovo Rasolofo',
        department: 'Ventes & CRM',
        jobTitle: 'Responsable Commercial',
        contractType: 'CDI',
        grossSalaryMga: 1_850_000,
        dependents: 3,
        cnapsNumber: 'CNAPS-MG-65104',
        ostieNumber: 'OSTIE-29840',
        hireDate: '2023-01-10',
        status: 'active',
      },
      {
        id: 'emp-4',
        matricule: 'MH-004',
        fullName: 'Mialy Razafindrabe',
        department: 'Ressources Humaines',
        jobTitle: 'Gestionnaire Paie & RH',
        contractType: 'CDI',
        grossSalaryMga: 1_650_000,
        dependents: 0,
        cnapsNumber: 'CNAPS-MG-91022',
        ostieNumber: 'OSTIE-51204',
        hireDate: '2023-06-20',
        status: 'on_leave',
      },
    ],
    leaves: [
      {
        id: 'lv-1',
        employeeId: 'emp-4',
        employeeName: 'Mialy Razafindrabe',
        department: 'Ressources Humaines',
        leaveType: 'Congé annuel payé',
        startDate: '2026-12-03',
        endDate: '2026-12-07',
        daysCount: 5,
        reason: 'Déplacement familial à Antsirabe',
        status: 'pending',
      },
    ],
    invoices: [
      {
        id: 'inv-1',
        invoiceNumber: 'FAC-2026-0148',
        clientName: 'Groupe Filatex Antananarivo',
        clientNif: '3000491822',
        subtotalHtMga: 4_500_000,
        tvaMga: 900_000,
        totalTtcMga: 5_400_000,
        paymentMethod: 'MVola',
        paymentReference: 'MV-9823410',
        status: 'paid',
        issuedAt: '2026-11-24',
        dueAt: '2026-12-09',
      },
      {
        id: 'inv-2',
        invoiceNumber: 'FAC-2026-0149',
        clientName: 'Boulangerie Tsara Ivandry',
        clientNif: '2001948103',
        subtotalHtMga: 1_250_000,
        tvaMga: 250_000,
        totalTtcMga: 1_500_000,
        paymentMethod: 'Orange Money',
        paymentReference: 'OM-4419082',
        status: 'paid',
        issuedAt: '2026-11-27',
        dueAt: '2026-12-12',
      },
      {
        id: 'inv-3',
        invoiceNumber: 'FAC-2026-0150',
        clientName: 'Clinique Saint-Luc Tamatave',
        clientNif: '4002819405',
        subtotalHtMga: 3_200_000,
        tvaMga: 640_000,
        totalTtcMga: 3_840_000,
        paymentMethod: 'Virement',
        paymentReference: 'EN ATTENTE',
        status: 'pending',
        issuedAt: '2026-11-29',
        dueAt: '2026-12-14',
      },
    ],
    leads: [
      {
        id: 'lead-1',
        companyName: 'Hôtel Colbert Tana',
        contactName: 'Mme Voahangy R.',
        phone: '+261 34 12 450 90',
        city: 'Antananarivo',
        stage: 'Négociation',
        estimatedValueMga: 12_500_000,
      },
    ],
    inventory: [
      {
        id: 'inv-item-1',
        sku: 'POS-TERM-01',
        name: 'Terminal Point de Vente Tactile MGA',
        category: 'Matériel POS',
        warehouse: 'Antananarivo - Analakely',
        quantityOnHand: 24,
        reorderThreshold: 8,
        unitPriceMga: 1_450_000,
        supplierName: 'SinoMada Tech',
      },
      {
        id: 'inv-item-2',
        sku: 'SOL-INV-5KW',
        name: 'Onduleur Hybride Solaire 5kVA',
        category: 'Énergie & Infra',
        warehouse: 'Tamatave - Port',
        quantityOnHand: 4,
        reorderThreshold: 6,
        unitPriceMga: 2_890_000,
        supplierName: 'GreenPower Ocean',
      },
    ],
    tasks: [
      {
        id: 'tsk-1',
        projectName: 'Migration Docker PostgreSQL 16',
        title: 'Configurer réplication & sauvegarde WAL',
        assignee: 'Hery Andriamanana',
        priority: 'Haute',
        columnStatus: 'in_progress',
        sprintLabel: 'Sprint 14',
        dueDate: '2026-12-04',
      },
      {
        id: 'tsk-2',
        projectName: 'Clôture Paie Décembre 2026',
        title: 'Générer déclarations CNaPS & OSTIE T4',
        assignee: 'Fanja Rakotomalala',
        priority: 'Critique',
        columnStatus: 'todo',
        sprintLabel: 'Sprint 14',
        dueDate: '2026-12-08',
      },
    ],
    contracts: [
      {
        id: 'ctr-1',
        title: 'Contrat Hébergement Cloud & Sauvegarde',
        counterparty: 'DevMisaina Infrastructure',
        category: 'IT & SLA',
        expiresAt: '2027-06-30',
        status: 'Conforme',
      },
    ],
    auditLogs: [
      {
        id: 'aud-1',
        actorName: 'Hery Andriamanana',
        actorRole: 'Propriétaire / Administrateur',
        serviceName: 'bigdata-analytics-service',
        action: 'Pipeline Big Data synchronisé',
        resourceRef: '6 modules actifs · MadaTech',
        createdAt: '2026-12-01 09:45:00',
      },
    ],
    bigData: {} as BigDataReport,
  };
  org1.bigData = computeBigDataReport(org1);

  // Second organization: Association / ONG without "sales" or "inventory" modules!
  const org2: OrganizationWorkspace = {
    id: 'org-fanantenana-assoc',
    slug: 'association-fanantenana',
    name: 'Association Fanantenana Madagascar',
    structureType: 'Association',
    city: 'Fianarantsoa',
    nif: '4009218475',
    stat: '01120 51 2019 0 03184',
    plan: 'pro',
    trialDaysRemaining: 7,
    ownerEmail: 'lala@fanantenana.mg',
    createdAt: '2026-11-05',
    // Explicitly NO sales & NO inventory modules selected for this association!
    enabledModules: ['hr', 'projects', 'finance', 'bigdata'],
    roles: buildDefaultRoles(),
    members: [
      {
        id: 'fan-mem-1',
        fullName: 'Lala Raharison',
        email: 'lala@fanantenana.mg',
        roleId: 'role-owner',
        department: 'Coordination Générale',
        status: 'active',
        joinedAt: '2026-11-05',
      },
      {
        id: 'fan-mem-2',
        fullName: 'Bema Ratsimba',
        email: 'bema@fanantenana.mg',
        roleId: 'role-hr',
        department: 'Terrain & Bénévoles',
        status: 'active',
        joinedAt: '2026-11-08',
      },
    ],
    employees: [
      {
        id: 'fan-emp-1',
        matricule: 'AF-001',
        fullName: 'Lala Raharison',
        department: 'Coordination Générale',
        jobTitle: 'Coordinatrice Programmes',
        contractType: 'CDI',
        grossSalaryMga: 2_100_000,
        dependents: 2,
        cnapsNumber: 'CNAPS-MG-31029',
        ostieNumber: 'OSTIE-21044',
        hireDate: '2020-05-12',
        status: 'active',
      },
    ],
    leaves: [
      {
        id: 'fan-lv-1',
        employeeId: 'fan-emp-1',
        employeeName: 'Lala Raharison',
        department: 'Coordination Générale',
        leaveType: 'Mission terrain Haute Matsiatra',
        startDate: '2026-12-06',
        endDate: '2026-12-08',
        daysCount: 3,
        reason: 'Suivi programme scolaire',
        status: 'pending',
      },
    ],
    invoices: [],
    leads: [],
    inventory: [],
    tasks: [
      {
        id: 'fan-tsk-1',
        projectName: 'Programme Éducation Rurale',
        title: 'Rapport trimestriel des dépenses justifiées',
        assignee: 'Lala Raharison',
        priority: 'Haute',
        columnStatus: 'in_progress',
        sprintLabel: 'Trimestre 4',
        dueDate: '2026-12-10',
      },
    ],
    contracts: [
      {
        id: 'fan-ctr-1',
        title: 'Convention Financement Programme Éducation',
        counterparty: 'Partenaire Solidaire',
        category: 'Subvention ONG',
        expiresAt: '2027-09-30',
        status: 'Conforme',
      },
    ],
    auditLogs: [
      {
        id: 'fan-aud-1',
        actorName: 'Lala Raharison',
        actorRole: 'Propriétaire / Administrateur',
        serviceName: 'auth-service',
        action: 'Espace Association configuré (sans module Ventes)',
        resourceRef: 'Modules: RH, Projets, Finance, Big Data',
        createdAt: '2026-12-01 07:30:00',
      },
    ],
    bigData: {} as BigDataReport,
  };
  org2.bigData = computeBigDataReport(org2);

  return [org1, org2];
}

let memoryCache: MultiTenantStore | null = null;

function ensureStoreLoaded(): MultiTenantStore {
  if (memoryCache) return memoryCache;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as MultiTenantStore;
      if (parsed && Array.isArray(parsed.organizations) && parsed.organizations.length > 0) {
        memoryCache = parsed;
        return memoryCache;
      }
    }
  } catch (err) {
    console.warn('Fallback to initial multi-tenant store:', err);
  }
  memoryCache = { organizations: buildInitialOrganizations() };
  persistStore(memoryCache);
  return memoryCache;
}

function persistStore(store: MultiTenantStore): void {
  memoryCache = store;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Could not persist multi-tenant store to disk:', err);
  }
}

export function getStore(): MultiTenantStore {
  return ensureStoreLoaded();
}

export function getOrganizationById(orgId?: string | null): OrganizationWorkspace {
  const store = ensureStoreLoaded();
  if (orgId) {
    const found = store.organizations.find((o) => o.id === orgId);
    if (found) return found;
  }
  return store.organizations[0];
}

export function updateOrganization(
  orgId: string,
  mutator: (org: OrganizationWorkspace) => void
): OrganizationWorkspace {
  const store = ensureStoreLoaded();
  const nextStore = structuredClone(store);
  const target = nextStore.organizations.find((o) => o.id === orgId) || nextStore.organizations[0];
  mutator(target);
  target.bigData = computeBigDataReport(target);
  persistStore(nextStore);
  return target;
}

export function createOrganizationWorkspace(input: {
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  structureType: OrganizationWorkspace['structureType'];
  city: string;
  nif?: string;
  enabledModules?: ErpModuleKey[];
}): OrganizationWorkspace {
  const store = ensureStoreLoaded();
  const nextStore = structuredClone(store);
  const cleanSlug = input.companyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const id = `org-${cleanSlug || 'entreprise'}-${Date.now().toString().slice(-4)}`;
  const today = new Date().toISOString().slice(0, 10);

  const selectedModules =
    input.enabledModules && input.enabledModules.length > 0
      ? input.enabledModules
      : DEFAULT_MODULES_BY_STRUCTURE[input.structureType] || ALL_ERP_MODULES;

  const newOrg: OrganizationWorkspace = {
    id,
    slug: cleanSlug || id,
    name: input.companyName.trim(),
    structureType: input.structureType,
    city: input.city.trim() || 'Antananarivo',
    nif: input.nif?.trim() || String(Math.floor(3000000000 + Math.random() * 999999999)),
    stat: `${Math.floor(40000 + Math.random() * 50000)} 11 2026 0 ${Math.floor(10000 + Math.random() * 89999)}`,
    plan: 'premium',
    trialDaysRemaining: 7,
    ownerEmail: input.ownerEmail.trim(),
    createdAt: today,
    enabledModules: selectedModules,
    roles: buildDefaultRoles(),
    members: [
      {
        id: `mem-${Date.now()}`,
        fullName: input.ownerName.trim(),
        email: input.ownerEmail.trim(),
        roleId: 'role-owner',
        department: 'Direction Générale',
        status: 'active',
        joinedAt: today,
      },
    ],
    employees: [
      {
        id: `emp-${Date.now()}`,
        matricule: 'MH-001',
        fullName: input.ownerName.trim(),
        department: 'Direction Générale',
        jobTitle: input.structureType === 'Association' || input.structureType === 'ONG' ? 'Coordinateur / Président' : 'Dirigeant / Fondateur',
        contractType: 'CDI',
        grossSalaryMga: 1_800_000,
        dependents: 0,
        cnapsNumber: `CNAPS-MG-${Math.floor(10000 + Math.random() * 89999)}`,
        ostieNumber: `OSTIE-${Math.floor(10000 + Math.random() * 89999)}`,
        hireDate: today,
        status: 'active',
      },
    ],
    leaves: [],
    invoices: [],
    leads: [],
    inventory: [],
    tasks: [
      {
        id: `tsk-${Date.now()}`,
        projectName: 'Démarrage MisainaHUB',
        title: `Initialiser les modules (${selectedModules.join(', ')})`,
        assignee: input.ownerName.trim(),
        priority: 'Haute',
        columnStatus: 'in_progress',
        sprintLabel: 'Onboarding',
        dueDate: today,
      },
    ],
    contracts: [],
    auditLogs: [
      {
        id: `aud-${Date.now()}`,
        actorName: input.ownerName.trim(),
        actorRole: 'Propriétaire / Administrateur',
        serviceName: 'auth-service',
        action: 'Nouvel espace entreprise isolé créé',
        resourceRef: `${input.companyName.trim()} (${input.structureType}) · ${selectedModules.length} modules`,
        createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
      },
    ],
    bigData: {} as BigDataReport,
  };

  newOrg.bigData = computeBigDataReport(newOrg);
  nextStore.organizations.unshift(newOrg);
  persistStore(nextStore);
  return newOrg;
}

export function appendAuditLog(
  org: OrganizationWorkspace,
  entry: Omit<AuditLogRecord, 'id' | 'createdAt'>
): void {
  const stamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
  org.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    createdAt: stamp,
    ...entry,
  });
  org.auditLogs = org.auditLogs.slice(0, 50);
}

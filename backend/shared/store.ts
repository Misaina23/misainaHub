import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type ErpModuleKey =
  | 'hr'
  | 'sales'
  | 'inventory'
  | 'projects'
  | 'finance'
  | 'bigdata'
  | 'documents'
  | 'entraide';

export type PermissionResource =
  | 'rh_paie'
  | 'conges'
  | 'ventes_factures'
  | 'crm'
  | 'achats_stocks'
  | 'projets_kanban'
  | 'finance_juridique'
  | 'bigdata_bi'
  | 'documents_sign'
  | 'entraide_social'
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
  passwordHash?: string;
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
  indicatorCode?: string;
  logicalLevel?: string;
  dueDate: string;
}

export interface MealIndicatorRecord {
  id: string;
  code: string;
  projectName: string;
  title: string;
  logicalLevel: 'Impact' | 'Effet (Outcome)' | 'Produit (Output)' | 'Activité';
  unit: string;
  baselineValue: number;
  baselineDate: string;
  targetValue: number;
  actualValue: number;
  verificationSource: string;
  frequency: 'Mensuelle' | 'Trimestrielle' | 'Semestrielle' | 'Annuelle';
  responsible: string;
  lastMeasuredAt: string;
  notes?: string;
}

export interface MealAccountabilityLogRecord {
  id: string;
  reference: string;
  projectName: string;
  logType: 'Retour bénéficiaire' | 'Leçon apprise' | 'Évaluation terrain' | 'Plainte / Correction';
  channel: string;
  summary: string;
  correctiveAction: string;
  recordedBy: string;
  recordedAt: string;
  status: 'Ouvert' | 'En traitement' | 'Clôturé';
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

export interface DocumentExchangeRecord {
  id: string;
  reference: string;
  title: string;
  category: string;
  targetType: 'Client' | 'Établissement public' | 'Interne';
  counterparty: string;
  summaryContent: string;
  fileName: string;
  status: 'En attente de visa' | 'Signé & Tamponné';
  createdAt: string;
  signedByFirstName?: string;
  signedByFullName?: string;
  signedAt?: string;
  signatureSvgPath?: string;
  stampApplied?: boolean;
  stampImageUrl?: string;
  verificationHash?: string;
}

export interface EntraideEnrollmentRecord {
  id: string;
  participantName: string;
  phone: string;
  enrolledAt: string;
  amountPaidMga: number;
  paymentMethod: 'Gratuit' | 'MVola' | 'Orange Money' | 'Airtel Money' | 'Virement' | 'Espèces';
  linkedInvoiceNumber?: string;
}

export interface EntraideTrainingRecord {
  id: string;
  title: string;
  category: string;
  trainer: string;
  sessionDate: string;
  location: string;
  capacity: number;
  isPaid: boolean;
  feeMga: number;
  enrollments: EntraideEnrollmentRecord[];
}

export interface EntraideDistributionRecord {
  id: string;
  reference: string;
  itemName: string;
  category: string;
  beneficiaryGroup: string;
  region: string;
  quantityDistributed: number;
  unitLabel: string;
  unitValueMga: number;
  distributionDate: string;
  status: 'Planifiée' | 'En cours' | 'Distribuée';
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
  organizationStampUrl?: string;
  roles: OrgRoleDefinition[];
  members: OrgMemberRecord[];
  employees: EmployeeRecord[];
  leaves: LeaveRequestRecord[];
  invoices: InvoiceRecord[];
  leads: CrmLeadRecord[];
  inventory: InventoryItemRecord[];
  tasks: KanbanTaskRecord[];
  mealIndicators: MealIndicatorRecord[];
  mealLogs: MealAccountabilityLogRecord[];
  contracts: LegalContractRecord[];
  auditLogs: AuditLogRecord[];
  documents: DocumentExchangeRecord[];
  trainings: EntraideTrainingRecord[];
  distributions: EntraideDistributionRecord[];
  bigData: BigDataReport;
}

export interface AuthSessionRecord {
  token: string;
  organizationId: string;
  memberId: string;
  createdAt: string;
}

export interface MultiTenantStore {
  organizations: OrganizationWorkspace[];
  sessions: AuthSessionRecord[];
}

export const ALL_ERP_MODULES: ErpModuleKey[] = [
  'hr',
  'sales',
  'inventory',
  'projects',
  'finance',
  'bigdata',
  'documents',
  'entraide',
];

export const DEFAULT_MODULES_BY_STRUCTURE: Record<
  OrganizationWorkspace['structureType'],
  ErpModuleKey[]
> = {
  PME: ['hr', 'sales', 'inventory', 'projects', 'finance', 'bigdata', 'documents'],
  'Grande entreprise': ['hr', 'sales', 'inventory', 'projects', 'finance', 'bigdata', 'documents'],
  Startup: ['hr', 'sales', 'projects', 'finance', 'bigdata', 'documents'],
  ONG: ['hr', 'projects', 'finance', 'bigdata', 'documents', 'entraide'],
  Association: ['hr', 'projects', 'finance', 'documents', 'entraide'],
  Indépendant: ['sales', 'projects', 'finance', 'documents'],
};

export function generateAutoSignatureSvg(firstName: string): string {
  const clean = firstName.trim() || 'Signataire';
  let seed = 0;
  for (let i = 0; i < clean.length; i++) {
    seed = (seed * 31 + clean.charCodeAt(i)) % 1000;
  }
  const wave1 = 16 + (seed % 14);
  const wave2 = 42 - (seed % 12);
  const loopY = 14 + ((seed >> 2) % 15);
  return `M 12 42 C 26 ${wave1}, 44 ${wave2}, 62 28 C 78 ${loopY}, 94 46, 118 26 C 138 14, 158 44, 184 24 M 24 49 Q 108 42, 198 46`;
}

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
    documents_sign: actions(),
    entraide_social: actions(),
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
  hrPerms.documents_sign = { read: true, create: true, update: true, delete: false, approve: true };
  hrPerms.entraide_social = { read: true, create: true, update: true, delete: false, approve: true };

  const accPerms = createFullPermissions(false);
  accPerms.rh_paie = { read: true, create: false, update: false, delete: false, approve: false };
  accPerms.ventes_factures = { read: true, create: true, update: true, delete: false, approve: true };
  accPerms.achats_stocks = { read: true, create: false, update: false, delete: false, approve: true };
  accPerms.finance_juridique = { read: true, create: true, update: true, delete: false, approve: true };
  accPerms.bigdata_bi = { read: true, create: true, update: false, delete: false, approve: false };
  accPerms.documents_sign = { read: true, create: true, update: true, delete: false, approve: true };
  accPerms.entraide_social = { read: true, create: false, update: true, delete: false, approve: true };

  const salesPerms = createFullPermissions(false);
  salesPerms.ventes_factures = { read: true, create: true, update: true, delete: false, approve: false };
  salesPerms.crm = { read: true, create: true, update: true, delete: true, approve: false };
  salesPerms.achats_stocks = { read: true, create: false, update: false, delete: false, approve: false };
  salesPerms.projets_kanban = { read: true, create: true, update: true, delete: false, approve: false };
  salesPerms.documents_sign = { read: true, create: true, update: false, delete: false, approve: false };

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
  const laggingMealIndicators = (org.mealIndicators || []).filter((ind) => {
    const span = ind.targetValue - ind.baselineValue;
    if (span === 0) return false;
    const progress = ((ind.actualValue - ind.baselineValue) / span) * 100;
    return progress < 40;
  });
  if (laggingMealIndicators.length > 0) {
    anomalies.push({
      severity: 'warning',
      domain: 'Projets & MEAL',
      message: `${laggingMealIndicators.length} indicateur(s) MEAL sous 40% d’atteinte par rapport à la baseline/cible.`,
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
    (org.mealIndicators?.length || 0) * 640 +
    (org.mealLogs?.length || 0) * 320 +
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
const STORE_PATH = path.join(DATA_DIR, 'misainahub-multitenant-v5.json');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash?: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

function buildInitialOrganizations(): OrganizationWorkspace[] {
  return [];
}

let memoryCache: MultiTenantStore | null = null;

function ensureStoreLoaded(): MultiTenantStore {
  if (memoryCache) return memoryCache;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<MultiTenantStore>;
      if (parsed && Array.isArray(parsed.organizations)) {
        memoryCache = {
          organizations: parsed.organizations,
          sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        };
        return memoryCache;
      }
    }
  } catch (err) {
    console.warn('Fallback to clean multi-tenant store:', err);
  }
  memoryCache = { organizations: buildInitialOrganizations(), sessions: [] };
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

export function getOrganizationById(orgId?: string | null): OrganizationWorkspace | null {
  const store = ensureStoreLoaded();
  if (!orgId) return null;
  return store.organizations.find((o) => o.id === orgId) || null;
}

export function updateOrganization(
  orgId: string,
  mutator: (org: OrganizationWorkspace) => void
): OrganizationWorkspace {
  const store = ensureStoreLoaded();
  const nextStore = structuredClone(store);
  const target = nextStore.organizations.find((o) => o.id === orgId);
  if (!target) {
    throw new Error('Organisation introuvable.');
  }
  mutator(target);
  target.bigData = computeBigDataReport(target);
  persistStore(nextStore);
  return target;
}

export function createSessionForMember(organizationId: string, memberId: string): string {
  const store = ensureStoreLoaded();
  const nextStore = structuredClone(store);
  const token = crypto.randomBytes(32).toString('hex');
  nextStore.sessions.unshift({
    token,
    organizationId,
    memberId,
    createdAt: new Date().toISOString(),
  });
  nextStore.sessions = nextStore.sessions.slice(0, 200);
  persistStore(nextStore);
  return token;
}

export function resolveSessionToken(token?: string | null): {
  organization: OrganizationWorkspace;
  member: OrgMemberRecord;
  session: AuthSessionRecord;
} | null {
  if (!token) return null;
  const store = ensureStoreLoaded();
  const session = store.sessions.find((s) => s.token === token);
  if (!session) return null;
  const organization = store.organizations.find((o) => o.id === session.organizationId);
  if (!organization) return null;
  const member = organization.members.find((m) => m.id === session.memberId);
  if (!member || member.status === 'suspended') return null;
  return { organization, member, session };
}

export function revokeSessionToken(token?: string | null): void {
  if (!token) return;
  const store = ensureStoreLoaded();
  const nextStore = structuredClone(store);
  nextStore.sessions = nextStore.sessions.filter((s) => s.token !== token);
  persistStore(nextStore);
}

export function authenticateMemberByEmail(
  email: string,
  password: string
): { organization: OrganizationWorkspace; member: OrgMemberRecord; token: string } | null {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !password) return null;
  const store = ensureStoreLoaded();
  for (const org of store.organizations) {
    const member = org.members.find((m) => m.email.trim().toLowerCase() === normalized);
    if (member && member.status !== 'suspended' && verifyPassword(password, member.passwordHash)) {
      const token = createSessionForMember(org.id, member.id);
      return { organization: org, member, token };
    }
  }
  return null;
}

export function isEmailAlreadyRegistered(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  const store = ensureStoreLoaded();
  return store.organizations.some((org) =>
    org.members.some((m) => m.email.trim().toLowerCase() === normalized)
  );
}

export function createOrganizationWorkspace(input: {
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPassword: string;
  structureType: OrganizationWorkspace['structureType'];
  city: string;
  nif?: string;
  enabledModules?: ErpModuleKey[];
}): { organization: OrganizationWorkspace; member: OrgMemberRecord; token: string } {
  const store = ensureStoreLoaded();
  const nextStore = structuredClone(store);
  const cleanSlug = input.companyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const id = `org-${cleanSlug || 'entreprise'}-${Date.now().toString().slice(-4)}`;
  const today = new Date().toISOString().slice(0, 10);
  const normalizedEmail = input.ownerEmail.trim().toLowerCase();

  const selectedModules =
    input.enabledModules && input.enabledModules.length > 0
      ? input.enabledModules
      : DEFAULT_MODULES_BY_STRUCTURE[input.structureType] || ALL_ERP_MODULES;

  const ownerMember: OrgMemberRecord = {
    id: `mem-${Date.now()}`,
    fullName: input.ownerName.trim(),
    email: normalizedEmail,
    passwordHash: hashPassword(input.ownerPassword),
    roleId: 'role-owner',
    department: 'Direction Générale',
    status: 'active',
    joinedAt: today,
  };

  const newOrg: OrganizationWorkspace = {
    id,
    slug: cleanSlug || id,
    name: input.companyName.trim(),
    structureType: input.structureType,
    city: input.city.trim() || 'Antananarivo',
    nif: input.nif?.trim() || '',
    stat: '',
    plan: 'premium',
    trialDaysRemaining: 7,
    ownerEmail: normalizedEmail,
    createdAt: today,
    enabledModules: selectedModules,
    roles: buildDefaultRoles(),
    members: [ownerMember],
    employees: [],
    leaves: [],
    invoices: [],
    leads: [],
    inventory: [],
    tasks: [],
    mealIndicators: [],
    mealLogs: [],
    contracts: [],
    auditLogs: [
      {
        id: `aud-${Date.now()}`,
        actorName: input.ownerName.trim(),
        actorRole: 'Propriétaire / Administrateur',
        serviceName: 'auth-service',
        action: 'Nouvel espace privé créé',
        resourceRef: `${input.companyName.trim()} (${input.structureType}) · ${selectedModules.length} modules`,
        createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
      },
    ],
    documents: [],
    trainings: [],
    distributions: [],
    bigData: {} as BigDataReport,
  };

  newOrg.bigData = computeBigDataReport(newOrg);
  const token = crypto.randomBytes(32).toString('hex');
  nextStore.organizations.unshift(newOrg);
  nextStore.sessions.unshift({
    token,
    organizationId: newOrg.id,
    memberId: ownerMember.id,
    createdAt: new Date().toISOString(),
  });
  persistStore(nextStore);
  return { organization: newOrg, member: ownerMember, token };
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

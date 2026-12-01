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

export interface OrgMember {
  id: string;
  fullName: string;
  email: string;
  roleId: string;
  department: string;
  status: 'active' | 'invited' | 'suspended';
  joinedAt: string;
}

export interface OrganizationDirectoryItem {
  id: string;
  name: string;
  structureType: 'PME' | 'Grande entreprise' | 'Startup' | 'ONG' | 'Association' | 'Indépendant';
  city: string;
  nif: string;
  plan: 'gratuit' | 'pro' | 'premium';
  enabledModules: ErpModuleKey[];
  membersCount: number;
  employeesCount: number;
  members: Array<{
    id: string;
    fullName: string;
    email: string;
    roleId: string;
    roleName: string;
    status: string;
  }>;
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

export interface PayrollBracket {
  label: string;
  ratePercent: number;
  taxableSliceMga: number;
  taxMga: number;
}

export interface PayrollBreakdown {
  grossSalaryMga: number;
  cnapsBaseMga: number;
  cnapsEmployeeMga: number;
  cnapsEmployerMga: number;
  ostieEmployeeMga: number;
  ostieEmployerMga: number;
  fmfpEmployerMga: number;
  taxableBaseMga: number;
  irsaGrossMga: number;
  dependentsReductionMga: number;
  irsaNetMga: number;
  netPayableMga: number;
  totalEmployerCostMga: number;
  brackets: PayrollBracket[];
}

export interface EmployeePayrollEntry {
  employeeId: string;
  matricule: string;
  fullName: string;
  department: string;
  breakdown: PayrollBreakdown;
}

export interface Employee {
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

export interface LeaveRequest {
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

export interface Invoice {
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

export interface CrmLead {
  id: string;
  companyName: string;
  contactName: string;
  phone: string;
  city: string;
  stage: 'Prospection' | 'Qualification' | 'Devis envoyé' | 'Négociation' | 'Gagné';
  estimatedValueMga: number;
}

export interface InventoryItem {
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

export interface KanbanTask {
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

export interface MealIndicator {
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

export interface MealAccountabilityLog {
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

export interface LegalContract {
  id: string;
  title: string;
  counterparty: string;
  category: string;
  expiresAt: string;
  status: 'Conforme' | 'À renouveler' | 'En révision';
}

export interface AuditLog {
  id: string;
  actorName: string;
  actorRole: string;
  serviceName: string;
  action: string;
  resourceRef: string;
  createdAt: string;
}

export interface DocumentExchangeItem {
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

export interface EntraideEnrollment {
  id: string;
  participantName: string;
  phone: string;
  enrolledAt: string;
  amountPaidMga: number;
  paymentMethod: 'Gratuit' | 'MVola' | 'Orange Money' | 'Airtel Money' | 'Virement' | 'Espèces';
  linkedInvoiceNumber?: string;
}

export interface EntraideTraining {
  id: string;
  title: string;
  category: string;
  trainer: string;
  sessionDate: string;
  location: string;
  capacity: number;
  isPaid: boolean;
  feeMga: number;
  enrollments: EntraideEnrollment[];
}

export interface EntraideDistribution {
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

export interface ErpStatePayload {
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
  members: OrgMember[];
  employees: Employee[];
  leaves: LeaveRequest[];
  invoices: Invoice[];
  leads: CrmLead[];
  inventory: InventoryItem[];
  tasks: KanbanTask[];
  mealIndicators?: MealIndicator[];
  mealLogs?: MealAccountabilityLog[];
  contracts: LegalContract[];
  auditLogs: AuditLog[];
  documents: DocumentExchangeItem[];
  trainings: EntraideTraining[];
  distributions: EntraideDistribution[];
  bigData: BigDataReport;
  payrollByEmployee: EmployeePayrollEntry[];
}

export interface MicroserviceHealth {
  id: string;
  port: number;
  schema: string;
  status: string;
  responsibilities: string;
}

export interface HealthPayload {
  gateway: string;
  platform?: string;
  status: string;
  uptimeSeconds: number;
  databaseEngine: string;
  services: MicroserviceHealth[];
}

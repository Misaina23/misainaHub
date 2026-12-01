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
  dueDate: string;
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
  roles: OrgRoleDefinition[];
  members: OrgMember[];
  employees: Employee[];
  leaves: LeaveRequest[];
  invoices: Invoice[];
  leads: CrmLead[];
  inventory: InventoryItem[];
  tasks: KanbanTask[];
  contracts: LegalContract[];
  auditLogs: AuditLog[];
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
  developer: string;
  status: string;
  uptimeSeconds: number;
  databaseEngine: string;
  services: MicroserviceHealth[];
}

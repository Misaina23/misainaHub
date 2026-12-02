import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  getPlatformPlan,
  isPlatformPlanId,
  type PlatformPlanId,
} from '../../shared/platformPlans.ts';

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
  employeeId?: string;
}

export type HrContractType =
  | 'CDI'
  | 'CDD'
  | 'Stagiaire'
  | 'Stage'
  | 'Fonctionnaire'
  | 'Agent public (ECD/EFA)'
  | 'Consultant';

export interface EmployeeRecord {
  id: string;
  matricule: string;
  fullName: string;
  department: string;
  jobTitle: string;
  contractType: HrContractType;
  grossSalaryMga: number;
  dependents: number;
  cnapsNumber: string;
  ostieNumber: string;
  hireDate: string;
  status: 'active' | 'on_leave' | 'inactive';
  memberId?: string;
}

export interface AttendanceRuleConfig {
  scheduleStart: string;
  scheduleEnd: string;
  toleranceMinutes: number;
}

export type AttendanceStatusValue = 'present' | 'late' | 'absent' | 'on_leave' | 'incomplete';

export interface AttendanceEventRecord {
  id: string;
  employeeId: string;
  employeeMatricule: string;
  employeeName: string;
  eventType: 'entry' | 'exit';
  date: string;
  time: string;
  occurredAt: string;
  recordedBy: string;
  source: 'Badge / Matricule' | 'Manuel';
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeMatricule: string;
  employeeName: string;
  date: string;
  firstEntry: string | null;
  lastExit: string | null;
  entryRecordedBy: string | null;
  exitRecordedBy: string | null;
  workedMinutes: number;
  lateMinutes: number;
  overtimeMinutes: number;
  status: AttendanceStatusValue;
  statusLabel: string;
  notes?: string;
}

export interface HrContractRecord {
  id: string;
  reference: string;
  employeeId: string;
  employeeMatricule: string;
  employeeName: string;
  contractType: HrContractType;
  publicEquivalentGrade?: string;
  startDate: string;
  endDate?: string;
  trialPeriodDays: number;
  status: 'Actif' | 'Période d’essai' | 'En passation' | 'Rupture / Clôturé';
  renewalCount: number;
  terminationReason?: string;
  terminationDate?: string;
  handoverToEmployeeId?: string;
  handoverToEmployeeName?: string;
  notes?: string;
  linkedDocumentId?: string;
  linkedDocumentRef?: string;
  updatedAt: string;
}

export interface ServiceAssetRecord {
  id: string;
  assetCode: string;
  name: string;
  category:
    | 'Ordinateur / IT'
    | 'Moto / Véhicule'
    | 'Smartphone / Téléphonie'
    | 'Badge / Clés'
    | 'Accessoire / Équipement';
  serialOrPlate?: string;
  condition: 'Neuf' | 'Bon' | 'Usagé' | 'À réparer';
  returnPolicy: 'À rendre' | 'Non restituable';
  status: 'Disponible' | 'Attribué' | 'Restitué' | 'Clôturé (non restituable)';
  assignedEmployeeId?: string;
  assignedEmployeeName?: string;
  assignedEmployeeMatricule?: string;
  assignedAt?: string;
  returnedAt?: string;
  linkedInventorySku?: string;
  linkedDocumentId?: string;
  linkedDocumentRef?: string;
  notes?: string;
  history: Array<{ date: string; action: string; actor: string; note?: string }>;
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
  interimName?: string;
  createdAt?: string;
}

export interface MeetingRecord {
  id: string;
  reference: string;
  title: string;
  category: 'Direction' | 'Équipe RH' | 'Terrain MEAL' | 'Service Public' | 'Point Client';
  date: string;
  startTime: string;
  endTime: string;
  mode: 'Présentiel' | 'Visioconférence' | 'Hybride';
  locationOrLink: string;
  organizerName: string;
  organizerMemberId?: string;
  agenda: string;
  pvSummary?: string;
  status: 'Planifiée' | 'En cours' | 'Terminée';
  rsvps: Array<{
    memberId: string;
    memberName: string;
    response: 'Présent' | 'En ligne' | 'Excusé';
    respondedAt: string;
  }>;
  createdAt: string;
}

export interface MobileNotificationRecord {
  id: string;
  title: string;
  body: string;
  category: 'conge' | 'badge' | 'document' | 'reunion' | 'rh' | 'client' | 'platform';
  recipientMemberId?: string;
  recipientRoleIds?: string[];
  recipientName?: string;
  readByMemberIds: string[];
  actionTarget?: string;
  resourceRef?: string;
  createdAt: string;
}

export interface InvoiceLineItem {
  inventoryItemId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPriceMga: number;
  lineTotalMga: number;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  clientName: string;
  clientMemberId?: string;
  clientNif: string;
  discountPercent?: number;
  subtotalHtMga: number;
  tvaMga: number;
  totalTtcMga: number;
  amountPaidMga?: number;
  paymentMethod: 'MVola' | 'Orange Money' | 'Airtel Money' | 'Virement' | 'Espèces';
  paymentReference: string;
  status: 'paid' | 'pending' | 'overdue' | 'cancelled';
  issuedAt: string;
  dueAt: string;
  items?: InvoiceLineItem[];
  stockDeducted?: boolean;
  linkedQuoteNumber?: string;
  linkedDocumentId?: string;
  linkedDocumentRef?: string;
  projectName?: string;
  notes?: string;
}

export interface RentalListingRecord {
  id: string;
  reference: string;
  type: 'logement' | 'transport';
  title: string;
  description: string;
  priceMga: number;
  billingPeriod: 'jour' | 'mois' | 'trajet';
  availability: 'available' | 'unavailable';
  propertyNumber?: string;
  vehicleType?: 'Moto' | 'Voiture' | 'Autre';
  includesDriver?: boolean;
  capacity?: number;
  createdAt: string;
}

export interface RentalLeaseRecord {
  id: string;
  clientRequestId?: string;
  listingId: string;
  tenantMemberId: string;
  tenantName: string;
  startsAt: string;
  endsAt?: string;
  billingPeriod: 'jour' | 'mois' | 'trajet';
  priceMga: number;
  status: 'active' | 'ended';
  notes?: string;
  createdAt: string;
}

export interface ClientServiceRequestRecord {
  id: string;
  memberId: string;
  memberName: string;
  type: 'availability' | 'neighboring-room' | 'transport-booking';
  listingId?: string;
  message: string;
  desiredDate?: string;
  desiredEndDate?: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  adminResponse?: string;
  createdAt: string;
}

export interface ClientPaymentSubmissionRecord {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  memberId: string;
  memberName: string;
  amountMga: number;
  paymentMethod: InvoiceRecord['paymentMethod'];
  paymentReference: string;
  status: 'pending' | 'accepted' | 'rejected';
  note?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface SalesQuoteRecord {
  id: string;
  quoteNumber: string;
  clientName: string;
  clientNif: string;
  discountPercent?: number;
  subtotalHtMga: number;
  tvaMga: number;
  totalTtcMga: number;
  validUntil: string;
  status: 'Brouillon' | 'Envoyé' | 'Accepté' | 'Refusé' | 'Converti en facture';
  items?: InvoiceLineItem[];
  convertedInvoiceNumber?: string;
  linkedLeadId?: string;
  linkedDocumentId?: string;
  linkedDocumentRef?: string;
  projectName?: string;
  notes?: string;
  createdAt: string;
}

export interface StockMovementRecord {
  id: string;
  inventoryItemId: string;
  sku: string;
  itemName: string;
  type: 'Entrée / Réappro' | 'Sortie Vente' | 'Retour Vente' | 'Dotation RH' | 'Retour RH';
  quantityDelta: number;
  balanceAfter: number;
  reference: string;
  actorName: string;
  createdAt: string;
}

export interface CrmLeadRecord {
  id: string;
  companyName: string;
  contactName: string;
  phone: string;
  city: string;
  stage: 'Prospection' | 'Qualification' | 'Devis envoyé' | 'Négociation' | 'Gagné';
  estimatedValueMga: number;
  notes?: string;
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

export interface MealProjectRecord {
  id: string;
  code: string;
  title: string;
  donorOrPartner: string;
  zone: string;
  managerName: string;
  managerEmployeeId?: string;
  startDate: string;
  endDate: string;
  budgetMga: number;
  status: 'Planifié' | 'En cours' | 'Clôturé';
  objective: string;
  createdAt: string;
}

export interface MealActivityRecord {
  id: string;
  code: string;
  projectId: string;
  projectName: string;
  title: string;
  description?: string;
  logicalLevel: 'Activité' | 'Produit (Output)' | 'Effet (Outcome)';
  indicatorId?: string;
  indicatorCode?: string;
  targetValue: number;
  unitLabel: string;
  responsible: string;
  startDate?: string;
  dueDate?: string;
  status: 'Planifiée' | 'En cours' | 'Réalisée' | 'En retard';
}

export interface MealActivityReportRecord {
  id: string;
  reference: string;
  projectId: string;
  projectName: string;
  activityId?: string;
  activityCode?: string;
  activityTitle?: string;
  indicatorId?: string;
  indicatorCode?: string;
  title: string;
  reportDate: string;
  periodLabel: string;
  participantsReached: number;
  unitsDelivered: number;
  findingsSummary: string;
  challenges?: string;
  recommendations?: string;
  submittedBy: string;
  status: 'Soumis' | 'Validé MEAL' | 'Visé Direction';
  linkedDocumentId?: string;
  linkedDocumentRef?: string;
  mealSynced?: boolean;
}

export interface KanbanTaskRecord {
  id: string;
  projectId?: string;
  projectName: string;
  activityId?: string;
  activityCode?: string;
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
  projectId?: string;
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
  projectId?: string;
  projectName: string;
  activityId?: string;
  activityCode?: string;
  logType: 'Retour bénéficiaire' | 'Leçon apprise' | 'Évaluation terrain' | 'Plainte / Correction';
  channel: string;
  summary: string;
  correctiveAction: string;
  recordedBy: string;
  recordedAt: string;
  status: 'Ouvert' | 'En traitement' | 'Clôturé';
}

export type FundingType =
  | 'Bailleur ONG'
  | 'Don privé'
  | 'Subvention publique'
  | 'Dotation budgétaire'
  | 'Cotisation / Fonds propres'
  | 'Autre revenu';

export interface FundingSourceRecord {
  id: string;
  reference: string;
  title: string;
  fundingType: FundingType;
  donorOrSource: string;
  projectName?: string;
  pledgedAmountMga: number;
  receivedAmountMga: number;
  channel: 'Virement' | 'MVola' | 'Orange Money' | 'Airtel Money' | 'Espèces' | 'Trésor Public';
  paymentReference?: string;
  startDate: string;
  endDate?: string;
  status: 'Promis' | 'Reçu partiellement' | 'Encaissé' | 'Clôturé';
  notes?: string;
  createdAt: string;
}

export type ExpenseCategory =
  | 'Prestataire local'
  | 'Activité terrain / MEAL'
  | 'Achat / Logistique'
  | 'Personnel / Indemnité'
  | 'Fonctionnement'
  | 'Fiscalité / Redevance';

export interface FinanceExpenseRecord {
  id: string;
  reference: string;
  label: string;
  category: ExpenseCategory;
  pcgAccount: string;
  amountMga: number;
  beneficiary: string;
  paymentMethod: 'Virement' | 'MVola' | 'Orange Money' | 'Airtel Money' | 'Espèces';
  paymentReference?: string;
  expenseDate: string;
  fundingSourceId?: string;
  fundingSourceTitle?: string;
  projectName?: string;
  legalContractId?: string;
  legalContractRef?: string;
  status: 'Engagée' | 'Payée';
  createdAt: string;
}

export type LegalContractKind =
  | 'Prestataire local'
  | 'Offre / Appel d’offres'
  | 'Convention Partenaire'
  | 'Convention Bailleur / Subvention'
  | 'Bail / Autre';

export interface LegalContractRecord {
  id: string;
  reference?: string;
  contractKind?: LegalContractKind;
  title: string;
  counterparty: string;
  category: string;
  amountMga?: number;
  startDate?: string;
  expiresAt: string;
  projectName?: string;
  fundingSourceId?: string;
  linkedDocumentId?: string;
  linkedDocumentRef?: string;
  notes?: string;
  status: 'Conforme' | 'À renouveler' | 'En révision' | 'Clôturé';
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

export interface BigDataColumnProfile {
  originalHeader: string;
  sourceHeader?: string | null;
  cleanKey: string;
  cleanLabel: string;
  semanticType:
    | 'date'
    | 'currency_amount'
    | 'numeric_metric'
    | 'category'
    | 'entity_name'
    | 'location'
    | 'identifier'
    | 'boolean'
    | 'text';
  cleaningRule: string;
  nullCount: number;
  uniqueCount: number;
}

export interface BigDataAgentStep {
  stepNumber: number;
  agentPhase:
    | 'Ingestion'
    | 'Profilage IA'
    | 'Nettoyage & Normalisation'
    | 'Calcul BI & Anomalies';
  status: 'completed' | 'warning';
  detail: string;
}

export interface BigDataKpiItem {
  label: string;
  valueFormatted: string;
  rawValue: number;
  columnKey: string;
  subtitle: string;
}

export interface BigDataChartSpec {
  id: string;
  title: string;
  chartType: 'bar' | 'line' | 'donut';
  groupByColumn: string;
  metricColumn: string;
  aggregation: 'sum' | 'avg' | 'count';
  insight: string;
  series: Array<{ label: string; value: number; formattedValue: string }>;
}

export interface BigDataDatasetRecord {
  id: string;
  fileName: string;
  sheetName: string;
  availableSheets: string[];
  domain: string;
  uploadedAt: string;
  uploadedBy: string;
  executiveSummary: string;
  agentSteps: BigDataAgentStep[];
  qualityReport: {
    totalRawRows: number;
    cleanedRowsCount: number;
    skippedEmptyOrTotalRows: number;
    duplicatesRemoved: number;
    cellsNormalized: number;
    missingValuesHandled: number;
    headerRowDetected: number;
    rowsTruncated?: number;
  };
  anomalies: Array<{
    severity: 'info' | 'warning' | 'critical';
    title: string;
    detail: string;
  }>;
  columns: BigDataColumnProfile[];
  kpis: BigDataKpiItem[];
  charts: BigDataChartSpec[];
  cleanedRows: Array<Record<string, string | number | boolean | null>>;
  qaHistory: Array<{
    id: string;
    question: string;
    answer: string;
    askedBy: string;
    askedAt: string;
  }>;
}

export interface DocumentExchangeRecord {
  id: string;
  reference: string;
  title: string;
  category: string;
  targetType: 'Client' | 'Établissement public' | 'Employé / Personnel RH' | 'Interne';
  counterparty: string;
  summaryContent: string;
  fileName: string;
  status:
    | 'En attente de visa'
    | 'Visé Organisation (Attente Employé)'
    | 'Signé par Employé (Attente Visa)'
    | 'Signé & Tamponné';
  createdAt: string;
  employeeId?: string;
  employeeMatricule?: string;
  employeeName?: string;
  hrContractId?: string;
  serviceAssetId?: string;
  requiresEmployeeSignature?: boolean;
  signedByFirstName?: string;
  signedByFullName?: string;
  signedAt?: string;
  signatureSvgPath?: string;
  stampApplied?: boolean;
  stampImageUrl?: string;
  verificationHash?: string;
  employeeSignedByFirstName?: string;
  employeeSignedByFullName?: string;
  employeeSignedAt?: string;
  employeeSignatureSvgPath?: string;
  employeeVerificationHash?: string;
  isPeerExchange?: boolean;
  senderMemberId?: string;
  senderName?: string;
  recipientMemberId?: string;
  recipientName?: string;
  peerNote?: string;
  peerAcknowledgedAt?: string;
  attachmentDataUrl?: string;
}

export type EntraideDistributionType =
  | 'Don cash (Transfert monétaire)'
  | 'AGR (Activité Génératrice de Revenus)'
  | 'Articles scolaires'
  | 'Semences & Intrants agricoles'
  | 'Aide alimentaire'
  | 'Kit Santé / WASH'
  | 'Autre dotation';

export interface EntraideEnrollmentRecord {
  id: string;
  participantName: string;
  participantType?: 'Bénéficiaire externe' | 'Employé / Personnel RH' | 'Partenaire local';
  employeeId?: string;
  employeeMatricule?: string;
  locality?: string;
  phone: string;
  enrolledAt: string;
  attendanceStatus?: 'Inscrit' | 'Présent / Certifié' | 'Absent';
  amountPaidMga: number;
  paymentMethod: 'Gratuit' | 'MVola' | 'Orange Money' | 'Airtel Money' | 'Virement' | 'Espèces';
  paymentReference?: string;
  linkedInvoiceNumber?: string;
}

export interface EntraideTrainingRecord {
  id: string;
  title: string;
  category: string;
  trainer: string;
  trainerEmployeeId?: string;
  trainerMatricule?: string;
  trainerDepartment?: string;
  sessionDate: string;
  location: string;
  capacity: number;
  isPaid: boolean;
  feeMga: number;
  projectId?: string;
  projectName?: string;
  activityId?: string;
  activityCode?: string;
  mealIndicatorId?: string;
  mealIndicatorCode?: string;
  autoSyncMeal?: boolean;
  enrollments: EntraideEnrollmentRecord[];
}

export interface EntraideDistributionRecord {
  id: string;
  reference: string;
  distributionType?: EntraideDistributionType;
  itemName: string;
  category: string;
  beneficiaryGroup: string;
  region: string;
  quantityDistributed: number;
  unitLabel: string;
  unitValueMga: number;
  distributionDate: string;
  status: 'Planifiée' | 'En cours' | 'Distribuée';
  responsibleEmployeeId?: string;
  responsibleName?: string;
  responsibleMatricule?: string;
  projectId?: string;
  projectName?: string;
  activityId?: string;
  activityCode?: string;
  mealIndicatorId?: string;
  mealIndicatorCode?: string;
  autoSyncMeal?: boolean;
  fundingSourceId?: string;
  fundingSourceTitle?: string;
  paymentMethod?: 'Nature' | 'Espèces' | 'MVola' | 'Orange Money' | 'Airtel Money' | 'Virement';
  paymentReference?: string;
  linkedExpenseRef?: string;
  mealSynced?: boolean;
}

export interface OrganizationWorkspace {
  id: string;
  slug: string;
  name: string;
  structureType:
    | 'PME'
    | 'Grande entreprise'
    | 'Startup'
    | 'Établissement public'
    | 'ONG'
    | 'Association'
    | 'Indépendant';
  city: string;
  nif: string;
  stat: string;
  plan: PlatformPlanId;
  trialDaysRemaining: number;
  isPlatformOrganization?: boolean;
  platformStatus?: 'pending' | 'active' | 'suspended' | 'rejected' | 'archived';
  platformSubscriptionStatus?: 'trial' | 'pending' | 'paid' | 'overdue';
  platformSubscriptionAmountMga?: number;
  platformSubscriptionExpiresAt?: string;
  platformPaymentReference?: string;
  platformMvolaStatus?: string;
  platformPaymentPhone?: string;
  platformPaymentCorrelationId?: string;
  platformAdminNote?: string;
  platformLastExpiryNotificationMonth?: string;
  ownerEmail: string;
  createdAt: string;
  enabledModules: ErpModuleKey[];
  organizationStampUrl?: string;
  roles: OrgRoleDefinition[];
  members: OrgMemberRecord[];
  employees: EmployeeRecord[];
  leaves: LeaveRequestRecord[];
  attendanceRule?: AttendanceRuleConfig;
  attendanceEvents?: AttendanceEventRecord[];
  attendanceRecords?: AttendanceRecord[];
  hrContracts?: HrContractRecord[];
  serviceAssets?: ServiceAssetRecord[];
  meetings?: MeetingRecord[];
  notifications?: MobileNotificationRecord[];
  invoices: InvoiceRecord[];
  rentalListings?: RentalListingRecord[];
  rentalLeases?: RentalLeaseRecord[];
  clientServiceRequests?: ClientServiceRequestRecord[];
  clientPaymentSubmissions?: ClientPaymentSubmissionRecord[];
  quotes?: SalesQuoteRecord[];
  leads: CrmLeadRecord[];
  inventory: InventoryItemRecord[];
  stockMovements?: StockMovementRecord[];
  tasks: KanbanTaskRecord[];
  mealProjects?: MealProjectRecord[];
  mealActivities?: MealActivityRecord[];
  mealActivityReports?: MealActivityReportRecord[];
  mealIndicators: MealIndicatorRecord[];
  mealLogs: MealAccountabilityLogRecord[];
  fundingSources?: FundingSourceRecord[];
  financeExpenses?: FinanceExpenseRecord[];
  contracts: LegalContractRecord[];
  auditLogs: AuditLogRecord[];
  documents: DocumentExchangeRecord[];
  trainings: EntraideTrainingRecord[];
  distributions: EntraideDistributionRecord[];
  bigDataDatasets?: BigDataDatasetRecord[];
  bigData: BigDataReport;
}

export interface AuthSessionRecord {
  token: string;
  organizationId: string;
  memberId: string;
  createdAt: string;
  expiresAt?: string;
  clientType?: 'web' | 'mobile';
}

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function madagascarTodayISO(now: Date = new Date()): string {
  // Madagascar is UTC+3 year-round. Derive the local calendar date deterministically.
  const madagascar = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  return madagascar.toISOString().slice(0, 10);
}

export function madagascarNowStamp(now: Date = new Date()): string {
  const madagascar = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  return madagascar.toISOString().replace('T', ' ').slice(0, 19);
}

// Returns true when a MEAL indicator unit represents a countable quantity
// (participants, items, sessions...). Percentage/rate units must not receive
// raw count increments from activity reports, trainings or distributions.
export function isCountUnit(unit: string | undefined | null): boolean {
  const u = normalizeUnit(unit);
  if (!u) return true;
  if (u === '%' || u === 'pct' || u === 'percent' || u === 'pourcentage') return false;
  if (/(%|pourcent|percent|taux|rate)/.test(u)) return false;
  return true;
}

function normalizeUnit(unit: string | undefined | null): string {
  return String(unit || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

// Compute the next monotonic sequence number from existing references so that
// deletions never cause duplicate codes (e.g. MH-003, FAC-2026-0101, FIN-2026-001).
export function nextSequenceFromRefs(
  refs: Array<string | undefined | null>,
  fallbackStart = 1
): number {
  let max = 0;
  for (const ref of refs) {
    if (!ref) continue;
    const match = String(ref).match(/(\d+)\s*$/);
    if (match) {
      const value = parseInt(match[1], 10);
      if (Number.isFinite(value) && value > max) max = value;
    }
  }
  return max + 1 || fallbackStart;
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
  salesPerms.documents_sign = { read: true, create: true, update: true, delete: false, approve: true };

  const employeePerms = createFullPermissions(false);
  employeePerms.rh_paie = { read: true, create: false, update: false, delete: false, approve: false };
  employeePerms.conges = { read: true, create: true, update: false, delete: false, approve: false };
  employeePerms.projets_kanban = { read: true, create: false, update: true, delete: false, approve: false };
  employeePerms.documents_sign = { read: true, create: true, update: false, delete: false, approve: false };
  employeePerms.entraide_social = { read: true, create: false, update: false, delete: false, approve: false };

  const securityPerms = createFullPermissions(false);
  securityPerms.rh_paie = { read: true, create: true, update: false, delete: false, approve: false };
  securityPerms.documents_sign = { read: true, create: true, update: false, delete: false, approve: false };

  const clientPerms = createFullPermissions(false);
  clientPerms.ventes_factures = { read: true, create: false, update: false, delete: false, approve: false };
  clientPerms.projets_kanban = { read: true, create: false, update: false, delete: false, approve: false };
  clientPerms.documents_sign = { read: true, create: true, update: false, delete: false, approve: false };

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
    {
      id: 'role-employee',
      name: 'Employé / Collaborateur',
      description: 'Espace mobile employé : QR Pass oubli badge, congés, paie, échanges collègues & réunions.',
      isSystem: false,
      permissions: employeePerms,
    },
    {
      id: 'role-security',
      name: 'Sécurité / Accueil (Scan Badge & QR)',
      description: 'Poste de contrôle dédié au scan des badges et QR codes de secours à l’entrée/sortie.',
      isSystem: false,
      permissions: securityPerms,
    },
    {
      id: 'role-client',
      name: 'Client / Partenaire Externe',
      description: 'Accès restreint aux factures, documents à signer et réunions de suivi.',
      isSystem: false,
      permissions: clientPerms,
    },
  ];
}

export function computeBigDataReport(org: OrganizationWorkspace): BigDataReport {
  const paidInvoices = org.invoices.filter((i) => i.status === 'paid');
  const monthlyPaid = paidInvoices.reduce((s, i) => s + i.totalTtcMga, 0);
  const receivedFundings = (org.fundingSources || []).reduce((s, f) => s + f.receivedAmountMga, 0);
  const paidExpenses = (org.financeExpenses || [])
    .filter((e) => e.status === 'Payée')
    .reduce((s, e) => s + e.amountMga, 0);
  const pipelineWeighted = Math.round(
    org.leads.reduce((s, l) => s + l.estimatedValueMga * 0.45, 0)
  );
  const monthlyPayroll = org.employees.reduce((s, e) => s + e.grossSalaryMga * 1.19, 0);

  const channelTotals = new Map<string, number>();
  for (const inv of org.invoices) {
    if (inv.status === 'cancelled') continue;
    channelTotals.set(
      inv.paymentMethod,
      (channelTotals.get(inv.paymentMethod) || 0) + inv.totalTtcMga
    );
  }
  for (const fund of org.fundingSources || []) {
    if (fund.receivedAmountMga > 0) {
      channelTotals.set(
        fund.channel,
        (channelTotals.get(fund.channel) || 0) + fund.receivedAmountMga
      );
    }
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
  const renewingContracts = org.contracts.filter((c) => c.status === 'À renouveler');
  if (renewingContracts.length > 0) {
    anomalies.push({
      severity: 'warning',
      domain: 'Finance & Juridique',
      message: `${renewingContracts.length} contrat(s) prestataire/partenaire à renouveler ou échu(s).`,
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
    (org.fundingSources?.length || 0) * 720 +
    (org.financeExpenses?.length || 0) * 510 +
    org.auditLogs.length * 410 +
    12500;

  return {
    lastAggregatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    eventsProcessed24h: baseEvents,
    dataVolumeMb: Number((baseEvents * 0.018).toFixed(1)),
    projectedCashflow90dMga: Math.round(
      (monthlyPaid + receivedFundings - paidExpenses - monthlyPayroll) * 3 + pipelineWeighted
    ),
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

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.resolve(process.cwd(), '.data'));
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
  if (fs.existsSync(STORE_PATH)) {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<MultiTenantStore>;
    if (!parsed || !Array.isArray(parsed.organizations)) {
      throw new Error(`Le fichier de données ${STORE_PATH} ne contient pas un espace valide.`);
    }
    let migratedLegacySubscription = false;
    const organizations = parsed.organizations.map((org) => {
      const hadFreePlan = (org as { plan?: unknown }).plan === 'gratuit';
      const hadTrial = !org.isPlatformOrganization && org.platformSubscriptionStatus === 'trial';
      const currentPlan = hadFreePlan ? 'essentiel' : org.plan;
      const missingPrice =
        !org.isPlatformOrganization &&
        (!Number.isFinite(org.platformSubscriptionAmountMga) ||
          (org.platformSubscriptionAmountMga || 0) <= 0);
      const needsPrice = missingPrice && isPlatformPlanId(currentPlan);
      if (!hadFreePlan && !hadTrial && !needsPrice) return org;
      migratedLegacySubscription = true;
      return {
        ...org,
        ...(hadFreePlan ? { plan: 'essentiel' as const } : {}),
        ...(needsPrice ? { platformSubscriptionAmountMga: getPlatformPlan(currentPlan).monthlyMga } : {}),
        ...(hadTrial ? { platformSubscriptionStatus: 'pending' as const } : {}),
        trialDaysRemaining: org.isPlatformOrganization ? org.trialDaysRemaining : 0,
      };
    });
    memoryCache = {
      organizations,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    };
    if (migratedLegacySubscription) persistStore(memoryCache);
    return memoryCache;
  }

  const initialStore = { organizations: buildInitialOrganizations(), sessions: [] };
  persistStore(initialStore);
  return initialStore;
}

function persistStore(store: MultiTenantStore): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tempPath, STORE_PATH);
  memoryCache = store;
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
  if (target.platformStatus && target.platformStatus !== 'active') {
    nextStore.sessions = nextStore.sessions.filter((session) => session.organizationId !== orgId);
  }
  persistStore(nextStore);
  return target;
}

export function updatePlatformOrganization(
  orgId: string,
  mutator: (org: OrganizationWorkspace) => void
): OrganizationWorkspace {
  const store = ensureStoreLoaded();
  const nextStore = structuredClone(store);
  const target = nextStore.organizations.find((org) => org.id === orgId);
  if (!target) throw new Error('Organisation introuvable.');
  mutator(target);
  if (target.platformStatus && target.platformStatus !== 'active') {
    nextStore.sessions = nextStore.sessions.filter((session) => session.organizationId !== orgId);
  }
  persistStore(nextStore);
  return target;
}

export function deletePlatformOrganization(orgId: string): void {
  const store = ensureStoreLoaded();
  const nextStore = structuredClone(store);
  const target = nextStore.organizations.find((org) => org.id === orgId);
  if (!target) throw new Error('Organisation introuvable.');
  if (target.isPlatformOrganization) {
    throw new Error('L’espace MisainaHUB ne peut pas être supprimé depuis la gestion plateforme.');
  }
  nextStore.organizations = nextStore.organizations.filter((org) => org.id !== orgId);
  nextStore.sessions = nextStore.sessions.filter((session) => session.organizationId !== orgId);
  persistStore(nextStore);
}

export function createSessionForMember(
  organizationId: string,
  memberId: string,
  clientType: 'web' | 'mobile' = 'web'
): string {
  const store = ensureStoreLoaded();
  const nextStore = structuredClone(store);
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  nextStore.sessions.unshift({
    token,
    organizationId,
    memberId,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS).toISOString(),
    clientType,
  });
  // Prune only expired sessions instead of evicting the oldest active session across tenants.
  nextStore.sessions = nextStore.sessions.filter(
    (s) => !s.expiresAt || new Date(s.expiresAt).getTime() > now.getTime()
  );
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
  if (session.expiresAt && new Date(session.expiresAt).getTime() <= Date.now()) {
    revokeSessionToken(token);
    return null;
  }
  const organization = store.organizations.find((o) => o.id === session.organizationId);
  if (!organization) return null;
  if (organization.platformStatus && organization.platformStatus !== 'active') return null;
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
  password: string,
  clientType: 'web' | 'mobile' = 'web'
): { organization: OrganizationWorkspace; member: OrgMemberRecord; token: string } | null {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !password) return null;
  const store = ensureStoreLoaded();
  for (const org of store.organizations) {
    const member = org.members.find((m) => m.email.trim().toLowerCase() === normalized);
    if (
      member &&
      (!org.platformStatus || org.platformStatus === 'active') &&
      member.status !== 'suspended' &&
      verifyPassword(password, member.passwordHash)
    ) {
      const token = createSessionForMember(org.id, member.id, clientType);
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
  isPlatformOrganization?: boolean;
  plan?: PlatformPlanId;
  paymentPhone?: string;
  paymentReference?: string;
  paymentStatus?: string;
  paymentCorrelationId?: string;
}): { organization: OrganizationWorkspace; member: OrgMemberRecord } {
  const store = ensureStoreLoaded();
  const nextStore = structuredClone(store);
  const cleanSlug = input.companyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const id = `org-${cleanSlug || 'entreprise'}-${Date.now().toString().slice(-4)}`;
  const today = madagascarTodayISO();
  const normalizedEmail = input.ownerEmail.trim().toLowerCase();

  const selectedModules =
    input.enabledModules !== undefined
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
    plan: input.plan || 'premium',
    trialDaysRemaining: 0,
    isPlatformOrganization: input.isPlatformOrganization || undefined,
    platformStatus: input.isPlatformOrganization ? 'active' : 'pending',
    platformSubscriptionStatus: input.isPlatformOrganization ? 'trial' : 'pending',
    platformSubscriptionAmountMga: input.plan ? getPlatformPlan(input.plan).monthlyMga : undefined,
    platformPaymentReference: input.paymentReference,
    platformMvolaStatus: input.paymentStatus,
    platformPaymentPhone: input.paymentPhone,
    platformPaymentCorrelationId: input.paymentCorrelationId,
    ownerEmail: normalizedEmail,
    createdAt: today,
    enabledModules: selectedModules,
    roles: buildDefaultRoles(),
    members: [ownerMember],
    employees: [],
    leaves: [],
    attendanceRule: {
      scheduleStart: '08:00',
      scheduleEnd: '17:00',
      toleranceMinutes: 15,
    },
    attendanceEvents: [],
    attendanceRecords: [],
    hrContracts: [],
    serviceAssets: [],
    meetings: [],
    notifications: [
      {
        id: `notif-${Date.now()}`,
        title: 'Bienvenue sur MisainaHUB Mobile & ERP',
        body: `Votre espace ${input.companyName.trim()} (${input.structureType}) est prêt : QR Pass employé, scan sécurité, congés et réunions activés.`,
        category: 'rh',
        readByMemberIds: [],
        actionTarget: 'home',
        resourceRef: input.companyName.trim(),
        createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
      },
    ],
    invoices: [],
    rentalListings: [],
    rentalLeases: [],
    clientServiceRequests: [],
    clientPaymentSubmissions: [],
    quotes: [],
    leads: [],
    inventory: [],
    stockMovements: [],
    tasks: [],
    mealProjects: [],
    mealActivities: [],
    mealActivityReports: [],
    mealIndicators: [],
    mealLogs: [],
    fundingSources: [],
    financeExpenses: [],
    contracts: [],
    auditLogs: [
      {
        id: `aud-${Date.now()}`,
        actorName: input.ownerName.trim(),
        actorRole: 'Propriétaire / Administrateur',
        serviceName: 'auth-service',
        action: 'Nouvel espace privé créé',
        resourceRef: `${input.companyName.trim()} (${input.structureType}) · ${selectedModules.length} modules`,
        createdAt: madagascarNowStamp(),
      },
    ],
    documents: [],
    trainings: [],
    distributions: [],
    bigDataDatasets: [],
    bigData: {} as BigDataReport,
  };

  newOrg.bigData = computeBigDataReport(newOrg);
  nextStore.organizations.unshift(newOrg);
  persistStore(nextStore);
  return { organization: newOrg, member: ownerMember };
}

export function ensurePlatformOrganization(): void {
  const configuredEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const configuredPassword = process.env.SUPER_ADMIN_PASSWORD;
  if (!configuredEmail && !configuredPassword) return;
  if (!configuredEmail || !configuredPassword || configuredPassword.length < 8) {
    throw new Error('Configurez SUPER_ADMIN_EMAIL et SUPER_ADMIN_PASSWORD (8 caractères minimum) pour initialiser MisainaHUB.');
  }

  const store = ensureStoreLoaded();
  const existingPlatformOrg = store.organizations.find((org) => org.isPlatformOrganization);
  if (existingPlatformOrg) {
    if (existingPlatformOrg.ownerEmail.trim().toLowerCase() !== configuredEmail) {
      throw new Error('SUPER_ADMIN_EMAIL ne correspond pas au propriétaire de l’espace MisainaHUB existant.');
    }
    return;
  }
  if (isEmailAlreadyRegistered(configuredEmail)) {
    throw new Error('SUPER_ADMIN_EMAIL appartient déjà à une organisation. Impossible de créer l’espace MisainaHUB automatiquement.');
  }

  createOrganizationWorkspace({
    companyName: process.env.PLATFORM_ORGANIZATION_NAME?.trim() || 'MisainaHUB',
    ownerName: process.env.SUPER_ADMIN_NAME?.trim() || 'Administrateur MisainaHUB',
    ownerEmail: configuredEmail,
    ownerPassword: configuredPassword,
    structureType: 'PME',
    city: process.env.PLATFORM_ORGANIZATION_CITY?.trim() || 'Antananarivo',
    enabledModules: ALL_ERP_MODULES,
    isPlatformOrganization: true,
  });
}

export function appendAuditLog(
  org: OrganizationWorkspace,
  entry: Omit<AuditLogRecord, 'id' | 'createdAt'>
): void {
  org.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    createdAt: madagascarNowStamp(),
    ...entry,
  });
  org.auditLogs = org.auditLogs.slice(0, 500);
}

export const DEFAULT_ATTENDANCE_RULE: AttendanceRuleConfig = {
  scheduleStart: '08:00',
  scheduleEnd: '17:00',
  toleranceMinutes: 15,
};

function parseTimeToMinutes(hhmm: string): number {
  const parts = String(hhmm || '08:00').split(':');
  const h = Number(parts[0] || 0);
  const m = Number(parts[1] || 0);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function ensureHrCollections(org: OrganizationWorkspace): void {
  if (!org.attendanceRule) {
    org.attendanceRule = { ...DEFAULT_ATTENDANCE_RULE };
  }
  if (!Array.isArray(org.attendanceEvents)) {
    org.attendanceEvents = [];
  }
  if (!Array.isArray(org.attendanceRecords)) {
    org.attendanceRecords = [];
  }
  if (!Array.isArray(org.hrContracts)) {
    org.hrContracts = [];
  }
  if (!Array.isArray(org.serviceAssets)) {
    org.serviceAssets = [];
  }
  if (!Array.isArray(org.stockMovements)) {
    org.stockMovements = [];
  }
  if (!Array.isArray(org.fundingSources)) {
    org.fundingSources = [];
  }
  if (!Array.isArray(org.financeExpenses)) {
    org.financeExpenses = [];
  }
  if (!Array.isArray(org.quotes)) {
    org.quotes = [];
  }
  if (!Array.isArray(org.mealProjects)) {
    org.mealProjects = [];
  }
  if (!Array.isArray(org.mealActivities)) {
    org.mealActivities = [];
  }
  if (!Array.isArray(org.mealActivityReports)) {
    org.mealActivityReports = [];
  }
  if (!Array.isArray(org.bigDataDatasets)) {
    org.bigDataDatasets = [];
  }
  if (!Array.isArray(org.meetings)) {
    org.meetings = [];
  }
  if (!Array.isArray(org.notifications)) {
    org.notifications = [];
  }
}

export function appendNotification(
  org: OrganizationWorkspace,
  entry: Omit<MobileNotificationRecord, 'id' | 'createdAt' | 'readByMemberIds'>
): void {
  ensureHrCollections(org);
  org.notifications!.unshift({
    id: `notif-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    readByMemberIds: [],
    ...entry,
  });
  org.notifications = org.notifications!.slice(0, 120);
}

export function processPlatformSubscriptionReminders(): void {
  const store = ensureStoreLoaded();
  const platformOrg = store.organizations.find((org) => org.isPlatformOrganization);
  const owner = platformOrg?.members.find(
    (member) =>
      member.roleId === 'role-owner' &&
      member.email.trim().toLowerCase() === platformOrg.ownerEmail.trim().toLowerCase()
  );
  if (!platformOrg || !owner) return;

  const currentDate = madagascarTodayISO();
  const month = currentDate.slice(0, 7);
  if (platformOrg.platformLastExpiryNotificationMonth === month) return;

  const horizon = new Date(`${currentDate}T00:00:00Z`);
  horizon.setUTCDate(horizon.getUTCDate() + 30);
  const horizonDate = horizon.toISOString().slice(0, 10);
  const dueOrganizations = store.organizations.filter((org) => {
    if (org.isPlatformOrganization || org.platformStatus !== 'active') return false;
    const expiry = org.platformSubscriptionExpiresAt?.slice(0, 10);
    return Boolean(expiry && expiry <= horizonDate);
  });
  if (dueOrganizations.length === 0) return;

  const nextStore = structuredClone(store);
  const nextPlatformOrg = nextStore.organizations.find((org) => org.id === platformOrg.id);
  if (!nextPlatformOrg) throw new Error('Espace propriétaire MisainaHUB introuvable.');
  const nextOwner = nextPlatformOrg.members.find((member) => member.id === owner.id);
  if (!nextOwner) throw new Error('Compte propriétaire MisainaHUB introuvable.');

  const listedOrganizations = dueOrganizations
    .slice(0, 20)
    .map((org) => `${org.name} (${org.platformSubscriptionExpiresAt?.slice(0, 10)})`);
  const remainingCount = dueOrganizations.length - listedOrganizations.length;
  const details = remainingCount > 0
    ? `${listedOrganizations.join(' · ')} · et ${remainingCount} autre(s)`
    : listedOrganizations.join(' · ');
  appendNotification(nextPlatformOrg, {
    title: `Échéances d’abonnement · ${month}`,
    body: `${dueOrganizations.length} organisation(s) arrivent à échéance dans les 30 jours ou sont échues : ${details}`,
    category: 'platform',
    recipientMemberId: nextOwner.id,
    actionTarget: 'platform-admin',
    resourceRef: month,
  });
  nextPlatformOrg.platformLastExpiryNotificationMonth = month;
  persistStore(nextStore);
}

export function computeDailyQrSignature(orgId: string, identifier: string, dateStr: string): string {
  return crypto
    .createHmac('sha256', `mhub-qr-pass-v1:${orgId}`)
    .update(`${identifier}:${dateStr}`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
}

export function appendStockMovement(
  org: OrganizationWorkspace,
  entry: Omit<StockMovementRecord, 'id' | 'createdAt'>
): void {
  if (!Array.isArray(org.stockMovements)) {
    org.stockMovements = [];
  }
  org.stockMovements.unshift({
    id: `stk-mvt-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    ...entry,
  });
  org.stockMovements = org.stockMovements.slice(0, 200);
}

export function recomputeAttendanceForDate(org: OrganizationWorkspace, dateStr: string): number {
  ensureHrCollections(org);
  const rule = org.attendanceRule || DEFAULT_ATTENDANCE_RULE;
  const startMin = parseTimeToMinutes(rule.scheduleStart);
  const endMin = parseTimeToMinutes(rule.scheduleEnd);
  const tolerance = Math.max(0, Number(rule.toleranceMinutes || 0));

  const dayEvents = (org.attendanceEvents || []).filter((e) => e.date === dateStr);
  const remainingRecords = (org.attendanceRecords || []).filter((r) => r.date !== dateStr);
  const recomputed: AttendanceRecord[] = [];

  for (const emp of org.employees) {
    if (emp.status === 'inactive') continue;

    const empEvents = dayEvents
      .filter((e) => e.employeeId === emp.id)
      .sort((a, b) => a.time.localeCompare(b.time));

    const entries = empEvents.filter((e) => e.eventType === 'entry');
    const exits = empEvents.filter((e) => e.eventType === 'exit');

    const firstEntryEvt = entries[0] || null;
    const lastExitEvt = exits.length > 0 ? exits[exits.length - 1] : null;

    const hasApprovedLeave = org.leaves.some(
      (lv) =>
        lv.employeeId === emp.id &&
        lv.status === 'approved' &&
        lv.startDate <= dateStr &&
        lv.endDate >= dateStr
    );

    let status: AttendanceStatusValue = 'absent';
    let statusLabel = 'Absent';
    let workedMinutes = 0;
    let lateMinutes = 0;
    let overtimeMinutes = 0;
    let notes: string | undefined;

    if (empEvents.length === 0) {
      if (hasApprovedLeave || emp.status === 'on_leave') {
        status = 'on_leave';
        statusLabel = 'En congé';
      } else {
        status = 'absent';
        statusLabel = 'Absent';
      }
    } else if (!firstEntryEvt) {
      status = 'incomplete';
      statusLabel = 'Incomplet (sortie sans entrée)';
      notes = 'Aucune entrée enregistrée avant la sortie.';
    } else {
      const arrivalMin = parseTimeToMinutes(firstEntryEvt.time);
      lateMinutes = Math.max(0, arrivalMin - startMin);

      if (!lastExitEvt) {
        status = 'incomplete';
        statusLabel =
          lateMinutes > tolerance
            ? `Incomplet · Retard ${lateMinutes} min`
            : 'Incomplet (sortie manquante)';
      } else {
        const exitMin = parseTimeToMinutes(lastExitEvt.time);
        if (exitMin <= arrivalMin) {
          status = 'incomplete';
          statusLabel = 'Incomplet (départ ≤ arrivée)';
          notes = 'L’heure de sortie doit être postérieure à l’arrivée.';
        } else {
          workedMinutes = exitMin - arrivalMin;
          overtimeMinutes = Math.max(0, exitMin - endMin);
          if (lateMinutes > tolerance) {
            status = 'late';
            statusLabel = `Retard (${lateMinutes} min)`;
          } else if (lateMinutes > 0) {
            status = 'present';
            statusLabel = `À l’heure (tolérance ${lateMinutes} min)`;
          } else {
            status = 'present';
            statusLabel = 'À l’heure';
          }
        }
      }
    }

    recomputed.push({
      id: `att-${dateStr}-${emp.id}`,
      employeeId: emp.id,
      employeeMatricule: emp.matricule,
      employeeName: emp.fullName,
      date: dateStr,
      firstEntry: firstEntryEvt ? firstEntryEvt.time : null,
      lastExit: lastExitEvt ? lastExitEvt.time : null,
      entryRecordedBy: firstEntryEvt ? firstEntryEvt.recordedBy : null,
      exitRecordedBy: lastExitEvt ? lastExitEvt.recordedBy : null,
      workedMinutes,
      lateMinutes,
      overtimeMinutes,
      status,
      statusLabel,
      notes,
    });
  }

  org.attendanceRecords = [...recomputed, ...remainingRecords].slice(0, 500);
  return recomputed.length;
}

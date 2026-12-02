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
  employeeId?: string;
}

export interface OrganizationDirectoryItem {
  id: string;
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
  plan: 'essentiel' | 'pro' | 'premium';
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

import type { OperationalBiReport as BigDataReport } from '../../../shared/bigdataAnalytics.ts';
export type { OperationalBiReport as BigDataReport } from '../../../shared/bigdataAnalytics.ts';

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

export interface BigDataDataset {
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

export type HrContractType =
  | 'CDI'
  | 'CDD'
  | 'Stagiaire'
  | 'Stage'
  | 'Fonctionnaire'
  | 'Agent public (ECD/EFA)'
  | 'Consultant';

export interface Employee {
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

export interface AttendanceEvent {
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

export interface HrContract {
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

export interface ServiceAsset {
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
  interimName?: string;
  createdAt?: string;
}

export interface MeetingItem {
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

export interface MobileNotificationItem {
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

export interface Invoice {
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

export interface RentalListing {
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

export interface RentalLease {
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

export interface RentalPayment {
  id: string;
  receiptNumber: string;
  leaseId: string;
  listingId: string;
  listingTitle: string;
  listingReference: string;
  tenantMemberId: string;
  tenantName: string;
  rentalStartsAt: string;
  rentalEndsAt?: string;
  billingPeriod: RentalLease['billingPeriod'];
  rentalPriceMga: number;
  amountMga: number;
  paymentMethod: Invoice['paymentMethod'];
  paymentReference: string;
  paidAt: string;
  recordedBy: string;
  createdAt: string;
}

export interface ClientServiceRequest {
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

export interface ClientPaymentSubmission {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  memberId: string;
  memberName: string;
  amountMga: number;
  paymentMethod: Invoice['paymentMethod'];
  paymentReference: string;
  status: 'pending' | 'accepted' | 'rejected';
  note?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface SalesQuote {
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

export interface StockMovement {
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
  supplierName?: string;
  unitCostMga?: number;
  totalCostMga?: number;
}

export interface PurchaseOrderLine {
  inventoryItemId: string;
  sku: string;
  itemName: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCostMga: number;
}

export interface PurchaseOrder {
  id: string;
  reference: string;
  supplierName: string;
  status: 'Commandée' | 'Partiellement reçue' | 'Reçue' | 'Annulée';
  lines: PurchaseOrderLine[];
  supplierInvoiceReference?: string;
  supplierInvoiceAmountMga?: number;
  financeExpenseId?: string;
  createdBy: string;
  createdAt: string;
}

export interface CrmLead {
  id: string;
  companyName: string;
  contactName: string;
  phone: string;
  city: string;
  stage: 'Prospection' | 'Qualification' | 'Devis envoyé' | 'Négociation' | 'Gagné';
  estimatedValueMga: number;
  notes?: string;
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

export interface MealProject {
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

export interface ProjectTimeEntry {
  id: string;
  projectId: string;
  projectName: string;
  workDate: string;
  memberName: string;
  hours: number;
  hourlyCostMga: number;
  totalCostMga: number;
  description: string;
  createdAt: string;
}

export interface ProjectMilestone {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  dueDate: string;
  responsible: string;
  status: 'Planifié' | 'En cours' | 'Terminé' | 'En retard';
  deliveredAt?: string;
  notes?: string;
  createdAt: string;
}

export interface MealActivity {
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

export interface MealActivityReport {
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

export interface KanbanTask {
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

export interface MealIndicator {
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

export interface MealAccountabilityLog {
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

export interface FundingSource {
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

export interface FinanceExpense {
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
  purchaseOrderId?: string;
  status: 'Engagée' | 'Payée';
  createdAt: string;
}

export type LegalContractKind =
  | 'Prestataire local'
  | 'Offre / Appel d’offres'
  | 'Convention Partenaire'
  | 'Convention Bailleur / Subvention'
  | 'Bail / Autre';

export interface LegalContract {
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

export interface EntraideEnrollment {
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

export interface EntraideTraining {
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
  enrollments: EntraideEnrollment[];
}

export interface EntraideDistribution {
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

export interface ErpStatePayload {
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
  nifExpiresAt?: string;
  statExpiresAt?: string;
  plan: 'essentiel' | 'pro' | 'premium';
  trialDaysRemaining: number;
  isPlatformOrganization?: boolean;
  platformAdmin?: boolean;
  platformStatus?: 'pending' | 'active' | 'suspended' | 'rejected' | 'archived';
  platformSubscriptionStatus?: 'trial' | 'pending' | 'paid' | 'overdue';
  platformSubscriptionAmountMga?: number;
  platformSubscriptionExpiresAt?: string;
  platformPaymentReference?: string;
  platformAdminNote?: string;
  ownerEmail: string;
  createdAt: string;
  enabledModules: ErpModuleKey[];
  organizationStampUrl?: string;
  roles: OrgRoleDefinition[];
  members: OrgMember[];
  employees: Employee[];
  leaves: LeaveRequest[];
  attendanceRule?: AttendanceRuleConfig;
  attendanceEvents?: AttendanceEvent[];
  attendanceRecords?: AttendanceRecord[];
  hrContracts?: HrContract[];
  serviceAssets?: ServiceAsset[];
  meetings?: MeetingItem[];
  notifications?: MobileNotificationItem[];
  invoices: Invoice[];
  rentalListings?: RentalListing[];
  rentalLeases?: RentalLease[];
  rentalPayments?: RentalPayment[];
  clientServiceRequests?: ClientServiceRequest[];
  clientPaymentSubmissions?: ClientPaymentSubmission[];
  quotes?: SalesQuote[];
  leads: CrmLead[];
  inventory: InventoryItem[];
  stockMovements?: StockMovement[];
  purchaseOrders?: PurchaseOrder[];
  tasks: KanbanTask[];
  mealProjects?: MealProject[];
  projectTimeEntries?: ProjectTimeEntry[];
  projectMilestones?: ProjectMilestone[];
  mealActivities?: MealActivity[];
  mealActivityReports?: MealActivityReport[];
  mealIndicators?: MealIndicator[];
  mealLogs?: MealAccountabilityLog[];
  fundingSources?: FundingSource[];
  financeExpenses?: FinanceExpense[];
  contracts: LegalContract[];
  auditLogs: AuditLog[];
  documents: DocumentExchangeItem[];
  trainings: EntraideTraining[];
  distributions: EntraideDistribution[];
  bigDataDatasets?: BigDataDataset[];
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

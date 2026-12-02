import express from 'express';
import {
  getPlatformPlan,
  isModuleAvailableForPlan,
  isPlatformPlanId,
} from '../../shared/platformPlans.ts';
import { calculateMadagascarPayroll } from '../shared/taxEngine.ts';
import {
  getSandboxPaymentDetails,
  initiateSandboxPayment,
  isVerifiedSandboxPayment,
  MVOLA_SANDBOX_PAYER_MSISDN,
} from '../shared/mvola.ts';
import {
  ALL_ERP_MODULES,
  appendAuditLog,
  appendNotification,
  appendStockMovement,
  authenticateMemberByEmail,
  computeBigDataReport,
  computeDailyQrSignature,
  createFullPermissions,
  createOrganizationWorkspace,
  deletePlatformOrganization,
  type ClientPaymentSubmissionRecord,
  type ClientServiceRequestRecord,
  DEFAULT_ATTENDANCE_RULE,
  DEFAULT_MODULES_BY_STRUCTURE,
  type EmployeeRecord,
  ensureHrCollections,
  type ErpModuleKey,
  type ExpenseCategory,
  type FundingType,
  generateAutoSignatureSvg,
  hashPassword,
  type HrContractRecord,
  type HrContractType,
  type AuthSessionRecord,
  isCountUnit,
  type InvoiceLineItem,
  type InvoiceRecord,
  isEmailAlreadyRegistered,
  type LegalContractKind,
  type LegalContractRecord,
  type RentalLeaseRecord,
  type RentalListingRecord,
  type RentalPaymentRecord,
  type MealActivityReportRecord,
  madagascarNowStamp,
  madagascarTodayISO,
  processPlatformSubscriptionReminders,
  nextSequenceFromRefs,
  type OrganizationWorkspace,
  type PurchaseOrderRecord,
  type OrgMemberRecord,
  type PermissionAction,
  type PermissionResource,
  getStore,
  recomputeAttendanceForDate,
  resolveSessionToken,
  revokeSessionToken,
  type SalesQuoteRecord,
  updateOrganization,
  updatePlatformOrganization,
} from '../shared/store.ts';
import {
  askBigDataDatasetAnalyst,
  parseExcelBuffer,
  runAutonomousBigDataAgent,
} from '../shared/geminiAgent.ts';
import {
  getSupplierInvoiceMatchError,
} from '../shared/purchaseWorkflow.ts';

export const apiGatewayRouter = express.Router();
apiGatewayRouter.use(express.json({ limit: '15mb' }));
const platformRegistrationsInProgress = new Set<string>();

function extractBearerToken(req: express.Request): string | null {
  const auth = req.header('authorization') || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim() || null;
  }
  return null;
}

interface AuthenticatedContext {
  org: OrganizationWorkspace;
  realMember: OrgMemberRecord;
  effectiveMember: OrgMemberRecord;
  session: AuthSessionRecord;
}

function resolveAuthenticatedContext(
  req: express.Request,
  res: express.Response
): AuthenticatedContext | null {
  const token = extractBearerToken(req);
  const resolved = resolveSessionToken(token);
  if (!resolved) {
    res.status(401).json({ error: 'Authentification requise. Veuillez vous connecter à votre espace.' });
    return null;
  }

  const { organization, member, session } = resolved;
  if (!organization.roles.some((role) => role.id === member.roleId)) {
    res.status(403).json({ error: 'Le rôle associé à ce compte est invalide. Contactez un administrateur.' });
    return null;
  }
  if (session.clientType === 'mobile' && !isMobileRouteAllowed(req, member.roleId)) {
    res.status(403).json({
      error:
        member.roleId === 'role-client'
          ? 'Cette session client est limitée à son espace client.'
          : 'Cette session mobile est limitée aux modules RH et Documents.',
    });
    return null;
  }
  if (
    session.clientType === 'mobile' &&
    member.roleId !== 'role-client' &&
    !resolveMemberEmployee(organization, member)
  ) {
    res.status(403).json({
      error: 'Aucun dossier employé lié à ce compte. Contactez votre administrateur RH.',
    });
    return null;
  }
  const restrictedModule = req.path.startsWith('/documents')
    ? 'documents'
    : req.path.startsWith('/bigdata')
      ? 'bigdata'
      : undefined;
  if (restrictedModule && !isModuleAvailableForPlan(organization.plan, restrictedModule)) {
    res.status(403).json({
      error: `Le module ${restrictedModule === 'bigdata' ? 'Big Data BI' : 'Documents'} est disponible à partir du forfait Pro.`,
    });
    return null;
  }
  return { org: organization, realMember: member, effectiveMember: member, session };
}

function resolvePlatformAdmin(req: express.Request, res: express.Response): AuthenticatedContext | null {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return null;
  if (
    ctx.session.clientType === 'mobile' ||
    !ctx.org.isPlatformOrganization ||
    ctx.realMember.roleId !== 'role-owner' ||
    ctx.realMember.email.trim().toLowerCase() !== ctx.org.ownerEmail.trim().toLowerCase()
  ) {
    res.status(403).json({ error: 'Cette action est réservée au propriétaire de l’espace MisainaHUB.' });
    return null;
  }
  return ctx;
}

function platformOrganizationSummary(org: OrganizationWorkspace) {
  return {
    id: org.id,
    name: org.name,
    structureType: org.structureType,
    city: org.city,
    ownerEmail: org.ownerEmail,
    createdAt: org.createdAt,
    status: org.platformStatus || 'active',
    plan: org.plan,
    subscriptionStatus: org.platformSubscriptionStatus || 'trial',
    subscriptionAmountMga: org.platformSubscriptionAmountMga || 0,
    subscriptionExpiresAt: org.platformSubscriptionExpiresAt || '',
    paymentReference: org.platformPaymentReference || '',
    paymentPhone: org.platformPaymentPhone || '',
    mvolaStatus: org.platformMvolaStatus || '',
    paymentCorrelationId: org.platformPaymentCorrelationId || '',
    adminNote: org.platformAdminNote || '',
    enabledModules: org.enabledModules,
    memberCount: org.members.length,
  };
}

function addOneMonthToIsoDate(value: string): string {
  const [yearText, monthText, dayText] = value.slice(0, 10).split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) {
    throw new Error('Date de souscription invalide.');
  }
  const firstOfNextMonth = new Date(Date.UTC(year, month, 1));
  const lastDayOfNextMonth = new Date(
    Date.UTC(firstOfNextMonth.getUTCFullYear(), firstOfNextMonth.getUTCMonth() + 1, 0)
  ).getUTCDate();
  firstOfNextMonth.setUTCDate(Math.min(day, lastDayOfNextMonth));
  return firstOfNextMonth.toISOString().slice(0, 10);
}

function markPlatformPaymentPaid(org: OrganizationWorkspace): OrganizationWorkspace {
  return updatePlatformOrganization(org.id, (target) => {
    if (target.platformSubscriptionStatus === 'paid') return;
    const today = madagascarTodayISO();
    const currentExpiry = target.platformSubscriptionExpiresAt?.slice(0, 10);
    const baseDate = currentExpiry && currentExpiry > today ? currentExpiry : today;
    target.platformSubscriptionStatus = 'paid';
    target.platformSubscriptionExpiresAt = addOneMonthToIsoDate(baseDate);
    target.platformMvolaStatus = 'completed';
  });
}

async function verifyPlatformMvolaPayment(org: OrganizationWorkspace) {
  if (
    !org.platformPaymentCorrelationId ||
    !org.platformPaymentReference ||
    !org.platformPaymentPhone ||
    !org.platformSubscriptionAmountMga
  ) {
    throw new Error('Références de paiement MVola incomplètes pour cette organisation.');
  }
  const payment = await getSandboxPaymentDetails(org.platformPaymentCorrelationId);
  const verified = isVerifiedSandboxPayment(payment, {
    amountMga: org.platformSubscriptionAmountMga,
    reference: org.platformPaymentReference,
    serverCorrelationId: org.platformPaymentCorrelationId,
    payerPhone: org.platformPaymentPhone,
  });
  return { payment, verified };
}

function isMobileRouteAllowed(req: express.Request, roleId: string): boolean {
  if (req.method === 'POST' && req.path === '/auth/logout') return true;
  if (req.method === 'GET' && req.path === '/mobile/me') return true;
  if (roleId === 'role-client') {
    if (req.method === 'GET' && req.path === '/client/portal') return true;
    return (
      req.method === 'POST' &&
      ['/client/requests', '/client/payment-submissions'].includes(req.path)
    );
  }
  if (req.method === 'POST' && ['/hr/leaves', '/documents/peer-share', '/documents/admin-request'].includes(req.path)) {
    return true;
  }
  if (req.method === 'PATCH' && /^\/hr\/leaves\/[^/]+$/.test(req.path)) return true;
  if (req.method === 'PATCH' && /^\/documents\/[^/]+\/peer-ack$/.test(req.path)) return true;
  return req.method === 'POST' && /^\/documents\/[^/]+\/employee-sign$/.test(req.path);
}

function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

// Employee access is granted only through a unique, consistent ID link.
function resolveMemberEmployee(
  org: OrganizationWorkspace,
  member: OrgMemberRecord
): EmployeeRecord | undefined {
  const linkedByMemberId = org.employees.filter((employee) => employee.memberId === member.id);
  if (linkedByMemberId.length > 1) return undefined;
  const linkedByEmployeeId = member.employeeId
    ? org.employees.find((employee) => employee.id === member.employeeId)
    : undefined;
  if (member.employeeId && !linkedByEmployeeId) return undefined;
  if (
    linkedByEmployeeId &&
    ((linkedByEmployeeId.memberId && linkedByEmployeeId.memberId !== member.id) ||
      org.members.some((other) => other.id !== member.id && other.employeeId === linkedByEmployeeId.id) ||
      (linkedByMemberId.length === 1 && linkedByMemberId[0].id !== linkedByEmployeeId.id))
  ) {
    return undefined;
  }
  if (linkedByEmployeeId) return linkedByEmployeeId;
  if (linkedByMemberId.length === 1) {
    const employee = linkedByMemberId[0];
    if (org.members.some((other) => other.id !== member.id && other.employeeId === employee.id)) {
      return undefined;
    }
    if (member.employeeId && member.employeeId !== employee.id) return undefined;
    return employee;
  }
  return undefined;
}

function getEmployeeLinkError(
  org: OrganizationWorkspace,
  member: OrgMemberRecord,
  employeeId: unknown
): string | undefined {
  const reverseLinks = org.employees.filter((employee) => employee.memberId === member.id);
  const currentEmployee = member.employeeId
    ? org.employees.find((employee) => employee.id === member.employeeId)
    : undefined;
  if (
    reverseLinks.length > 1 ||
    (member.employeeId && !currentEmployee) ||
    (currentEmployee &&
      ((currentEmployee.memberId && currentEmployee.memberId !== member.id) ||
        org.members.some(
          (candidate) =>
            candidate.id !== member.id && candidate.employeeId === currentEmployee.id
        ))) ||
    (currentEmployee &&
      reverseLinks.length === 1 &&
      reverseLinks[0].id !== currentEmployee.id) ||
    (reverseLinks.length === 1 &&
      org.members.some(
        (candidate) => candidate.id !== member.id && candidate.employeeId === reverseLinks[0].id
      ))
  ) {
    return 'Le lien entre ce compte et le dossier employé est incohérent. Corrigez-le avant de le modifier.';
  }
  if (employeeId === undefined || employeeId === null || employeeId === '') return undefined;
  if (typeof employeeId !== 'string') return 'Dossier employé invalide.';
  const employee = org.employees.find((candidate) => candidate.id === employeeId);
  if (!employee) return 'Dossier employé introuvable dans cet espace.';
  if (employee.memberId && employee.memberId !== member.id) {
    return 'Ce dossier employé est déjà lié à un autre compte.';
  }
  if (
    org.members.some(
      (candidate) => candidate.id !== member.id && candidate.employeeId === employee.id
    )
  ) {
    return 'Ce dossier employé est déjà lié à un autre compte.';
  }
  if (
    org.employees.some(
      (candidate) => candidate.id !== employee.id && candidate.memberId === member.id
    )
  ) {
    return 'Ce compte est déjà lié à un autre dossier employé.';
  }
  return undefined;
}

function updateMemberEmployeeLink(
  org: OrganizationWorkspace,
  member: OrgMemberRecord,
  employeeId: string | null
): void {
  if (member.employeeId) {
    const previousEmployee = org.employees.find(
      (employee) => employee.id === member.employeeId
    );
    if (previousEmployee?.memberId === member.id) delete previousEmployee.memberId;
  }
  for (const employee of org.employees) {
    if (employee.memberId === member.id) delete employee.memberId;
  }
  delete member.employeeId;

  if (!employeeId) return;
  const employee = org.employees.find((candidate) => candidate.id === employeeId);
  if (!employee) throw new Error('Dossier employé introuvable dans cet espace.');
  member.employeeId = employee.id;
  employee.memberId = member.id;
}

function checkAccess(
  ctx: AuthenticatedContext,
  resource: PermissionResource,
  action: PermissionAction,
  requiredModule?: ErpModuleKey
): { allowed: boolean; statusCode: number; error?: string; actorName: string; actorRole: string } {
  const { org, effectiveMember } = ctx;
  const role = org.roles.find((r) => r.id === effectiveMember.roleId);
  if (!role) {
    return {
      allowed: false,
      statusCode: 403,
      error: 'Le rôle associé à ce compte est invalide. Contactez un administrateur.',
      actorName: effectiveMember.fullName || 'Utilisateur',
      actorRole: 'Rôle invalide',
    };
  }
  const actorName = effectiveMember.fullName || 'Administrateur';
  const actorRole = role?.name || 'Administrateur';

  if (requiredModule && !isModuleAvailableForPlan(org.plan, requiredModule)) {
    return {
      allowed: false,
      statusCode: 403,
      error: `Le module ${requiredModule === 'bigdata' ? 'Big Data BI' : 'Documents'} est disponible à partir du forfait Pro.`,
      actorName,
      actorRole,
    };
  }

  if (requiredModule && !org.enabledModules.includes(requiredModule)) {
    return {
      allowed: false,
      statusCode: 403,
      error: `Module "${requiredModule}" non activé pour l’espace ${org.name}.`,
      actorName,
      actorRole,
    };
  }

  const allowed = Boolean(role?.permissions?.[resource]?.[action]);
  if (!allowed) {
    return {
      allowed: false,
      statusCode: 403,
      error: `Permission refusée (${resource}:${action}) pour le rôle ${actorRole}.`,
      actorName,
      actorRole,
    };
  }

  return { allowed: true, statusCode: 200, actorName, actorRole };
}

function serializeOrgState(org: OrganizationWorkspace, viewer?: OrgMemberRecord) {
  const payrollByEmployee = org.employees.map((emp) => ({
    employeeId: emp.id,
    matricule: emp.matricule,
    fullName: emp.fullName,
    department: emp.department,
    breakdown: calculateMadagascarPayroll({
      grossSalaryMga: emp.grossSalaryMga,
      dependents: emp.dependents,
    }),
  }));

  const safeMembers = org.members.map(({ passwordHash: _pw, ...safeMember }) => safeMember);
  const documentsAvailable = isModuleAvailableForPlan(org.plan, 'documents');
  const bigDataAvailable = isModuleAvailableForPlan(org.plan, 'bigdata');

  const state = {
    ...org,
    enabledModules: org.enabledModules.filter((moduleKey) =>
      isModuleAvailableForPlan(org.plan, moduleKey)
    ),
    documents: documentsAvailable ? org.documents : [],
    bigData: bigDataAvailable ? org.bigData : {},
    bigDataDatasets: bigDataAvailable ? org.bigDataDatasets || [] : [],
    platformAdmin: Boolean(
      org.isPlatformOrganization &&
      viewer?.roleId === 'role-owner' &&
      viewer.email.trim().toLowerCase() === org.ownerEmail.trim().toLowerCase()
    ),
    attendanceRule: org.attendanceRule || DEFAULT_ATTENDANCE_RULE,
    attendanceEvents: org.attendanceEvents || [],
    attendanceRecords: org.attendanceRecords || [],
    hrContracts: org.hrContracts || [],
    serviceAssets: org.serviceAssets || [],
    meetings: org.meetings || [],
    notifications: org.notifications || [],
    stockMovements: org.stockMovements || [],
    purchaseOrders: org.purchaseOrders || [],
    rentalListings: org.rentalListings || [],
    rentalLeases: org.rentalLeases || [],
    rentalPayments: org.rentalPayments || [],
    clientServiceRequests: org.clientServiceRequests || [],
    clientPaymentSubmissions: org.clientPaymentSubmissions || [],
    mealProjects: org.mealProjects || [],
    projectTimeEntries: org.projectTimeEntries || [],
    projectMilestones: org.projectMilestones || [],
    mealActivities: org.mealActivities || [],
    mealActivityReports: org.mealActivityReports || [],
    mealIndicators: org.mealIndicators || [],
    mealLogs: org.mealLogs || [],
    fundingSources: org.fundingSources || [],
    financeExpenses: org.financeExpenses || [],
    quotes: org.quotes || [],
    members: safeMembers,
    payrollByEmployee,
  };
  if (!viewer || viewer.roleId === 'role-owner') return state;

  const role = org.roles.find((item) => item.id === viewer.roleId);
  const canRead = (resource: PermissionResource) =>
    Boolean(role?.permissions?.[resource]?.read);
  const employee = resolveMemberEmployee(org, viewer);
  const ownEmployeeId = employee?.id;
  const selfDocuments = state.documents.filter((document) => {
    return (
      Boolean(ownEmployeeId && document.employeeId === ownEmployeeId) ||
      document.senderMemberId === viewer.id ||
      document.recipientMemberId === viewer.id
    );
  });
  if (viewer.roleId === 'role-client') {
    const activeLeases = state.rentalLeases.filter(
      (lease) => lease.tenantMemberId === viewer.id && lease.status === 'active'
    );
    const leasedListingIds = new Set(activeLeases.map((lease) => lease.listingId));
    const salesEnabled = org.enabledModules.includes('sales');
    return {
      ...state,
      members: state.members.filter((member) => member.id === viewer.id),
      roles: role ? [role] : [],
      employees: [],
      leaves: [],
      attendanceEvents: [],
      attendanceRecords: [],
      hrContracts: [],
      serviceAssets: [],
      meetings: [],
      documents: selfDocuments,
      invoices: salesEnabled
        ? state.invoices.filter((invoice) => invoice.clientMemberId === viewer.id)
        : [],
      rentalListings: salesEnabled
        ? state.rentalListings.filter(
            (listing) =>
              (listing.availability === 'available' &&
                !state.rentalLeases.some(
                  (lease) => lease.listingId === listing.id && lease.status === 'active'
                )) ||
              leasedListingIds.has(listing.id)
          )
        : [],
      rentalLeases: activeLeases,
      rentalPayments: state.rentalPayments.filter(
        (payment) => payment.tenantMemberId === viewer.id
      ),
      clientServiceRequests: state.clientServiceRequests.filter(
        (request) => request.memberId === viewer.id
      ),
      clientPaymentSubmissions: state.clientPaymentSubmissions.filter(
        (submission) => submission.memberId === viewer.id
      ),
      notifications: state.notifications.filter((notification) =>
        canViewNotification(notification, viewer)
      ),
      payrollByEmployee: [],
      quotes: [],
      leads: [],
      inventory: [],
      stockMovements: [],
      purchaseOrders: [],
      tasks: [],
      mealProjects: [],
      projectTimeEntries: [],
      projectMilestones: [],
      mealActivities: [],
      mealActivityReports: [],
      mealIndicators: [],
      mealLogs: [],
      fundingSources: [],
      financeExpenses: [],
      contracts: [],
      auditLogs: [],
      trainings: [],
      distributions: [],
      bigDataDatasets: [],
      bigData: {},
      nifExpiresAt: undefined,
      statExpiresAt: undefined,
    };
  }
  const personalHrOnly = viewer.roleId === 'role-employee';
  const canReadHr = canRead('rh_paie') && org.enabledModules.includes('hr');
  const canReadAllHr = canReadHr && !personalHrOnly;
  const canReadLeave = canRead('conges') && org.enabledModules.includes('hr');
  const canReadAllLeaves = canReadLeave && !personalHrOnly;
  const canReadDocuments =
    canRead('documents_sign') && org.enabledModules.includes('documents');
  const canReadSales =
    canRead('ventes_factures') && org.enabledModules.includes('sales');
  const clientActiveLeaseListingIds = new Set(
    state.rentalLeases
      .filter((lease) => lease.tenantMemberId === viewer.id && lease.status === 'active')
      .map((lease) => lease.listingId)
  );
  const canReadCrm = canRead('crm') && org.enabledModules.includes('sales');
  const canReadInventory =
    canRead('achats_stocks') && org.enabledModules.includes('inventory');
  const canReadProjects =
    canRead('projets_kanban') && org.enabledModules.includes('projects');
  const canReadFinance =
    canRead('finance_juridique') && org.enabledModules.includes('finance');
  const canReadBigData =
    canRead('bigdata_bi') && org.enabledModules.includes('bigdata');
  const canReadEntraide =
    canRead('entraide_social') && org.enabledModules.includes('entraide');
  const canReadMembers = canRead('permissions_admin');

  return {
    ...state,
    members: viewer.roleId === 'role-client'
      ? state.members.filter((member) => member.id === viewer.id)
      : canReadMembers
        ? state.members
        : state.members
          .filter((member) => member.id === viewer.id || member.status === 'active')
          .map((member) => ({ ...member, email: '' })),
    roles: canReadMembers ? state.roles : role ? [role] : [],
    employees: canReadAllHr ? state.employees : canReadHr && employee ? [employee] : [],
    leaves: canReadAllLeaves
      ? state.leaves
      : canReadLeave
        ? state.leaves.filter((leave) => leave.employeeId === ownEmployeeId)
        : [],
    attendanceEvents: canReadAllHr
      ? state.attendanceEvents
      : canReadHr
        ? state.attendanceEvents.filter((event) => event.employeeId === ownEmployeeId)
        : [],
    attendanceRecords: canReadAllHr
      ? state.attendanceRecords
      : canReadHr
        ? state.attendanceRecords.filter((record) => record.employeeId === ownEmployeeId)
        : [],
    hrContracts: canReadAllHr
      ? state.hrContracts
      : canReadHr
        ? state.hrContracts.filter((contract) => contract.employeeId === ownEmployeeId)
        : [],
    serviceAssets: canReadAllHr
      ? state.serviceAssets
      : canReadHr
        ? state.serviceAssets.filter((asset) => asset.assignedEmployeeId === ownEmployeeId)
        : [],
    payrollByEmployee: canReadAllHr
      ? state.payrollByEmployee
      : canReadHr
        ? state.payrollByEmployee.filter((payroll) => payroll.employeeId === ownEmployeeId)
        : [],
    documents: canReadDocuments
      ? personalHrOnly || viewer.roleId === 'role-client'
        ? selfDocuments
        : state.documents
      : [],
    invoices:
      canReadSales && viewer.roleId === 'role-client'
        ? state.invoices.filter((invoice) => invoice.clientMemberId === viewer.id)
        : canReadSales
          ? state.invoices
          : [],
    rentalListings: canReadSales
      ? viewer.roleId === 'role-client'
        ? state.rentalListings.filter(
            (listing) =>
              (listing.availability === 'available' &&
                !state.rentalLeases.some(
                  (lease) => lease.listingId === listing.id && lease.status === 'active'
                )) ||
              clientActiveLeaseListingIds.has(listing.id)
          )
        : state.rentalListings
      : [],
    rentalLeases: canReadSales
      ? viewer.roleId === 'role-client'
        ? state.rentalLeases.filter((lease) => lease.tenantMemberId === viewer.id)
        : state.rentalLeases
      : [],
    rentalPayments: canReadSales
      ? viewer.roleId === 'role-client'
        ? state.rentalPayments.filter((payment) => payment.tenantMemberId === viewer.id)
        : state.rentalPayments
      : [],
    clientServiceRequests: canReadSales
      ? viewer.roleId === 'role-client'
        ? state.clientServiceRequests.filter((request) => request.memberId === viewer.id)
        : state.clientServiceRequests
      : [],
    clientPaymentSubmissions: canReadSales
      ? viewer.roleId === 'role-client'
        ? state.clientPaymentSubmissions.filter((submission) => submission.memberId === viewer.id)
        : state.clientPaymentSubmissions
      : [],
    quotes: canReadSales ? state.quotes : [],
    leads: canReadCrm ? state.leads : [],
    inventory: canReadInventory ? state.inventory : [],
    stockMovements: canReadInventory ? state.stockMovements : [],
    purchaseOrders: canReadInventory
      ? state.purchaseOrders.map((order) =>
          canReadFinance
            ? order
            : {
                ...order,
                supplierInvoiceReference: order.supplierInvoiceReference
                  ? 'Rapprochée'
                  : undefined,
                supplierInvoiceAmountMga: undefined,
                financeExpenseId: undefined,
              }
        )
      : [],
    tasks: canReadProjects ? state.tasks : [],
    mealProjects: canReadProjects ? state.mealProjects : [],
    projectTimeEntries: canReadProjects ? state.projectTimeEntries : [],
    projectMilestones: canReadProjects ? state.projectMilestones : [],
    mealActivities: canReadProjects ? state.mealActivities : [],
    mealActivityReports: canReadProjects ? state.mealActivityReports : [],
    mealIndicators: canReadProjects ? state.mealIndicators : [],
    mealLogs: canReadProjects ? state.mealLogs : [],
    fundingSources: canReadFinance ? state.fundingSources : [],
    financeExpenses: canReadFinance ? state.financeExpenses : [],
    contracts: canReadFinance ? state.contracts : [],
    nifExpiresAt: canReadFinance ? state.nifExpiresAt : undefined,
    statExpiresAt: canReadFinance ? state.statExpiresAt : undefined,
    bigData: canReadBigData ? state.bigData : {},
    bigDataDatasets: canReadBigData ? state.bigDataDatasets : [],
    trainings: canReadEntraide ? state.trainings : [],
    distributions: canReadEntraide ? state.distributions : [],
    auditLogs: canReadMembers ? state.auditLogs : [],
    notifications: state.notifications.filter((notification) =>
      canViewNotification(notification, viewer)
    ),
    meetings:
      canReadProjects && role?.permissions.projets_kanban.update
        ? state.meetings
        : canReadProjects
          ? state.meetings.filter(
              (meeting) =>
                meeting.organizerMemberId === viewer.id ||
                meeting.rsvps.some((rsvp) => rsvp.memberId === viewer.id)
            )
          : [],
  };
}

function serializeMobileState(org: OrganizationWorkspace, member: OrgMemberRecord) {
  const state = serializeOrgState(org);
  const employee = resolveMemberEmployee(org, member);
  const role = org.roles.find((item) => item.id === member.roleId);
  if (member.roleId === 'role-client') {
    return {
      ...state,
      members: state.members.filter((candidate) => candidate.id === member.id),
      roles: role ? [role] : [],
      employees: [],
      leaves: [],
      attendanceEvents: [],
      attendanceRecords: [],
      hrContracts: [],
      serviceAssets: [],
      meetings: [],
      payrollByEmployee: [],
      quotes: [],
      leads: [],
      inventory: [],
      stockMovements: [],
      purchaseOrders: [],
      tasks: [],
      mealProjects: [],
      projectTimeEntries: [],
      projectMilestones: [],
      mealActivities: [],
      mealActivityReports: [],
      mealIndicators: [],
      mealLogs: [],
      fundingSources: [],
      financeExpenses: [],
      contracts: [],
      auditLogs: [],
      bigDataDatasets: [],
      bigData: {},
      nifExpiresAt: undefined,
      statExpiresAt: undefined,
    };
  }
  const canReviewLeaves = Boolean(role?.permissions.conges.approve);
  const canReadAllHr =
    Boolean(role?.permissions.rh_paie.read) && member.roleId !== 'role-employee';
  const ownEmployeeId = employee?.id;

  return {
    ...state,
    roles: role ? [role] : [],
    members: state.members
      .filter(
        (item) =>
          item.id === member.id ||
          (item.status === 'active' && Boolean(resolveMemberEmployee(org, item)))
      )
      .map((item) =>
        item.id === member.id
          ? { ...item, email: '' }
          : {
              ...item,
              email: '',
              department: '',
              roleId: '',
              joinedAt: '',
            }
      ),
    employees: canReadAllHr ? state.employees : employee ? [employee] : [],
    leaves: canReviewLeaves
      ? state.leaves
      : state.leaves.filter((leave) => leave.employeeId === ownEmployeeId),
    attendanceEvents: canReadAllHr
      ? state.attendanceEvents
      : state.attendanceEvents.filter((event) => event.employeeId === ownEmployeeId),
    attendanceRecords: canReadAllHr
      ? state.attendanceRecords
      : state.attendanceRecords.filter((record) => record.employeeId === ownEmployeeId),
    hrContracts: canReadAllHr
      ? state.hrContracts
      : state.hrContracts.filter((contract) => contract.employeeId === ownEmployeeId),
    serviceAssets: canReadAllHr
      ? state.serviceAssets
      : state.serviceAssets.filter((asset) => asset.assignedEmployeeId === ownEmployeeId),
    documents: state.documents.filter(
      (document) =>
        Boolean(ownEmployeeId && document.employeeId === ownEmployeeId) ||
        document.senderMemberId === member.id ||
        document.recipientMemberId === member.id
    ),
    meetings: [],
    notifications: [],
    payrollByEmployee: canReadAllHr
      ? state.payrollByEmployee
      : state.payrollByEmployee.filter((payroll) => payroll.employeeId === ownEmployeeId),
    invoices: [],
    quotes: [],
    leads: [],
    inventory: [],
    stockMovements: [],
    purchaseOrders: [],
    tasks: [],
    mealProjects: [],
    projectTimeEntries: [],
    projectMilestones: [],
    mealActivities: [],
    mealActivityReports: [],
    mealIndicators: [],
    mealLogs: [],
    fundingSources: [],
    financeExpenses: [],
    contracts: [],
    trainings: [],
    distributions: [],
    auditLogs: [],
    bigDataDatasets: [],
    bigData: {},
    nifExpiresAt: undefined,
    statExpiresAt: undefined,
  };
}

function serializeStateForContext(ctx: AuthenticatedContext, org: OrganizationWorkspace) {
  return ctx.session.clientType === 'mobile'
    ? serializeMobileState(org, ctx.effectiveMember)
    : serializeOrgState(org, ctx.effectiveMember);
}

function isSerializedOrgState(value: unknown): value is ReturnType<typeof serializeOrgState> {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as { id?: unknown; members?: unknown; employees?: unknown };
  return (
    typeof candidate.id === 'string' &&
    Array.isArray(candidate.members) &&
    Array.isArray(candidate.employees)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function canViewNotification(
  notification: NonNullable<OrganizationWorkspace['notifications']>[number],
  member: OrgMemberRecord
): boolean {
  if (notification.recipientMemberId) {
    return notification.recipientMemberId === member.id;
  }
  if (notification.recipientRoleIds?.length) {
    return notification.recipientRoleIds.includes(member.roleId);
  }
  return member.roleId === 'role-owner';
}

apiGatewayRouter.use((req, res, next) => {
  const sendJson = res.json.bind(res);
  res.json = ((body?: unknown) => {
    const resolved = resolveSessionToken(extractBearerToken(req));
    if (!resolved) return sendJson(body);
    const stateBody = isSerializedOrgState(body)
      ? body
      : isRecord(body) && isSerializedOrgState(body.state)
        ? body.state
        : undefined;
    if (!stateBody) return sendJson(body);

    const { organization, member, session } = resolved;
    const viewer = member;
    const safeState =
      session.clientType === 'mobile' || member.roleId === 'role-client'
        ? serializeMobileState(organization, viewer)
        : serializeOrgState(organization, viewer);
    if (isSerializedOrgState(body)) return sendJson(safeState);
    if (isRecord(body)) return sendJson({ ...body, state: safeState });
    return sendJson(body);
  }) as express.Response['json'];
  next();
});

// 1. Health & Runtime Status (public, zero tenant data)
// MisainaHUB runs as a single modular monolith (the API Gateway hosts every domain
// module in-process). We report that reality instead of a fictional 8-service mesh.
apiGatewayRouter.get('/health', (_req, res) => {
  res.json({
    gateway: 'misainahub-api-gateway',
    platform: 'MisainaHUB',
    mode: 'modular-monolith',
    status: 'operational',
    uptimeSeconds: Math.round(process.uptime()),
    databaseEngine: 'Fichier JSON local (volume Docker dédié) ; schémas PostgreSQL non utilisés par le gateway',
    services: [
      {
        id: 'misainahub-gateway',
        port: Number(process.env.PORT) || 3000,
        schema: 'public',
        status: 'healthy',
        responsibilities:
          'Monolithe modulaire : Auth/RBAC, RH & Paie, Ventes/CRM, Stocks, Projets/MEAL, Finance/Juridique, Big Data BI, Documents & Signature, Entraide.',
      },
    ],
  });
});

// 2. Authentication (Login, Session Check, Logout) & Private Organization Registration
apiGatewayRouter.post('/platform/mvola/callback', async (req, res) => {
  const serverCorrelationId =
    isRecord(req.body) && typeof req.body.serverCorrelationId === 'string'
      ? req.body.serverCorrelationId
      : '';
  if (!serverCorrelationId) {
    return res.status(400).json({ error: 'Référence de suivi MVola manquante.' });
  }
  const org = getStore().organizations.find(
    (candidate) =>
      !candidate.isPlatformOrganization &&
      candidate.platformPaymentCorrelationId === serverCorrelationId
  );
  if (!org) return res.status(404).json({ error: 'Transaction MVola inconnue.' });

  try {
    const { payment, verified } = await verifyPlatformMvolaPayment(org);
    if (verified) {
      markPlatformPaymentPaid(org);
      return res.json({ received: true, status: 'paid' });
    }
    updatePlatformOrganization(org.id, (target) => {
      target.platformMvolaStatus = payment.status;
    });
    return res.status(202).json({ received: true, status: payment.status });
  } catch (error) {
    console.error(
      '[MVola sandbox] Callback verification failed:',
      error instanceof Error ? error.message : 'Erreur inconnue.'
    );
    return res.status(502).json({ error: 'Vérification du paiement MVola indisponible.' });
  }
});

apiGatewayRouter.get('/platform/organizations', (req, res) => {
  const ctx = resolvePlatformAdmin(req, res);
  if (!ctx) return;
  processPlatformSubscriptionReminders();
  const store = getStore();
  const today = madagascarTodayISO();
  const horizon = new Date(`${today}T00:00:00Z`);
  horizon.setUTCDate(horizon.getUTCDate() + 30);
  const horizonDate = horizon.toISOString().slice(0, 10);
  const organizations = store.organizations.filter((org) => !org.isPlatformOrganization);
  res.json({
    organizations: organizations.map(platformOrganizationSummary),
    subscriptionAlerts: organizations
      .filter((org) => {
        const expiry = org.platformSubscriptionExpiresAt?.slice(0, 10);
        return org.platformStatus === 'active' && Boolean(expiry && expiry <= horizonDate);
      })
      .map(platformOrganizationSummary),
  });
});

apiGatewayRouter.patch('/platform/organizations/:id', (req, res) => {
  const ctx = resolvePlatformAdmin(req, res);
  if (!ctx) return;
  const org = getStore().organizations.find(
    (candidate) => candidate.id === req.params.id && !candidate.isPlatformOrganization
  );
  if (!org) return res.status(404).json({ error: 'Organisation introuvable.' });

  const {
    status,
    plan,
    subscriptionStatus,
    subscriptionAmountMga,
    subscriptionExpiresAt,
    paymentReference,
    adminNote,
    enabledModules,
  } = req.body ?? {};
  const validStatuses = ['pending', 'active', 'suspended', 'rejected', 'archived'];
  const validSubscriptionStatuses = ['trial', 'pending', 'paid', 'overdue'];
  if (status !== undefined && !validStatuses.includes(status)) {
    return res.status(400).json({ error: 'Statut d’organisation invalide.' });
  }
  if (plan !== undefined && !isPlatformPlanId(plan)) {
    return res.status(400).json({ error: 'Offre de plateforme invalide.' });
  }
  if (subscriptionStatus !== undefined && !validSubscriptionStatuses.includes(subscriptionStatus)) {
    return res.status(400).json({ error: 'Statut de paiement invalide.' });
  }
  if (
    subscriptionAmountMga !== undefined &&
    (typeof subscriptionAmountMga !== 'number' || !Number.isFinite(subscriptionAmountMga) || subscriptionAmountMga < 1)
  ) {
    return res.status(400).json({ error: 'Montant de l’offre invalide.' });
  }
  if (subscriptionExpiresAt !== undefined && typeof subscriptionExpiresAt !== 'string') {
    return res.status(400).json({ error: 'Date d’expiration invalide.' });
  }
  if (paymentReference !== undefined && typeof paymentReference !== 'string') {
    return res.status(400).json({ error: 'Référence de paiement invalide.' });
  }
  if (adminNote !== undefined && typeof adminNote !== 'string') {
    return res.status(400).json({ error: 'Note administrative invalide.' });
  }
  if (
    enabledModules !== undefined &&
    (!Array.isArray(enabledModules) ||
      enabledModules.some((module) => !ALL_ERP_MODULES.includes(module as ErpModuleKey)))
  ) {
    return res.status(400).json({ error: 'La liste des modules contient une valeur invalide.' });
  }

  const updated = updatePlatformOrganization(org.id, (target) => {
    if (status !== undefined) target.platformStatus = status;
    if (plan !== undefined) {
      target.plan = plan;
      if (subscriptionAmountMga === undefined) {
        target.platformSubscriptionAmountMga = getPlatformPlan(plan).monthlyMga;
      }
    }
    if (subscriptionStatus !== undefined) {
      if (subscriptionStatus === 'paid' && target.platformSubscriptionStatus !== 'paid' && subscriptionExpiresAt === undefined) {
        const today = madagascarTodayISO();
        const currentExpiry = target.platformSubscriptionExpiresAt?.slice(0, 10);
        const baseDate = currentExpiry && currentExpiry > today ? currentExpiry : today;
        target.platformSubscriptionExpiresAt = addOneMonthToIsoDate(baseDate);
      }
      target.platformSubscriptionStatus = subscriptionStatus;
    }
    if (subscriptionAmountMga !== undefined) target.platformSubscriptionAmountMga = subscriptionAmountMga;
    if (subscriptionExpiresAt !== undefined) target.platformSubscriptionExpiresAt = subscriptionExpiresAt.trim();
    if (paymentReference !== undefined) target.platformPaymentReference = paymentReference.trim();
    if (adminNote !== undefined) target.platformAdminNote = adminNote.trim();
    if (enabledModules !== undefined) target.enabledModules = [...new Set(enabledModules as ErpModuleKey[])];
  });
  res.json({ organization: platformOrganizationSummary(updated) });
});

apiGatewayRouter.post('/platform/organizations/:id/mvola-check', async (req, res) => {
  const ctx = resolvePlatformAdmin(req, res);
  if (!ctx) return;
  const org = getStore().organizations.find(
    (candidate) => candidate.id === req.params.id && !candidate.isPlatformOrganization
  );
  if (!org) return res.status(404).json({ error: 'Organisation introuvable.' });

  try {
    const { payment, verified } = await verifyPlatformMvolaPayment(org);
    if (!verified) {
      updatePlatformOrganization(org.id, (target) => {
        target.platformMvolaStatus = payment.status;
      });
      return res.status(409).json({
        error: `MVola ne confirme pas encore un paiement complet et correspondant (statut : ${payment.status}).`,
      });
    }
    const updated = markPlatformPaymentPaid(org);
    res.json({ organization: platformOrganizationSummary(updated) });
  } catch (error) {
    console.error(
      '[MVola sandbox] Status check failed:',
      error instanceof Error ? error.message : 'Erreur inconnue.'
    );
    res.status(502).json({ error: 'Vérification du paiement MVola indisponible.' });
  }
});

apiGatewayRouter.delete('/platform/organizations/:id', (req, res) => {
  const ctx = resolvePlatformAdmin(req, res);
  if (!ctx) return;
  const org = getStore().organizations.find(
    (candidate) => candidate.id === req.params.id && !candidate.isPlatformOrganization
  );
  if (!org) return res.status(404).json({ error: 'Organisation introuvable.' });
  if (req.body?.confirmName !== org.name) {
    return res.status(400).json({ error: 'Confirme la suppression en envoyant le nom exact de l’organisation.' });
  }
  deletePlatformOrganization(org.id);
  res.json({ ok: true });
});

apiGatewayRouter.post('/auth/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    return res.status(400).json({ error: 'E-mail et mot de passe requis.' });
  }
  const auth = authenticateMemberByEmail(String(email), String(password));
  if (!auth) {
    return res.status(401).json({ error: 'Identifiants incorrects ou compte suspendu.' });
  }
  res.json({
    token: auth.token,
    memberId: auth.member.id,
    state: serializeOrgState(auth.organization, auth.member),
  });
});

apiGatewayRouter.post('/mobile/auth/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    return res.status(400).json({ error: 'E-mail et mot de passe requis.' });
  }
  const auth = authenticateMemberByEmail(String(email), String(password), 'mobile');
  if (!auth) {
    return res.status(401).json({ error: 'Identifiants incorrects ou compte suspendu.' });
  }
  if (
    auth.member.roleId !== 'role-client' &&
    !resolveMemberEmployee(auth.organization, auth.member)
  ) {
    revokeSessionToken(auth.token);
    return res.status(403).json({
      error: 'L’application est réservée aux comptes liés à un dossier employé ou à un compte client.',
    });
  }
  res.json({
    token: auth.token,
    memberId: auth.member.id,
    state: serializeMobileState(auth.organization, auth.member),
  });
});

apiGatewayRouter.get('/auth/me', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  res.json({
    memberId: ctx.realMember.id,
    state: serializeOrgState(ctx.org, ctx.realMember),
  });
});

apiGatewayRouter.post('/auth/logout', (req, res) => {
  const token = extractBearerToken(req);
  revokeSessionToken(token);
  res.json({ ok: true });
});

apiGatewayRouter.post('/organizations', async (req, res) => {
  const {
    companyName,
    ownerName,
    ownerEmail,
    ownerPassword,
    structureType,
    city,
    nif,
    enabledModules,
    plan,
  } = req.body ?? {};
  if (!companyName || !ownerName || !ownerEmail || !ownerPassword) {
    return res.status(400).json({ error: 'Nom d’entreprise, dirigeant, e-mail et mot de passe requis.' });
  }
  const normalizedOwnerEmail = String(ownerEmail).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedOwnerEmail)) {
    return res.status(400).json({ error: 'Saisissez une adresse e-mail professionnelle valide.' });
  }
  const validStructureTypes: OrganizationWorkspace['structureType'][] = [
    'PME',
    'Grande entreprise',
    'Startup',
    'Établissement public',
    'ONG',
    'Association',
    'Indépendant',
  ];
  if (structureType !== undefined && !validStructureTypes.includes(structureType)) {
    return res.status(400).json({ error: 'Type de structure invalide.' });
  }
  if (!isPlatformPlanId(plan)) {
    return res.status(400).json({ error: 'Choisissez une offre MisainaHUB valide.' });
  }
  if (String(ownerPassword).length < 6) {
    return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
  }
  if (isEmailAlreadyRegistered(normalizedOwnerEmail)) {
    return res.status(409).json({ error: 'Cet e-mail professionnel est déjà associé à un espace.' });
  }
  if (platformRegistrationsInProgress.has(normalizedOwnerEmail)) {
    return res.status(409).json({ error: 'Une inscription avec cet e-mail est déjà en cours.' });
  }
  if (!process.env.MVOLA_CONSUMER_KEY?.trim() || !process.env.MVOLA_CONSUMER_SECRET) {
    return res.status(503).json({
      error: 'Le paiement MVola sandbox n’est pas configuré sur le serveur.',
    });
  }

  if (
    enabledModules !== undefined &&
    (!Array.isArray(enabledModules) ||
      enabledModules.some((module) => !ALL_ERP_MODULES.includes(module as ErpModuleKey)))
  ) {
    return res.status(400).json({ error: 'La liste des modules contient une valeur invalide.' });
  }

  const selectedPlan = getPlatformPlan(plan);
  const registrationStructureType: OrganizationWorkspace['structureType'] =
    structureType || 'PME';
  const requestedModules =
    (enabledModules as ErpModuleKey[] | undefined) ??
    DEFAULT_MODULES_BY_STRUCTURE[registrationStructureType];
  const registrationModules = requestedModules.filter((moduleKey) =>
    isModuleAvailableForPlan(selectedPlan.id, moduleKey)
  );
  platformRegistrationsInProgress.add(normalizedOwnerEmail);
  let payment: Awaited<ReturnType<typeof initiateSandboxPayment>>;
  try {
    payment = await initiateSandboxPayment({
      payerPhone: MVOLA_SANDBOX_PAYER_MSISDN,
      amountMga: selectedPlan.monthlyMga,
      description: `MisainaHUB ${selectedPlan.name}`,
    });
  } catch (error) {
    platformRegistrationsInProgress.delete(normalizedOwnerEmail);
    console.error(
      '[MVola sandbox] Payment initiation failed:',
      error instanceof Error ? error.message : 'Erreur inconnue.'
    );
    return res.status(502).json({
      error:
        'MVola n’a pas confirmé le démarrage du paiement. Vérifiez le portail sandbox ou contactez le propriétaire avant toute nouvelle tentative.',
    });
  }

  try {
    createOrganizationWorkspace({
      companyName: String(companyName),
      ownerName: String(ownerName),
      ownerEmail: normalizedOwnerEmail,
      ownerPassword: String(ownerPassword),
      structureType: registrationStructureType,
      city: city || 'Antananarivo',
      nif,
      enabledModules: registrationModules,
      plan,
      paymentPhone: MVOLA_SANDBOX_PAYER_MSISDN,
      paymentReference: payment.reference,
      paymentCorrelationId: payment.serverCorrelationId,
      paymentStatus: payment.status,
    });
  } catch (error) {
    console.error(
      '[Platform registration] Save failed after MVola initiation:',
      error instanceof Error ? error.message : 'Erreur inconnue.'
    );
    platformRegistrationsInProgress.delete(normalizedOwnerEmail);
    return res.status(500).json({
      error: `Le paiement a été initié, mais la demande n’a pas pu être enregistrée. Communiquez la référence ${payment.reference} et le suivi ${payment.serverCorrelationId} au propriétaire MisainaHUB.`,
      paymentReference: payment.reference,
    });
  }
  platformRegistrationsInProgress.delete(normalizedOwnerEmail);
  res.status(202).json({
    message:
      'Paiement MVola sandbox initié. La demande restera en attente jusqu’à la vérification du paiement et à la validation par le propriétaire MisainaHUB.',
    paymentReference: payment.reference,
  });
});

// 3. Isolated Authenticated Organization ERP State
apiGatewayRouter.get('/erp/state', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  res.json(serializeOrgState(ctx.org, ctx.realMember));
});

apiGatewayRouter.get('/mobile/me', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  if (ctx.session.clientType !== 'mobile') {
    return res.status(403).json({ error: 'Une session mobile est requise.' });
  }
  if (
    ctx.realMember.roleId !== 'role-client' &&
    !resolveMemberEmployee(ctx.org, ctx.realMember)
  ) {
    return res.status(403).json({
      error: 'Aucun dossier employé lié à ce compte. Contactez votre administrateur RH.',
    });
  }
  res.json({
    memberId: ctx.realMember.id,
    state: serializeMobileState(ctx.org, ctx.realMember),
  });
});

// 4. Organization Active Modules Management
apiGatewayRouter.patch('/organization/modules', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'permissions_admin', 'update');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { enabledModules } = req.body ?? {};
  if (!Array.isArray(enabledModules)) {
    return res.status(400).json({ error: 'Liste de modules invalide.' });
  }
  const sanitized = enabledModules.filter((m): m is ErpModuleKey =>
    ALL_ERP_MODULES.includes(m as ErpModuleKey)
  );
  if (sanitized.some((moduleKey) => !isModuleAvailableForPlan(ctx.org.plan, moduleKey))) {
    return res.status(403).json({
      error: 'Documents et Big Data BI sont disponibles uniquement avec les forfaits Pro et Premium.',
    });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const retainedPlanModules = org.enabledModules.filter(
      (moduleKey) => !isModuleAvailableForPlan(org.plan, moduleKey)
    );
    org.enabledModules = [...new Set([...sanitized, ...retainedPlanModules])];
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'auth-service',
      action: 'Modules actifs de l’espace mis à jour',
      resourceRef: sanitized.length > 0 ? sanitized.join(', ') : 'Aucun module optionnel',
    });
  });

  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/organization/compliance', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'finance_juridique', 'update', 'finance');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const hasNifDate = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'nifExpiresAt');
  const hasStatDate = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'statExpiresAt');
  if (!hasNifDate && !hasStatDate) {
    return res.status(400).json({ error: 'Au moins une échéance NIF ou STAT doit être fournie.' });
  }
  const nifExpiresAt = req.body?.nifExpiresAt;
  const statExpiresAt = req.body?.statExpiresAt;
  if (
    hasNifDate &&
    nifExpiresAt !== null &&
    nifExpiresAt !== '' &&
    !isValidIsoDate(nifExpiresAt)
  ) {
    return res.status(400).json({ error: 'La date d’expiration du NIF est invalide.' });
  }
  if (
    hasStatDate &&
    statExpiresAt !== null &&
    statExpiresAt !== '' &&
    !isValidIsoDate(statExpiresAt)
  ) {
    return res.status(400).json({ error: 'La date d’expiration du STAT est invalide.' });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    if (hasNifDate) org.nifExpiresAt = nifExpiresAt ? String(nifExpiresAt) : undefined;
    if (hasStatDate) org.statExpiresAt = statExpiresAt ? String(statExpiresAt) : undefined;
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-legal-service',
      action: 'Échéances de conformité NIF / STAT mises à jour',
      resourceRef: [
        hasNifDate ? `NIF : ${org.nifExpiresAt || 'non renseignée'}` : '',
        hasStatDate ? `STAT : ${org.statExpiresAt || 'non renseignée'}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
    });
  });
  res.json(serializeOrgState(nextOrg));
});

// 5b. Big Data Autonomous AI Agent (Excel/CSV ingestion, cleaning, BI & Q&A)
apiGatewayRouter.post('/bigdata/ai-ingest', async (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'bigdata_bi', 'create', 'bigdata');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { fileName, base64Data, sheetName } = req.body ?? {};
  if (!fileName || typeof base64Data !== 'string' || base64Data.length < 16) {
    return res.status(400).json({ error: 'Fichier Excel/CSV requis (nom et contenu base64).' });
  }

  try {
    const parsed = parseExcelBuffer(
      base64Data,
      String(fileName).trim(),
      typeof sheetName === 'string' && sheetName.trim() ? sheetName.trim() : undefined
    );

    const dataset = await runAutonomousBigDataAgent({
      fileName: String(fileName).trim(),
      sheetName: parsed.sheetName,
      availableSheets: parsed.availableSheets,
      rows: parsed.rows,
      uploadedBy: access.actorName,
      orgName: ctx.org.name,
      columnsTruncated: parsed.columnsTruncated,
      maxColumnCount: parsed.maxColumnCount,
    });

    const nextOrg = updateOrganization(ctx.org.id, (org) => {
      ensureHrCollections(org);
      org.bigDataDatasets!.unshift(dataset);
      org.bigDataDatasets = org.bigDataDatasets!.slice(0, 10);
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'bigdata-analytics-service',
        action: 'Agent IA Big Data : fichier Excel nettoyé & analysé',
        resourceRef: `${dataset.fileName} (${dataset.sheetName}) · ${dataset.qualityReport.cleanedRowsCount} lignes`,
      });
    });

    res.status(201).json({
      datasetId: dataset.id,
      state: serializeOrgState(nextOrg),
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Erreur lors du traitement autonome par l’agent IA Big Data.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 400;
    res.status(status).json({ error: message });
  }
});

apiGatewayRouter.post('/bigdata/datasets/:id/ask', async (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'bigdata_bi', 'read', 'bigdata');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const question = String(req.body?.question || '').trim();
  if (!question) {
    return res.status(400).json({ error: 'Veuillez saisir une question pour l’agent BI.' });
  }

  const dataset = (ctx.org.bigDataDatasets || []).find((d) => d.id === id);
  if (!dataset) {
    return res.status(404).json({ error: 'Jeu de données BI introuvable.' });
  }

  try {
    const answer = await askBigDataDatasetAnalyst({
      dataset,
      question,
      orgName: ctx.org.name,
    });

    const nextOrg = updateOrganization(ctx.org.id, (org) => {
      ensureHrCollections(org);
      const targetDs = org.bigDataDatasets!.find((d) => d.id === id);
      if (targetDs) {
        targetDs.qaHistory.unshift({
          id: `qa-${Date.now()}`,
          question,
          answer,
          askedBy: access.actorName,
          askedAt: madagascarNowStamp(),
        });
        targetDs.qaHistory = targetDs.qaHistory.slice(0, 20);
      }
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'bigdata-analytics-service',
        action: 'Requête analytique IA Big Data',
        resourceRef: `${dataset.fileName} · ${question.slice(0, 50)}`,
      });
    });

    res.json({
      answer,
      state: serializeOrgState(nextOrg),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur lors de la requête IA BI.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
    res.status(status).json({ error: message });
  }
});

apiGatewayRouter.post('/bigdata/datasets/:id/remove', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'bigdata_bi', 'delete', 'bigdata');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  let removed = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const before = org.bigDataDatasets!.length;
    org.bigDataDatasets = org.bigDataDatasets!.filter((d) => d.id !== id);
    removed = org.bigDataDatasets.length < before;
  });

  if (!removed) return res.status(404).json({ error: 'Jeu de données introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

// 5. Big Data Aggregation & Predictive Job
apiGatewayRouter.post('/bigdata/aggregate', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'bigdata_bi', 'read', 'bigdata');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    org.bigData = computeBigDataReport(org);
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'bigdata-analytics-service',
      action: 'Job d’agrégation Big Data exécuté',
      resourceRef: `${org.bigData.openInvoiceCount} factures ouvertes · ${org.bigData.anomalyAlerts.length} signal(aux)`,
    });
  });

  res.json(serializeOrgState(nextOrg));
});

// 6. Madagascar Payroll Live Simulation
apiGatewayRouter.post('/payroll/simulate', (req, res) => {
  const grossSalaryMga = Number(req.body?.grossSalaryMga ?? 0);
  const dependents = Number(req.body?.dependents ?? 0);
  if (!Number.isFinite(grossSalaryMga) || grossSalaryMga < 0) {
    return res.status(400).json({ error: 'Montant brut invalide.' });
  }
  res.json(calculateMadagascarPayroll({ grossSalaryMga, dependents }));
});

// 7. RBAC Permissions & Members Management
apiGatewayRouter.patch('/rbac/permissions', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'permissions_admin', 'update');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { roleId, resource, action, enabled } = req.body ?? {};
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const targetRole = org.roles.find((r) => r.id === roleId);
    if (!targetRole) return;
    if (targetRole.id === 'role-owner' && resource === 'permissions_admin') {
      return;
    }
    if (targetRole.permissions[resource as PermissionResource]) {
      targetRole.permissions[resource as PermissionResource][action as PermissionAction] = Boolean(enabled);
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'auth-service',
        action: enabled ? 'Permission accordée' : 'Permission révoquée',
        resourceRef: `${targetRole.name} · ${resource}:${action}`,
      });
    }
  });

  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/rbac/roles', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'permissions_admin', 'create');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { name, description } = req.body ?? {};
  if (!name) return res.status(400).json({ error: 'Nom du rôle requis.' });

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const id = `role-${Date.now()}`;
    const perms = createFullPermissions(false);
    perms.projets_kanban.read = true;
    perms.documents_sign = { read: true, create: true, update: true, delete: false, approve: true };
    org.roles.push({
      id,
      name: String(name).trim(),
      description: String(description || 'Rôle personnalisé').trim(),
      isSystem: false,
      permissions: perms,
    });
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'auth-service',
      action: 'Nouveau rôle RBAC créé',
      resourceRef: String(name).trim(),
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/rbac/members', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'permissions_admin', 'create');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { fullName, email, password, roleId, department, employeeId } = req.body ?? {};
  if (!fullName || !email || !roleId || !password) {
    return res.status(400).json({ error: 'Nom, e-mail, mot de passe et rôle requis.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Le mot de passe du collaborateur doit contenir au moins 6 caractères.' });
  }
  if (!ctx.org.roles.some((role) => role.id === roleId)) {
    return res.status(400).json({ error: 'Le rôle sélectionné n’existe pas dans cet espace.' });
  }
  const linkError = getEmployeeLinkError(ctx.org, {
    id: 'new-member',
    fullName: String(fullName).trim(),
    email: String(email).trim().toLowerCase(),
    roleId: String(roleId),
    department: String(department || 'Opérations').trim(),
    status: 'active',
    joinedAt: madagascarTodayISO(),
  }, employeeId);
  if (linkError) return res.status(400).json({ error: linkError });
  if (isEmailAlreadyRegistered(String(email))) {
    return res.status(409).json({ error: 'Cet e-mail est déjà utilisé.' });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const cleanMemberName = String(fullName).trim();
    const newMemberId = `mem-${Date.now()}`;
    const member: OrgMemberRecord = {
      id: newMemberId,
      fullName: cleanMemberName,
      email: String(email).trim().toLowerCase(),
      passwordHash: hashPassword(String(password)),
      roleId: String(roleId),
      department: String(department || 'Opérations').trim(),
      status: 'active',
      joinedAt: madagascarTodayISO(),
    };
    org.members.push(member);
    updateMemberEmployeeLink(
      org,
      member,
      typeof employeeId === 'string' && employeeId ? employeeId : null
    );
    const roleName = org.roles.find((r) => r.id === roleId)?.name || roleId;
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'auth-service',
      action: 'Collaborateur ajouté à l’espace',
      resourceRef: `${fullName} (${roleName})`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/rbac/members/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'permissions_admin', 'update');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { roleId, status } = req.body ?? {};

  const targetMember = ctx.org.members.find((member) => member.id === id);
  if (!targetMember) return res.status(404).json({ error: 'Compte utilisateur introuvable.' });
  if (roleId !== undefined && !ctx.org.roles.some((role) => role.id === roleId)) {
    return res.status(400).json({ error: 'Le rôle sélectionné n’existe pas dans cet espace.' });
  }
  if (
    status !== undefined &&
    status !== 'active' &&
    status !== 'suspended' &&
    status !== 'invited'
  ) {
    return res.status(400).json({ error: 'Statut de compte invalide.' });
  }
  const hasEmployeeLink = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'employeeId');
  if (hasEmployeeLink) {
    const linkError = getEmployeeLinkError(ctx.org, targetMember, req.body.employeeId);
    if (linkError) return res.status(400).json({ error: linkError });
  }

  let ownerLocked = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const member = org.members.find((m) => m.id === id);
    if (!member) return;
    // The owner (role-owner) account can never be demoted or suspended.
    if (member.roleId === 'role-owner' && (roleId || status === 'suspended' || status === 'invited')) {
      ownerLocked = true;
      return;
    }
    if (roleId) member.roleId = String(roleId);
    if (status === 'active' || status === 'suspended' || status === 'invited') {
      member.status = status;
    }
    if (hasEmployeeLink) {
      updateMemberEmployeeLink(
        org,
        member,
        typeof req.body.employeeId === 'string' && req.body.employeeId
          ? req.body.employeeId
          : null
      );
    }
    const roleName = org.roles.find((r) => r.id === member.roleId)?.name || member.roleId;
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'auth-service',
      action: 'Accès membre mis à jour',
      resourceRef: `${member.fullName} -> ${roleName} (${member.status})`,
    });
  });

  if (ownerLocked) {
    return res.status(403).json({ error: 'Le compte propriétaire ne peut être ni rétrogradé ni suspendu.' });
  }
  res.json(serializeOrgState(nextOrg));
});

// 8. HR Service — Add Employee (+ initial HR contract)
apiGatewayRouter.post('/hr/employees', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'rh_paie', 'create', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    fullName,
    department,
    jobTitle,
    contractType,
    grossSalaryMga,
    dependents,
    startDate,
    endDate,
    trialPeriodDays,
    publicEquivalentGrade,
  } = req.body ?? {};
  if (!fullName || !department || !jobTitle) {
    return res.status(400).json({ error: 'Nom complet, département et poste requis.' });
  }
  const salary = Math.max(250_000, Number(grossSalaryMga || 800_000));
  const deps = Math.max(0, Number(dependents || 0));
  const validContracts: HrContractType[] = [
    'CDI',
    'CDD',
    'Stagiaire',
    'Stage',
    'Fonctionnaire',
    'Agent public (ECD/EFA)',
    'Consultant',
  ];
  const resolvedContract: HrContractType = validContracts.includes(contractType) ? contractType : 'CDI';

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const num = nextSequenceFromRefs(org.employees.map((e) => e.matricule));
    const matricule = `MH-${String(num).padStart(3, '0')}`;
    const empId = `emp-${Date.now()}`;
    const hireDate = String(startDate || madagascarTodayISO()).slice(0, 10);
    const cleanName = String(fullName).trim();

    org.employees.unshift({
      id: empId,
      matricule,
      fullName: cleanName,
      department: String(department).trim(),
      jobTitle: String(jobTitle).trim(),
      contractType: resolvedContract,
      grossSalaryMga: salary,
      dependents: deps,
      cnapsNumber: `CNAPS-MG-${Math.floor(10000 + Math.random() * 89999)}`,
      ostieNumber: `OSTIE-${Math.floor(10000 + Math.random() * 89999)}`,
      hireDate,
      status: 'active',
    });

    const ctrSeq = String(
      nextSequenceFromRefs((org.hrContracts || []).map((c) => c.reference))
    ).padStart(3, '0');
    const trialDays = Math.max(0, Number(trialPeriodDays ?? (resolvedContract === 'Stagiaire' ? 0 : 90)));
    org.hrContracts!.unshift({
      id: `ctr-${Date.now()}`,
      reference: `CTR-2026-${ctrSeq}`,
      employeeId: empId,
      employeeMatricule: matricule,
      employeeName: cleanName,
      contractType: resolvedContract,
      publicEquivalentGrade: publicEquivalentGrade ? String(publicEquivalentGrade).trim() : undefined,
      startDate: hireDate,
      endDate: endDate ? String(endDate).slice(0, 10) : undefined,
      trialPeriodDays: trialDays,
      status: trialDays > 0 && resolvedContract !== 'Fonctionnaire' ? 'Période d’essai' : 'Actif',
      renewalCount: 0,
      updatedAt: madagascarTodayISO(),
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'hr-payroll-service',
      action: 'Nouveau dossier employé & contrat créé',
      resourceRef: `${matricule} · ${cleanName} (${resolvedContract})`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

// 9. HR Service — Submit & Approve/Reject Leave Request
apiGatewayRouter.post('/hr/leaves', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  if (!ctx.org.enabledModules.includes('hr')) {
    return res.status(403).json({ error: `Module "hr" non activé pour l’espace ${ctx.org.name}.` });
  }
  const role = ctx.org.roles.find((r) => r.id === ctx.effectiveMember.roleId) || ctx.org.roles[0];
  const access = checkAccess(ctx, 'conges', 'create', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { employeeId, leaveType, startDate, endDate, reason, interimName } = req.body ?? {};
  if (!leaveType || !startDate || !endDate) {
    return res.status(400).json({ error: 'Nature du congé, date de départ et date de reprise requises.' });
  }

  const cleanStart = String(startDate).slice(0, 10);
  const cleanEnd = String(endDate).slice(0, 10);
  const parsedStart = new Date(`${cleanStart}T00:00:00.000Z`);
  const parsedEnd = new Date(`${cleanEnd}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(cleanStart) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(cleanEnd) ||
    !Number.isFinite(parsedStart.getTime()) ||
    parsedStart.toISOString().slice(0, 10) !== cleanStart ||
    !Number.isFinite(parsedEnd.getTime()) ||
    parsedEnd.toISOString().slice(0, 10) !== cleanEnd ||
    cleanEnd < cleanStart
  ) {
    return res.status(400).json({ error: 'Les dates de congé sont invalides ou dans le mauvais ordre.' });
  }
  const startMs = new Date(`${cleanStart}T00:00:00Z`).getTime();
  const endMs = new Date(`${cleanEnd}T00:00:00Z`).getTime();
  const computedDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
  const canManageHr =
    Boolean(role?.permissions?.conges?.approve) || Boolean(role?.permissions?.rh_paie?.update);
  const ownEmployee = resolveMemberEmployee(ctx.org, ctx.effectiveMember);
  if (!canManageHr && !ownEmployee) {
    return res.status(403).json({
      error: 'Votre compte doit être lié à un dossier employé pour demander un congé.',
    });
  }
  if (!canManageHr && employeeId && String(employeeId) !== ownEmployee?.id) {
    return res.status(403).json({ error: 'Vous ne pouvez soumettre un congé que pour votre propre dossier.' });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const matchedEmp = canManageHr
      ? employeeId
        ? org.employees.find((e) => e.id === employeeId)
        : undefined
      : org.employees.find((e) => e.id === ownEmployee?.id);

    const empName = matchedEmp?.fullName || ctx.effectiveMember.fullName;
    const empDept = matchedEmp?.department || ctx.effectiveMember.department || 'Équipe';
    const leaveId = `lve-${Date.now()}-${Math.floor(Math.random() * 999)}`;

    org.leaves.unshift({
      id: leaveId,
      employeeId: matchedEmp?.id || ctx.effectiveMember.id,
      employeeName: empName,
      department: empDept,
      leaveType: String(leaveType).trim(),
      startDate: cleanStart,
      endDate: cleanEnd,
      daysCount: computedDays,
      reason: String(reason || 'Demande soumise depuis MisainaHUB Mobile / RH').trim(),
      interimName: interimName ? String(interimName).trim() : undefined,
      status: 'pending',
      createdAt: madagascarTodayISO(),
    });

    appendNotification(org, {
      title: 'Nouvelle demande de congé',
      body: 'Une demande de congé est en attente de validation RH.',
      category: 'conge',
      recipientRoleIds: org.roles
        .filter((candidate) => candidate.permissions.conges.approve)
        .map((candidate) => candidate.id),
      actionTarget: 'hr',
      resourceRef: leaveId,
    });

    appendAuditLog(org, {
      actorName: ctx.effectiveMember.fullName,
      actorRole: role?.name || 'Collaborateur',
      serviceName: 'hr-payroll-service',
      action: 'Demande de congé soumise',
      resourceRef: `${empName} · ${String(leaveType).trim()} (${computedDays}j)`,
    });
  });

  res.status(201).json(serializeStateForContext(ctx, nextOrg));
});

// 9. HR Service — Approve / Reject Leave Request
apiGatewayRouter.patch('/hr/leaves/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'conges', 'approve', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { status } = req.body ?? {};
  if (status !== 'approved' && status !== 'rejected') {
    return res.status(400).json({ error: 'Statut de congé invalide.' });
  }

  let found = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const leave = org.leaves.find((l) => l.id === id);
    if (leave) {
      found = true;
      leave.status = status;
      const targetMember =
        org.members.find((member) => member.employeeId === leave.employeeId) ||
        org.members.find((member) =>
          org.employees.some(
            (employee) =>
              employee.id === leave.employeeId && employee.memberId === member.id
          )
        );
      appendNotification(org, {
        title: status === 'approved' ? 'Congé approuvé par les RH' : 'Demande de congé refusée',
        body: `Votre demande (${leave.leaveType}, ${leave.daysCount}j : ${leave.startDate} → ${leave.endDate}) a été ${
          status === 'approved' ? 'approuvée' : 'refusée'
        } par ${access.actorName}.`,
        category: 'conge',
        recipientMemberId: targetMember?.id,
        recipientName: leave.employeeName,
        actionTarget: 'hr',
        resourceRef: leave.id,
      });
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'hr-payroll-service',
        action: status === 'approved' ? 'Demande de congé approuvée' : 'Demande de congé refusée',
        resourceRef: `${leave.employeeName} (${leave.daysCount}j)`,
      });
    }
  });

  if (!found) return res.status(404).json({ error: 'Demande introuvable.' });
  res.json(serializeStateForContext(ctx, nextOrg));
});

// 9b. HR Service — Attendance (Pointage inspired by Misaina23/pointage, employee-level)
apiGatewayRouter.patch('/hr/attendance/rule', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'rh_paie', 'update', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { scheduleStart, scheduleEnd, toleranceMinutes, date } = req.body ?? {};
  const startStr = /^\d{2}:\d{2}$/.test(String(scheduleStart || '')) ? String(scheduleStart) : '08:00';
  const endStr = /^\d{2}:\d{2}$/.test(String(scheduleEnd || '')) ? String(scheduleEnd) : '17:00';
  const tolerance = Math.min(120, Math.max(0, Number(toleranceMinutes ?? 15)));
  const targetDate = String(date || madagascarTodayISO()).slice(0, 10);

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    org.attendanceRule = {
      scheduleStart: startStr,
      scheduleEnd: endStr,
      toleranceMinutes: tolerance,
    };
    recomputeAttendanceForDate(org, targetDate);
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'hr-payroll-service',
      action: 'Règle horaire de pointage mise à jour',
      resourceRef: `${startStr}–${endStr} · tolérance ${tolerance} min`,
    });
  });

  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/hr/attendance/scan', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'rh_paie', 'create', 'hr');
  const selfAccess = checkAccess(ctx, 'rh_paie', 'read', 'hr');
  const { employeeId, badgeOrMatricule, qrPayload, eventType, date, time, source } = req.body ?? {};
  const targetDate = String(date || madagascarTodayISO()).slice(0, 10);

  const ownEmployee = resolveMemberEmployee(ctx.org, ctx.effectiveMember);
  const rawQr = String(qrPayload || badgeOrMatricule || '').trim();
  const qrParts = rawQr.startsWith('MHQR:') ? rawQr.split(':') : [];
  const qrIdentifier = qrParts.length >= 4 ? qrParts[2] : '';
  const qrIsValidForSelf =
    Boolean(ownEmployee) &&
    (qrParts[1] === ctx.org.slug || qrParts[1] === ctx.org.id) &&
    qrParts[3] === computeDailyQrSignature(ctx.org.id, qrIdentifier, targetDate) &&
    [ownEmployee!.id, ownEmployee!.matricule, ownEmployee!.fullName].some(
      (value) => normalizeName(value) === normalizeName(qrIdentifier)
    );
  const needle = String(badgeOrMatricule || '').trim().toLowerCase();
  const targetsSelf =
    Boolean(ownEmployee) &&
    (qrIsValidForSelf ||
      (employeeId && String(employeeId) === ownEmployee!.id) ||
      (needle.length > 0 &&
        (ownEmployee!.matricule.toLowerCase() === needle ||
          ownEmployee!.id.toLowerCase() === needle ||
          normalizeName(ownEmployee!.fullName) === normalizeName(String(badgeOrMatricule || '')))));

  if (!access.allowed && !(selfAccess.allowed && targetsSelf)) {
    return res.status(access.statusCode).json({ error: access.error });
  }
  const nowTime = new Date().toTimeString().slice(0, 5);
  const targetTime = /^\d{2}:\d{2}$/.test(String(time || '')) ? String(time) : nowTime;

  let lookupError: string | null = null;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);

    let extractedIdentifier = String(badgeOrMatricule || '').trim();
    let scanSource: 'Badge / Matricule' | 'Manuel' =
      source === 'Badge / Matricule' ? 'Badge / Matricule' : 'Manuel';

    // Support dynamic QR Pass from employee phone ("oubli de badge"): MHQR:<orgSlug>:<identifier>:<sig>
    const rawQr = String(qrPayload || badgeOrMatricule || '').trim();
    if (rawQr.startsWith('MHQR:')) {
      const parts = rawQr.split(':');
      if (parts.length >= 4) {
        const [, qrSlug, qrIdentifier, qrSig] = parts;
        if (qrSlug !== org.slug && qrSlug !== org.id) {
          lookupError = 'Ce QR Pass appartient à une autre organisation.';
          return;
        }
        const expectedSig = computeDailyQrSignature(org.id, qrIdentifier, targetDate);
        if (qrSig !== expectedSig) {
          lookupError = 'QR Pass expiré ou invalide pour aujourd’hui. Demandez à l’employé de rafraîchir son QR Pass.';
          return;
        }
        extractedIdentifier = qrIdentifier;
        scanSource = 'Badge / Matricule';
      }
    }

    const needle = extractedIdentifier.toLowerCase();
    const emp =
      org.employees.find((e) => e.id === employeeId) ||
      org.employees.find(
        (e) =>
          needle.length > 0 &&
          (e.matricule.toLowerCase() === needle ||
            e.fullName.toLowerCase() === needle ||
            e.id.toLowerCase() === needle)
      );

    if (!emp) {
      lookupError = 'Employé ou matricule introuvable dans cet espace.';
      return;
    }
    if (emp.status === 'inactive') {
      lookupError = `Le dossier de ${emp.fullName} est inactif (contrat clôturé).`;
      return;
    }

    let resolvedType: 'entry' | 'exit';
    if (eventType === 'entry' || eventType === 'exit') {
      resolvedType = eventType;
    } else {
      const todayEmpEvents = (org.attendanceEvents || [])
        .filter((ev) => ev.employeeId === emp.id && ev.date === targetDate)
        .sort((a, b) => a.time.localeCompare(b.time));
      const last = todayEmpEvents[todayEmpEvents.length - 1];
      resolvedType = last && last.eventType === 'entry' ? 'exit' : 'entry';
    }

    org.attendanceEvents!.unshift({
      id: `att-evt-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      employeeId: emp.id,
      employeeMatricule: emp.matricule,
      employeeName: emp.fullName,
      eventType: resolvedType,
      date: targetDate,
      time: targetTime,
      occurredAt: `${targetDate}T${targetTime}:00`,
      recordedBy: access.actorName,
      source: scanSource,
    });
    org.attendanceEvents = org.attendanceEvents!.slice(0, 1000);

    recomputeAttendanceForDate(org, targetDate);

    const matchedMember =
      org.members.find((member) => member.employeeId === emp.id) ||
      org.members.find((member) => member.id === emp.memberId);
    appendNotification(org, {
      title: resolvedType === 'entry' ? `Entrée validée (${targetTime})` : `Sortie validée (${targetTime})`,
      body: `Pointage ${rawQr.startsWith('MHQR:') ? 'par QR Pass mobile' : 'par badge/matricule'} enregistré par ${access.actorName} (${emp.matricule}).`,
      category: 'badge',
      recipientMemberId: matchedMember?.id,
      recipientName: emp.fullName,
      actionTarget: 'qrpass',
      resourceRef: emp.matricule,
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'hr-payroll-service',
      action: resolvedType === 'entry' ? 'Pointage Entrée enregistré' : 'Pointage Sortie enregistré',
      resourceRef: `${emp.matricule} · ${emp.fullName} (${targetDate} ${targetTime})`,
    });
  });

  if (lookupError) return res.status(404).json({ error: lookupError });
  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/hr/attendance/recompute', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'rh_paie', 'update', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const targetDate = String(req.body?.date || madagascarTodayISO()).slice(0, 10);
  let processed = 0;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    processed = recomputeAttendanceForDate(org, targetDate);
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'hr-payroll-service',
      action: 'Recalcul des présences du jour',
      resourceRef: `${targetDate} · ${processed} dossier(s)`,
    });
  });

  res.json(serializeOrgState(nextOrg));
});

// 9c. HR Service — Contracts Lifecycle (Stagiaire, CDD, CDI, Fonctionnaire, Agent public)
apiGatewayRouter.post('/hr/contracts', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'rh_paie', 'create', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    employeeId,
    contractType,
    publicEquivalentGrade,
    startDate,
    endDate,
    trialPeriodDays,
    status,
    notes,
  } = req.body ?? {};

  if (!employeeId || !contractType) {
    return res.status(400).json({ error: 'Employé et type de contrat requis.' });
  }

  let notFound = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const emp = org.employees.find((e) => e.id === employeeId);
    if (!emp) {
      notFound = true;
      return;
    }

    const validTypes: HrContractType[] = [
      'CDI',
      'CDD',
      'Stagiaire',
      'Stage',
      'Fonctionnaire',
      'Agent public (ECD/EFA)',
      'Consultant',
    ];
    const resolvedType: HrContractType = validTypes.includes(contractType) ? contractType : 'CDI';
    const resolvedStatus: HrContractRecord['status'] =
      status === 'Période d’essai' || status === 'En passation' || status === 'Rupture / Clôturé'
        ? status
        : 'Actif';
    emp.contractType = resolvedType;
    // Only activate the employee when the new contract is actually running; a
    // contract recorded as closed must not force the employee back to active.
    if (resolvedStatus === 'Rupture / Clôturé') {
      if (emp.status !== 'inactive') emp.status = 'on_leave';
    } else {
      emp.status = 'active';
    }

    const seq = String(nextSequenceFromRefs((org.hrContracts || []).map((c) => c.reference))).padStart(3, '0');
    const reference = `CTR-2026-${seq}`;
    const today = madagascarTodayISO();

    org.hrContracts!.unshift({
      id: `ctr-${Date.now()}`,
      reference,
      employeeId: emp.id,
      employeeMatricule: emp.matricule,
      employeeName: emp.fullName,
      contractType: resolvedType,
      publicEquivalentGrade: publicEquivalentGrade ? String(publicEquivalentGrade).trim() : undefined,
      startDate: String(startDate || today).slice(0, 10),
      endDate: endDate ? String(endDate).slice(0, 10) : undefined,
      trialPeriodDays: Math.max(0, Number(trialPeriodDays ?? 0)),
      status: resolvedStatus,
      renewalCount: 0,
      notes: notes ? String(notes).trim() : undefined,
      updatedAt: today,
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'hr-payroll-service',
      action: 'Contrat RH créé',
      resourceRef: `${reference} · ${emp.fullName} (${resolvedType})`,
    });
  });

  if (notFound) return res.status(404).json({ error: 'Employé introuvable.' });
  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/hr/contracts/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'rh_paie', 'update', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { action, status, endDate, terminationReason, terminationDate, handoverToEmployeeId, notes } =
    req.body ?? {};

  let found = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const ctr = org.hrContracts!.find((c) => c.id === id);
    if (!ctr) return;
    found = true;

    const today = madagascarTodayISO();
    const emp = org.employees.find((e) => e.id === ctr.employeeId);

    if (action === 'renew') {
      ctr.renewalCount += 1;
      ctr.status = 'Actif';
      if (endDate) ctr.endDate = String(endDate).slice(0, 10);
      ctr.terminationReason = undefined;
      ctr.terminationDate = undefined;
      if (emp) emp.status = 'active';
      ctr.updatedAt = today;
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'hr-payroll-service',
        action: `Contrat renouvelé (#${ctr.renewalCount})`,
        resourceRef: `${ctr.reference} · ${ctr.employeeName}`,
      });
      return;
    }

    if (
      status === 'Actif' ||
      status === 'Période d’essai' ||
      status === 'En passation' ||
      status === 'Rupture / Clôturé'
    ) {
      ctr.status = status;
    }
    if (endDate !== undefined) {
      ctr.endDate = endDate ? String(endDate).slice(0, 10) : undefined;
    }
    if (terminationReason !== undefined) {
      ctr.terminationReason = String(terminationReason).trim() || undefined;
    }
    if (terminationDate !== undefined) {
      ctr.terminationDate = terminationDate ? String(terminationDate).slice(0, 10) : today;
    }
    if (handoverToEmployeeId) {
      const replacement = org.employees.find((e) => e.id === handoverToEmployeeId);
      if (replacement) {
        ctr.handoverToEmployeeId = replacement.id;
        ctr.handoverToEmployeeName = replacement.fullName;
      }
    }
    if (notes !== undefined) {
      ctr.notes = String(notes).trim() || undefined;
    }
    ctr.updatedAt = today;

    if (ctr.status === 'Rupture / Clôturé' && emp) {
      // Only mark the employee inactive when no other contract is still running.
      const hasOtherActive = (org.hrContracts || []).some(
        (c) => c.id !== ctr.id && c.employeeId === emp.id && c.status !== 'Rupture / Clôturé'
      );
      if (!hasOtherActive) emp.status = 'inactive';
      if (!ctr.terminationDate) ctr.terminationDate = today;
    } else if ((ctr.status === 'Actif' || ctr.status === 'Période d’essai') && emp) {
      emp.status = 'active';
    }

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'hr-payroll-service',
      action: `Contrat RH mis à jour (${ctr.status})`,
      resourceRef: `${ctr.reference} · ${ctr.employeeName}${ctr.terminationReason ? ` · ${ctr.terminationReason}` : ''}`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Contrat RH introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

// 9d. HR Service — Autonomous Service Equipment & Handover (Matériel de service)
apiGatewayRouter.post('/hr/assets', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'rh_paie', 'create', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    name,
    category,
    serialOrPlate,
    condition,
    returnPolicy,
    assignedEmployeeId,
    linkedInventorySku,
    decrementInventory,
    notes,
  } = req.body ?? {};

  if (!name) {
    return res.status(400).json({ error: 'Désignation du matériel de service requise.' });
  }

  const validCategories = [
    'Ordinateur / IT',
    'Moto / Véhicule',
    'Smartphone / Téléphonie',
    'Badge / Clés',
    'Accessoire / Équipement',
  ] as const;
  const validConditions = ['Neuf', 'Bon', 'Usagé', 'À réparer'] as const;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const seq = String((org.serviceAssets?.length || 0) + 1).padStart(3, '0');
    const assetCode = `MAT-2026-${seq}`;
    const today = madagascarTodayISO();
    const holder = assignedEmployeeId
      ? org.employees.find((e) => e.id === assignedEmployeeId)
      : undefined;

    const resolvedPolicy = returnPolicy === 'Non restituable' ? 'Non restituable' : 'À rendre';
    const resolvedCategory = validCategories.includes(category) ? category : 'Ordinateur / IT';
    const resolvedCondition = validConditions.includes(condition) ? condition : 'Bon';

    let cleanSku: string | undefined;
    if (linkedInventorySku && org.enabledModules.includes('inventory')) {
      const invItem = org.inventory.find(
        (i) => i.sku.toLowerCase() === String(linkedInventorySku).trim().toLowerCase()
      );
      if (invItem) {
        cleanSku = invItem.sku;
        if (decrementInventory && invItem.quantityOnHand > 0) {
          invItem.quantityOnHand -= 1;
          appendStockMovement(org, {
            inventoryItemId: invItem.id,
            sku: invItem.sku,
            itemName: invItem.name,
            type: 'Dotation RH',
            quantityDelta: -1,
            balanceAfter: invItem.quantityOnHand,
            reference: assetCode,
            actorName: access.actorName,
          });
        }
      }
    }

    const history = [
      {
        date: today,
        action: holder ? `Enregistré & attribué à ${holder.fullName}` : 'Enregistré au parc de service RH',
        actor: access.actorName,
        note: cleanSku ? `Lien stock optionnel: ${cleanSku}` : undefined,
      },
    ];

    org.serviceAssets!.unshift({
      id: `ast-${Date.now()}`,
      assetCode,
      name: String(name).trim(),
      category: resolvedCategory,
      serialOrPlate: serialOrPlate ? String(serialOrPlate).trim() : undefined,
      condition: resolvedCondition,
      returnPolicy: resolvedPolicy,
      status: holder ? 'Attribué' : 'Disponible',
      assignedEmployeeId: holder?.id,
      assignedEmployeeName: holder?.fullName,
      assignedEmployeeMatricule: holder?.matricule,
      assignedAt: holder ? today : undefined,
      linkedInventorySku: cleanSku,
      notes: notes ? String(notes).trim() : undefined,
      history,
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'hr-payroll-service',
      action: holder ? 'Matériel de service attribué' : 'Matériel de service ajouté',
      resourceRef: `${assetCode} · ${String(name).trim()} (${resolvedPolicy})${holder ? ` -> ${holder.fullName}` : ''}`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/hr/assets/:id/assign', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'rh_paie', 'update', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { employeeId, isHandover, condition, note } = req.body ?? {};
  if (!employeeId) {
    return res.status(400).json({ error: 'Collaborateur destinataire requis.' });
  }

  let errMsg: string | null = null;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const asset = org.serviceAssets!.find((a) => a.id === id);
    const targetEmp = org.employees.find((e) => e.id === employeeId);
    if (!asset) {
      errMsg = 'Matériel introuvable.';
      return;
    }
    if (!targetEmp) {
      errMsg = 'Collaborateur destinataire introuvable.';
      return;
    }

    const today = madagascarTodayISO();
    const previousHolder = asset.assignedEmployeeName;

    asset.assignedEmployeeId = targetEmp.id;
    asset.assignedEmployeeName = targetEmp.fullName;
    asset.assignedEmployeeMatricule = targetEmp.matricule;
    asset.assignedAt = today;
    asset.returnedAt = undefined;
    asset.status = 'Attribué';
    if (
      condition === 'Neuf' ||
      condition === 'Bon' ||
      condition === 'Usagé' ||
      condition === 'À réparer'
    ) {
      asset.condition = condition;
    }

    const actionLabel =
      isHandover && previousHolder
        ? `Passation de ${previousHolder} vers ${targetEmp.fullName}`
        : `Attribué à ${targetEmp.fullName}`;

    asset.history.unshift({
      date: today,
      action: actionLabel,
      actor: access.actorName,
      note: note ? String(note).trim() : undefined,
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'hr-payroll-service',
      action: isHandover ? 'Passation de matériel de service' : 'Attribution de matériel de service',
      resourceRef: `${asset.assetCode} · ${asset.name} -> ${targetEmp.fullName}`,
    });
  });

  if (errMsg) return res.status(404).json({ error: errMsg });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/hr/assets/:id/return', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'rh_paie', 'update', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { condition, note, restockInventory } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const asset = org.serviceAssets!.find((a) => a.id === id);
    if (!asset) return;
    found = true;

    const today = madagascarTodayISO();
    const prevHolder = asset.assignedEmployeeName || 'Collaborateur';

    if (
      condition === 'Neuf' ||
      condition === 'Bon' ||
      condition === 'Usagé' ||
      condition === 'À réparer'
    ) {
      asset.condition = condition;
    }

    const isNonReturnable = asset.returnPolicy === 'Non restituable';
    asset.status = isNonReturnable ? 'Clôturé (non restituable)' : 'Disponible';
    asset.returnedAt = today;
    asset.assignedEmployeeId = undefined;
    asset.assignedEmployeeName = undefined;
    asset.assignedEmployeeMatricule = undefined;

    if (!isNonReturnable && restockInventory && asset.linkedInventorySku && org.enabledModules.includes('inventory')) {
      const invItem = org.inventory.find(
        (i) => i.sku.toLowerCase() === asset.linkedInventorySku!.toLowerCase()
      );
      if (invItem) {
        invItem.quantityOnHand += 1;
        appendStockMovement(org, {
          inventoryItemId: invItem.id,
          sku: invItem.sku,
          itemName: invItem.name,
          type: 'Retour RH',
          quantityDelta: 1,
          balanceAfter: invItem.quantityOnHand,
          reference: asset.assetCode,
          actorName: access.actorName,
        });
      }
    }

    asset.history.unshift({
      date: today,
      action: isNonReturnable
        ? `Clôturé comme non restituable (${prevHolder})`
        : `Restitué par ${prevHolder} -> disponible au parc RH`,
      actor: access.actorName,
      note: note ? String(note).trim() : undefined,
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'hr-payroll-service',
      action: isNonReturnable ? 'Dotation non restituable clôturée' : 'Matériel de service restitué',
      resourceRef: `${asset.assetCode} · ${asset.name} (${prevHolder})`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Matériel introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

// 9e. HR -> DocuSign 1-click document generation linked to Employees (Contracts & Assets)
apiGatewayRouter.post('/hr/contracts/:id/send-to-sign', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'rh_paie', 'update', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  if (!ctx.org.enabledModules.includes('documents')) {
    return res.status(403).json({ error: 'Activez le module Documents & Signature pour envoyer un contrat à signer.' });
  }

  const { id } = req.params;
  let found = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const ctr = org.hrContracts!.find((c) => c.id === id);
    if (!ctr) return;
    found = true;

    const existingDoc = ctr.linkedDocumentId
      ? org.documents.find((d) => d.id === ctr.linkedDocumentId)
      : undefined;
    if (existingDoc) return;

    const emp = org.employees.find((e) => e.id === ctr.employeeId);
    const seq = nextSequenceFromRefs(org.documents.map((d) => d.reference));
    const reference = `RH-CTR-2026-0${seq}`;
    const docId = `doc-${Date.now()}-${Math.floor(Math.random() * 999)}`;

    org.documents.unshift({
      id: docId,
      reference,
      title: `Contrat ${ctr.contractType} — ${ctr.employeeName} (${ctr.reference})`,
      category: `Contrat RH · ${ctr.contractType}`,
      targetType: 'Employé / Personnel RH',
      counterparty: `${ctr.employeeName} (${ctr.employeeMatricule})`,
      summaryContent: [
        `Contrat de travail / engagement ${ctr.contractType} référence ${ctr.reference}.`,
        `Collaborateur : ${ctr.employeeName} · Matricule ${ctr.employeeMatricule}${emp ? ` · Poste : ${emp.jobTitle} (${emp.department})` : ''}.`,
        `Date de début : ${ctr.startDate}${ctr.endDate ? ` · Fin prévue : ${ctr.endDate}` : ' · Durée indéterminée'}.`,
        ctr.publicEquivalentGrade ? `Grade / Équivalent public : ${ctr.publicEquivalentGrade}.` : null,
        `Période d’essai : ${ctr.trialPeriodDays} jours. Statut actuel : ${ctr.status}.`,
        ctr.notes ? `Mentions : ${ctr.notes}` : null,
      ]
        .filter(Boolean)
        .join(' '),
      fileName: `contrat_${ctr.reference.toLowerCase()}.html`,
      status: 'En attente de visa',
      createdAt: madagascarTodayISO(),
      employeeId: ctr.employeeId,
      employeeMatricule: ctr.employeeMatricule,
      employeeName: ctr.employeeName,
      hrContractId: ctr.id,
      requiresEmployeeSignature: true,
    });

    ctr.linkedDocumentId = docId;
    ctr.linkedDocumentRef = reference;

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'docs-signature-service',
      action: 'Contrat RH envoyé en signature employé + visa',
      resourceRef: `${reference} · ${ctr.employeeName}`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Contrat RH introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/hr/assets/:id/send-to-sign', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'rh_paie', 'update', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  if (!ctx.org.enabledModules.includes('documents')) {
    return res.status(403).json({ error: 'Activez le module Documents & Signature pour émettre un PV de dotation.' });
  }

  const { id } = req.params;
  let found = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const ast = org.serviceAssets!.find((a) => a.id === id);
    if (!ast) return;
    found = true;

    const seq = nextSequenceFromRefs(org.documents.map((d) => d.reference));
    const reference = `RH-MAT-2026-0${seq}`;
    const docId = `doc-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const emp = ast.assignedEmployeeId
      ? org.employees.find((e) => e.id === ast.assignedEmployeeId)
      : undefined;

    org.documents.unshift({
      id: docId,
      reference,
      title: `PV Dotation / Passation Matériel — ${ast.assetCode} (${ast.name})`,
      category: 'Dotation Matériel RH',
      targetType: 'Employé / Personnel RH',
      counterparty: emp ? `${emp.fullName} (${emp.matricule})` : 'Parc RH / Détenteur',
      summaryContent: [
        `Procès-verbal de mise à disposition / prise en charge de matériel de service (${ast.assetCode}).`,
        `Équipement : ${ast.name} · Catégorie : ${ast.category}${ast.serialOrPlate ? ` · N° Série/Immat : ${ast.serialOrPlate}` : ''}.`,
        `État constaté : ${ast.condition} · Règle : ${ast.returnPolicy}.`,
        emp ? `Collaborateur signataire : ${emp.fullName} (${emp.matricule} · ${emp.department}).` : null,
        ast.notes ? `Accessoires / Notes : ${ast.notes}` : null,
      ]
        .filter(Boolean)
        .join(' '),
      fileName: `pv_${ast.assetCode.toLowerCase()}.html`,
      status: 'En attente de visa',
      createdAt: madagascarTodayISO(),
      employeeId: emp?.id,
      employeeMatricule: emp?.matricule,
      employeeName: emp?.fullName,
      serviceAssetId: ast.id,
      requiresEmployeeSignature: Boolean(emp),
    });

    ast.linkedDocumentId = docId;
    ast.linkedDocumentRef = reference;

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'docs-signature-service',
      action: 'PV matériel envoyé en signature employé',
      resourceRef: `${reference} · ${ast.assetCode}`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Matériel introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

// 10. Sales & CRM Service — Shared helpers for stock resolution, invoice creation, quotes, and document exchange
function resolveStockLines(
  org: OrganizationWorkspace,
  rawItems: Array<{ inventoryItemId?: unknown; quantity?: unknown }>,
  deductStock: boolean,
  movementRef: string,
  actorName: string
): { items?: InvoiceLineItem[]; error?: string } {
  if (rawItems.length === 0) return {};

  const requestedByItem = new Map<string, number>();
  for (const line of rawItems) {
    const itemId = String(line?.inventoryItemId || '').trim();
    const qty = Math.floor(Number(line?.quantity || 0));
    if (!itemId || !Number.isFinite(qty) || qty <= 0) {
      return { error: 'Ligne article invalide (article et quantité >= 1 requis).' };
    }
    requestedByItem.set(itemId, (requestedByItem.get(itemId) || 0) + qty);
  }

  const resolved: InvoiceLineItem[] = [];
  for (const [itemId, qty] of requestedByItem.entries()) {
    const invItem = org.inventory.find((i) => i.id === itemId);
    if (!invItem) {
      return { error: 'Article de stock introuvable dans cet espace.' };
    }
    if (invItem.quantityOnHand < qty) {
      return {
        error: `Stock insuffisant pour ${invItem.name} (${invItem.sku}) : ${invItem.quantityOnHand} disponible(s), ${qty} demandé(s).`,
      };
    }
    resolved.push({
      inventoryItemId: invItem.id,
      sku: invItem.sku,
      name: invItem.name,
      quantity: qty,
      unitPriceMga: invItem.unitPriceMga,
      lineTotalMga: Math.round(qty * invItem.unitPriceMga),
    });
  }

  if (deductStock) {
    for (const line of resolved) {
      const invItem = org.inventory.find((i) => i.id === line.inventoryItemId)!;
      invItem.quantityOnHand -= line.quantity;
      appendStockMovement(org, {
        inventoryItemId: invItem.id,
        sku: invItem.sku,
        itemName: invItem.name,
        type: 'Sortie Vente',
        quantityDelta: -line.quantity,
        balanceAfter: invItem.quantityOnHand,
        reference: movementRef,
        actorName,
      });
    }
  }

  return { items: resolved };
}

function linkSalesDocToDocuments(
  org: OrganizationWorkspace,
  kind: 'Facture' | 'Devis / Proforma',
  refNumber: string,
  clientName: string,
  clientNif: string,
  totalTtcMga: number,
  items?: InvoiceLineItem[]
): { docId?: string; docRef?: string } {
  if (!org.enabledModules.includes('documents')) return {};
  const seq = nextSequenceFromRefs(org.documents.map((d) => d.reference));
  const ref = `VISA-VTE-2026-0${seq}`;
  const docId = `doc-${Date.now()}-${Math.floor(Math.random() * 999)}`;
  const linesSummary =
    items && items.length > 0
      ? ` · Articles : ${items.map((i) => `${i.quantity}x ${i.sku}`).join(', ')}`
      : '';
  org.documents.unshift({
    id: docId,
    reference: ref,
    title: `${kind} ${refNumber} — ${clientName}`,
    category: kind === 'Facture' ? 'Facture Ariary' : 'Devis / Proforma',
    targetType: 'Client',
    counterparty: clientName,
    summaryContent: `${kind} ${refNumber} · NIF ${clientNif} · Total TTC ${totalTtcMga.toLocaleString('fr-FR')} Ar${linesSummary}`,
    fileName: `${refNumber.toLowerCase()}.html`,
    status: 'En attente de visa',
    createdAt: madagascarTodayISO(),
  });
  return { docId, docRef: ref };
}

apiGatewayRouter.post('/sales/rentals', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'create', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    type,
    title,
    description,
    priceMga,
    billingPeriod,
    propertyNumber,
    vehicleType,
    includesDriver,
    capacity,
  } = req.body ?? {};
  const price = Number(priceMga);
  if (
    (type !== 'logement' && type !== 'transport') ||
    !String(title || '').trim() ||
    !Number.isFinite(price) ||
    price <= 0 ||
    !['jour', 'mois', 'trajet'].includes(billingPeriod)
  ) {
    return res.status(400).json({ error: 'Type, intitulé, tarif et période de facturation valides requis.' });
  }
  if (type === 'logement' && billingPeriod === 'trajet') {
    return res.status(400).json({ error: 'Un logement doit être facturé au jour ou au mois.' });
  }
  if (
    type === 'transport' &&
    vehicleType !== undefined &&
    !['Moto', 'Voiture', 'Autre'].includes(vehicleType)
  ) {
    return res.status(400).json({ error: 'Type de véhicule invalide.' });
  }
  if (capacity !== undefined && (!Number.isInteger(Number(capacity)) || Number(capacity) < 1)) {
    return res.status(400).json({ error: 'Capacité invalide.' });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const listings = org.rentalListings || (org.rentalListings = []);
    const seq = nextSequenceFromRefs(listings.map((listing) => listing.reference));
    const listing: RentalListingRecord = {
      id: `rental-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      reference: `${type === 'logement' ? 'LOG' : 'TRP'}-${String(seq).padStart(4, '0')}`,
      type,
      title: String(title).trim().slice(0, 120),
      description: String(description || '').trim().slice(0, 2000),
      priceMga: Math.round(price),
      billingPeriod,
      availability: 'available',
      propertyNumber: type === 'logement' ? String(propertyNumber || '').trim().slice(0, 80) : undefined,
      vehicleType: type === 'transport' ? vehicleType : undefined,
      includesDriver: type === 'transport' ? Boolean(includesDriver) : undefined,
      capacity: type === 'transport' && capacity !== undefined ? Number(capacity) : undefined,
      createdAt: madagascarTodayISO(),
    };
    listings.unshift(listing);
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'sales-crm-service',
      action: type === 'logement' ? 'Logement ajouté au catalogue' : 'Véhicule ajouté au catalogue',
      resourceRef: `${listing.reference} · ${listing.title}`,
    });
  });
  res.status(201).json(serializeStateForContext(ctx, nextOrg));
});

apiGatewayRouter.patch('/sales/rentals/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'update', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  const { title, description, priceMga, billingPeriod, availability, propertyNumber, vehicleType, includesDriver, capacity } = req.body ?? {};
  if (availability !== undefined && availability !== 'available' && availability !== 'unavailable') {
    return res.status(400).json({ error: 'Disponibilité invalide.' });
  }
  if (billingPeriod !== undefined && !['jour', 'mois', 'trajet'].includes(billingPeriod)) {
    return res.status(400).json({ error: 'Période de facturation invalide.' });
  }
  if (priceMga !== undefined && (!Number.isFinite(Number(priceMga)) || Number(priceMga) <= 0)) {
    return res.status(400).json({ error: 'Tarif invalide.' });
  }
  const existingListing = (ctx.org.rentalListings || []).find((item) => item.id === id);
  if (!existingListing) return res.status(404).json({ error: 'Offre introuvable.' });
  if (title !== undefined && !String(title).trim()) {
    return res.status(400).json({ error: 'Le nom de l’offre ne peut pas être vide.' });
  }
  if (existingListing.type === 'logement' && billingPeriod === 'trajet') {
    return res.status(400).json({ error: 'Un logement doit être facturé au jour ou au mois.' });
  }
  if (
    vehicleType !== undefined &&
    (existingListing.type !== 'transport' || !['Moto', 'Voiture', 'Autre'].includes(vehicleType))
  ) {
    return res.status(400).json({ error: 'Type de véhicule invalide.' });
  }
  if (
    capacity !== undefined &&
    (existingListing.type !== 'transport' || !Number.isInteger(Number(capacity)) || Number(capacity) < 1)
  ) {
    return res.status(400).json({ error: 'Capacité invalide.' });
  }
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const listing = (org.rentalListings || []).find((item) => item.id === id);
    if (!listing) return;
    if (title !== undefined) listing.title = String(title).trim().slice(0, 120);
    if (description !== undefined) listing.description = String(description).trim().slice(0, 2000);
    if (priceMga !== undefined) listing.priceMga = Math.round(Number(priceMga));
    if (billingPeriod !== undefined) listing.billingPeriod = billingPeriod;
    if (availability !== undefined) listing.availability = availability;
    if (propertyNumber !== undefined && listing.type === 'logement') {
      listing.propertyNumber = String(propertyNumber).trim().slice(0, 80);
    }
    if (vehicleType !== undefined && listing.type === 'transport') {
      listing.vehicleType = vehicleType;
    }
    if (includesDriver !== undefined && listing.type === 'transport') {
      listing.includesDriver = Boolean(includesDriver);
    }
    if (capacity !== undefined && listing.type === 'transport') {
      listing.capacity = Number(capacity);
    }
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'sales-crm-service',
      action: 'Offre logement / transport mise à jour',
      resourceRef: `${listing.reference} · ${listing.title}`,
    });
  });
  res.json(serializeStateForContext(ctx, nextOrg));
});

apiGatewayRouter.delete('/sales/rentals/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'delete', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  if (!(ctx.org.rentalListings || []).some((listing) => listing.id === id)) {
    return res.status(404).json({ error: 'Offre introuvable.' });
  }
  if (
    (ctx.org.rentalLeases || []).some((lease) => lease.listingId === id) ||
    (ctx.org.clientServiceRequests || []).some((request) => request.listingId === id)
  ) {
    return res.status(409).json({
      error: 'Cette offre possède un historique. Rendez-la indisponible au lieu de la supprimer.',
    });
  }
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    org.rentalListings = (org.rentalListings || []).filter((listing) => listing.id !== id);
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'sales-crm-service',
      action: 'Offre logement / transport supprimée',
      resourceRef: id,
    });
  });
  res.json(serializeStateForContext(ctx, nextOrg));
});

apiGatewayRouter.post('/sales/rental-leases', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'create', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { listingId, tenantMemberId, startsAt, endsAt, priceMga, notes } = req.body ?? {};
  const listing = (ctx.org.rentalListings || []).find((item) => item.id === listingId);
  const tenant = ctx.org.members.find(
    (member) =>
      member.id === tenantMemberId &&
      member.roleId === 'role-client' &&
      member.status === 'active'
  );
  const price = Number(priceMga);
  if (!listing || !tenant) {
    return res.status(400).json({ error: 'Offre et compte client actif requis.' });
  }
  if (listing.availability !== 'available') {
    return res.status(409).json({ error: 'Cette offre est indiquée comme indisponible.' });
  }
  if ((ctx.org.rentalLeases || []).some((lease) => lease.listingId === listing.id && lease.status === 'active')) {
    return res.status(409).json({ error: 'Cette offre possède déjà une location active.' });
  }
  if (!isValidIsoDate(startsAt)) {
    return res.status(400).json({ error: 'Date de début invalide.' });
  }
  if (endsAt && (!isValidIsoDate(endsAt) || endsAt < startsAt)) {
    return res.status(400).json({ error: 'Date de fin invalide.' });
  }
  if (!Number.isFinite(price) || price <= 0) {
    return res.status(400).json({ error: 'Tarif de location invalide.' });
  }
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const leases = org.rentalLeases || (org.rentalLeases = []);
    const lease: RentalLeaseRecord = {
      id: `lease-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      listingId: listing.id,
      tenantMemberId: tenant.id,
      tenantName: tenant.fullName,
      startsAt,
      endsAt: endsAt || undefined,
      billingPeriod: listing.billingPeriod,
      priceMga: Math.round(price),
      status: 'active',
      notes: String(notes || '').trim().slice(0, 1000) || undefined,
      createdAt: madagascarTodayISO(),
    };
    leases.unshift(lease);
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'sales-crm-service',
      action: 'Location créée',
      resourceRef: `${listing.reference} · ${tenant.fullName}`,
    });
  });
  res.status(201).json(serializeStateForContext(ctx, nextOrg));
});

apiGatewayRouter.patch('/sales/rental-leases/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'update', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  const { status, startsAt, endsAt, priceMga, notes } = req.body ?? {};
  if (status !== undefined && status !== 'active' && status !== 'ended') {
    return res.status(400).json({ error: 'Statut de location invalide.' });
  }
  if (startsAt !== undefined && !isValidIsoDate(startsAt)) {
    return res.status(400).json({ error: 'Date de début invalide.' });
  }
  if (endsAt && !isValidIsoDate(endsAt)) {
    return res.status(400).json({ error: 'Date de fin invalide.' });
  }
  if (priceMga !== undefined && (!Number.isFinite(Number(priceMga)) || Number(priceMga) <= 0)) {
    return res.status(400).json({ error: 'Tarif de location invalide.' });
  }
  const existingLease = (ctx.org.rentalLeases || []).find((lease) => lease.id === id);
  if (!existingLease) return res.status(404).json({ error: 'Location introuvable.' });
  if (
    status === 'active' &&
    (ctx.org.rentalLeases || []).some(
      (lease) =>
        lease.id !== id &&
        lease.listingId === existingLease.listingId &&
        lease.status === 'active'
    )
  ) {
    return res.status(409).json({ error: 'Une autre location active utilise déjà cette offre.' });
  }
  const effectiveStart = startsAt === undefined ? existingLease.startsAt : String(startsAt);
  const effectiveEnd = endsAt === undefined ? existingLease.endsAt : String(endsAt);
  if (effectiveEnd && effectiveEnd < effectiveStart) {
    return res.status(400).json({ error: 'La date de fin doit être postérieure à la date de début.' });
  }
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const lease = (org.rentalLeases || []).find((item) => item.id === id);
    if (!lease) return;
    if (status !== undefined) lease.status = status;
    if (startsAt !== undefined) lease.startsAt = String(startsAt);
    if (endsAt !== undefined) lease.endsAt = String(endsAt).trim() || undefined;
    if (priceMga !== undefined) lease.priceMga = Math.round(Number(priceMga));
    if (notes !== undefined) lease.notes = String(notes).trim().slice(0, 1000) || undefined;
  });
  res.json(serializeStateForContext(ctx, nextOrg));
});

apiGatewayRouter.post('/sales/rental-leases/:id/payments', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'approve', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const lease = (ctx.org.rentalLeases || []).find((item) => item.id === req.params.id);
  if (!lease) return res.status(404).json({ error: 'Location ou réservation introuvable.' });

  const { amountMga, paymentMethod, paymentReference, paidAt } = req.body ?? {};
  const amount = Number(amountMga);
  const validMethods: InvoiceRecord['paymentMethod'][] = [
    'MVola',
    'Orange Money',
    'Airtel Money',
    'Virement',
    'Espèces',
  ];
  const reference = typeof paymentReference === 'string' ? paymentReference.trim() : '';
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Le montant encaissé doit être un nombre entier positif en MGA.' });
  }
  if (!validMethods.includes(paymentMethod)) {
    return res.status(400).json({ error: 'Moyen de paiement invalide.' });
  }
  if (!reference || reference.length > 80) {
    return res.status(400).json({ error: 'Référence de paiement requise (80 caractères maximum).' });
  }
  if (
    (ctx.org.rentalPayments || []).some(
      (payment) =>
        payment.paymentMethod === paymentMethod &&
        payment.paymentReference.toLowerCase() === reference.toLowerCase()
    )
  ) {
    return res.status(409).json({ error: 'Cette référence de paiement a déjà été enregistrée.' });
  }
  if (!isValidIsoDate(paidAt) || paidAt > madagascarTodayISO()) {
    return res.status(400).json({ error: 'Date d’encaissement invalide.' });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const payments = org.rentalPayments || (org.rentalPayments = []);
    const year = paidAt.slice(0, 4);
    const yearPrefix = `REC-LOC-${year}-`;
    const sequence = nextSequenceFromRefs(
      payments
        .map((payment) => payment.receiptNumber)
        .filter((receiptNumber) => receiptNumber.startsWith(yearPrefix))
    );
    const listing = (org.rentalListings || []).find((item) => item.id === lease.listingId);
    const payment: RentalPaymentRecord = {
      id: `rental-payment-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      receiptNumber: `${yearPrefix}${String(sequence).padStart(5, '0')}`,
      leaseId: lease.id,
      listingId: lease.listingId,
      listingTitle: listing?.title || 'Offre supprimée',
      listingReference: listing?.reference || lease.listingId,
      tenantMemberId: lease.tenantMemberId,
      tenantName: lease.tenantName,
      rentalStartsAt: lease.startsAt,
      rentalEndsAt: lease.endsAt,
      billingPeriod: lease.billingPeriod,
      rentalPriceMga: lease.priceMga,
      amountMga: amount,
      paymentMethod,
      paymentReference: reference.slice(0, 80),
      paidAt,
      recordedBy: access.actorName,
      createdAt: madagascarNowStamp(),
    };
    payments.unshift(payment);
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'sales-crm-service',
      action: 'Paiement de location encaissé',
      resourceRef: `${payment.receiptNumber} · ${listing?.reference || lease.listingId} · ${payment.paymentReference}`,
    });
  });
  res.status(201).json(serializeStateForContext(ctx, nextOrg));
});

apiGatewayRouter.patch('/sales/client-requests/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'update', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  const { status, adminResponse } = req.body ?? {};
  if (status !== 'accepted' && status !== 'declined' && status !== 'cancelled') {
    return res.status(400).json({ error: 'Décision client invalide.' });
  }
  const existingRequest = (ctx.org.clientServiceRequests || []).find((item) => item.id === id);
  if (!existingRequest) return res.status(404).json({ error: 'Demande client introuvable.' });
  const cancellingReservation =
    existingRequest.status === 'accepted' &&
    existingRequest.type === 'transport-booking' &&
    status === 'cancelled';
  if (
    (existingRequest.status !== 'pending' && !cancellingReservation) ||
    (status === 'cancelled' && !cancellingReservation)
  ) {
    return res.status(409).json({ error: 'Cette demande a déjà été traitée.' });
  }
  const requestedListing = existingRequest.listingId
    ? (ctx.org.rentalListings || []).find((listing) => listing.id === existingRequest.listingId)
    : undefined;
  if (status === 'accepted' && existingRequest.type === 'transport-booking') {
    const alreadyReserved = (ctx.org.rentalLeases || []).some(
      (lease) =>
        lease.listingId === existingRequest.listingId &&
        lease.status === 'active' &&
        lease.clientRequestId !== existingRequest.id
    );
    if (!requestedListing || requestedListing.availability !== 'available' || alreadyReserved) {
      return res.status(409).json({ error: 'Ce véhicule a été rendu indisponible avant la confirmation.' });
    }
  }
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const request = (org.clientServiceRequests || []).find((item) => item.id === id);
    if (!request) return;
    request.status = status;
    request.adminResponse = String(adminResponse || '').trim().slice(0, 500) || undefined;
    if (request.type === 'transport-booking' && status === 'accepted' && requestedListing) {
      const leases = org.rentalLeases || (org.rentalLeases = []);
      leases.unshift({
        id: `lease-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        clientRequestId: request.id,
        listingId: requestedListing.id,
        tenantMemberId: request.memberId,
        tenantName: request.memberName,
        startsAt: request.desiredDate || madagascarTodayISO(),
        endsAt: request.desiredEndDate,
        billingPeriod: requestedListing.billingPeriod,
        priceMga: requestedListing.priceMga,
        status: 'active',
        notes: request.message,
        createdAt: madagascarTodayISO(),
      });
    } else if (request.type === 'transport-booking' && cancellingReservation) {
      const reservationLease = (org.rentalLeases || []).find(
        (lease) => lease.clientRequestId === request.id && lease.status === 'active'
      );
      if (reservationLease) reservationLease.status = 'ended';
    }
    appendNotification(org, {
      title: cancellingReservation ? 'Réservation annulée' : 'Réponse à votre demande',
      body: request.adminResponse || (
        cancellingReservation
          ? 'Votre réservation a été annulée par l’organisation.'
          : status === 'accepted'
            ? request.type === 'transport-booking'
              ? 'Votre demande de transport est confirmée.'
              : 'Votre demande a été acceptée.'
            : 'Votre demande ne peut pas être acceptée.'
      ),
      category: 'client',
      recipientMemberId: request.memberId,
      recipientName: request.memberName,
      actionTarget: 'client',
      resourceRef: request.id,
    });
  });
  res.json(serializeStateForContext(ctx, nextOrg));
});

apiGatewayRouter.patch('/sales/client-payment-submissions/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'approve', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  const { status } = req.body ?? {};
  if (status !== 'accepted' && status !== 'rejected') {
    return res.status(400).json({ error: 'Décision de paiement invalide.' });
  }
  const submission = (ctx.org.clientPaymentSubmissions || []).find((item) => item.id === id);
  if (!submission) return res.status(404).json({ error: 'Déclaration de paiement introuvable.' });
  if (submission.status !== 'pending') {
    return res.status(409).json({ error: 'Cette déclaration a déjà été traitée.' });
  }
  const invoice = ctx.org.invoices.find((item) => item.id === submission.invoiceId);
  if (!invoice || invoice.clientMemberId !== submission.memberId) {
    return res.status(409).json({ error: 'La facture associée au paiement n’est plus valide.' });
  }
  const paidSoFar = invoice.amountPaidMga ?? (invoice.status === 'paid' ? invoice.totalTtcMga : 0);
  if (status === 'accepted' && paidSoFar + submission.amountMga > invoice.totalTtcMga) {
    return res.status(409).json({ error: 'Ce paiement dépasse le solde de la facture.' });
  }
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const currentSubmission = (org.clientPaymentSubmissions || []).find((item) => item.id === id);
    const currentInvoice = org.invoices.find((item) => item.id === submission.invoiceId);
    if (!currentSubmission || !currentInvoice || currentSubmission.status !== 'pending') return;
    currentSubmission.status = status;
    currentSubmission.reviewedAt = madagascarNowStamp();
    if (status === 'accepted') {
      currentInvoice.amountPaidMga = paidSoFar + submission.amountMga;
      if (currentInvoice.amountPaidMga >= currentInvoice.totalTtcMga) {
        currentInvoice.status = 'paid';
        currentInvoice.paymentMethod = submission.paymentMethod;
        currentInvoice.paymentReference = submission.paymentReference;
      }
    }
    appendNotification(org, {
      title: status === 'accepted' ? 'Paiement confirmé' : 'Paiement à vérifier',
      body: status === 'accepted'
        ? `Votre paiement de ${submission.amountMga.toLocaleString('fr-FR')} Ar a été confirmé.`
        : 'Votre déclaration de paiement a été refusée. Contactez votre organisation.',
      category: 'client',
      recipientMemberId: submission.memberId,
      recipientName: submission.memberName,
      actionTarget: 'client',
      resourceRef: submission.invoiceNumber,
    });
  });
  res.json(serializeStateForContext(ctx, nextOrg));
});

apiGatewayRouter.get('/client/portal', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  if (ctx.realMember.roleId !== 'role-client') {
    return res.status(403).json({ error: 'Cette fonction est réservée aux comptes clients.' });
  }
  if (!ctx.org.enabledModules.includes('sales')) {
    return res.status(403).json({ error: 'Le module Ventes doit être activé par votre organisation.' });
  }
  res.json(serializeMobileState(ctx.org, ctx.realMember));
});

apiGatewayRouter.post('/client/requests', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  if (ctx.realMember.roleId !== 'role-client' || !ctx.org.enabledModules.includes('sales')) {
    return res.status(403).json({ error: 'Cette fonction est réservée aux clients des organisations activées.' });
  }
  const { type, listingId, message, desiredDate } = req.body ?? {};
  const desiredEndDate = req.body?.desiredEndDate;
  if (!['availability', 'neighboring-room', 'transport-booking'].includes(type)) {
    return res.status(400).json({ error: 'Type de demande invalide.' });
  }
  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Votre demande doit contenir un message.' });
  }
  const listing = listingId
    ? (ctx.org.rentalListings || []).find((item) => item.id === listingId)
    : undefined;
  if (type === 'neighboring-room') {
    const ownActiveLease = (ctx.org.rentalLeases || []).some(
      (lease) =>
        lease.listingId === listingId &&
        lease.tenantMemberId === ctx.realMember.id &&
        lease.status === 'active'
    );
    if (!listing || listing.type !== 'logement' || !ownActiveLease) {
      return res.status(400).json({ error: 'La demande de logement voisin doit être liée à votre location active.' });
    }
  } else if (type === 'transport-booking') {
    const hasActiveLease = (ctx.org.rentalLeases || []).some(
      (lease) => lease.listingId === listingId && lease.status === 'active'
    );
    if (!listing || listing.type !== 'transport' || listing.availability !== 'available' || hasActiveLease) {
      return res.status(409).json({ error: 'Ce véhicule n’est pas actuellement disponible.' });
    }
    if (
      !isValidIsoDate(desiredDate) ||
      !isValidIsoDate(desiredEndDate) ||
      desiredDate < madagascarTodayISO() ||
      desiredEndDate < desiredDate
    ) {
      return res.status(400).json({ error: 'Dates de début et de fin requises pour demander le transport.' });
    }
  } else if (listingId && !listing) {
    return res.status(404).json({ error: 'Offre introuvable.' });
  }
  if (desiredDate && !isValidIsoDate(desiredDate)) {
    return res.status(400).json({ error: 'Date souhaitée invalide.' });
  }
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const requests = org.clientServiceRequests || (org.clientServiceRequests = []);
    const request: ClientServiceRequestRecord = {
      id: `client-request-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      memberId: ctx.realMember.id,
      memberName: ctx.realMember.fullName,
      type,
      listingId: listing?.id,
      message: message.trim().slice(0, 1000),
      desiredDate: desiredDate ? String(desiredDate) : undefined,
      desiredEndDate: type === 'transport-booking' ? desiredEndDate : undefined,
      status: 'pending',
      createdAt: madagascarNowStamp(),
    };
    requests.unshift(request);
    const recipientRoleIds = org.roles
      .filter(
        (role) =>
          role.permissions.ventes_factures.update ||
          role.permissions.ventes_factures.approve
      )
      .map((role) => role.id);
    appendNotification(org, {
      title: 'Nouvelle demande client',
      body: `${ctx.realMember.fullName} a envoyé une demande.`,
      category: 'client',
      recipientRoleIds,
      actionTarget: 'rentals',
      resourceRef: request.id,
    });
  });
  res.status(201).json(serializeStateForContext(ctx, nextOrg));
});

apiGatewayRouter.post('/client/payment-submissions', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  if (ctx.realMember.roleId !== 'role-client' || !ctx.org.enabledModules.includes('sales')) {
    return res.status(403).json({ error: 'Cette fonction est réservée aux clients des organisations activées.' });
  }
  const { invoiceId, amountMga, paymentMethod, paymentReference, note } = req.body ?? {};
  const invoice = ctx.org.invoices.find(
    (item) => item.id === invoiceId && item.clientMemberId === ctx.realMember.id
  );
  if (!invoice || invoice.status === 'cancelled') {
    return res.status(404).json({ error: 'Facture client introuvable ou non payable.' });
  }
  const validMethods: InvoiceRecord['paymentMethod'][] = [
    'MVola',
    'Orange Money',
    'Airtel Money',
    'Virement',
    'Espèces',
  ];
  const amount = Number(amountMga);
  const reference = typeof paymentReference === 'string' ? paymentReference.trim() : '';
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(Math.round(amount))) {
    return res.status(400).json({ error: 'Montant de paiement invalide.' });
  }
  if (!validMethods.includes(paymentMethod)) {
    return res.status(400).json({ error: 'Moyen de paiement invalide.' });
  }
  if (!reference || reference.length > 80) {
    return res.status(400).json({ error: 'Référence de transaction requise (80 caractères maximum).' });
  }
  const paid = invoice.amountPaidMga ?? (invoice.status === 'paid' ? invoice.totalTtcMga : 0);
  const pending = (ctx.org.clientPaymentSubmissions || [])
    .filter((submission) => submission.invoiceId === invoice.id && submission.status === 'pending')
    .reduce((sum, submission) => sum + submission.amountMga, 0);
  if (paid + pending + amount > invoice.totalTtcMga) {
    return res.status(400).json({ error: 'Le paiement dépasse le solde restant de cette facture.' });
  }
  if (invoice.status === 'paid' || paid >= invoice.totalTtcMga) {
    return res.status(409).json({ error: 'Cette facture est déjà réglée.' });
  }
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const submissions = org.clientPaymentSubmissions || (org.clientPaymentSubmissions = []);
    const submission: ClientPaymentSubmissionRecord = {
      id: `client-payment-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      memberId: ctx.realMember.id,
      memberName: ctx.realMember.fullName,
      amountMga: Math.round(amount),
      paymentMethod,
      paymentReference: reference.slice(0, 80),
      status: 'pending',
      note: String(note || '').trim().slice(0, 500) || undefined,
      createdAt: madagascarNowStamp(),
    };
    submissions.unshift(submission);
    const recipientRoleIds = org.roles
      .filter((role) => role.permissions.ventes_factures.approve)
      .map((role) => role.id);
    appendNotification(org, {
      title: 'Paiement déclaré par un client',
      body: `${ctx.realMember.fullName} a déclaré un paiement pour ${invoice.invoiceNumber}.`,
      category: 'client',
      recipientRoleIds,
      actionTarget: 'rentals',
      resourceRef: submission.id,
    });
  });
  res.status(201).json(serializeStateForContext(ctx, nextOrg));
});

apiGatewayRouter.post('/sales/invoices', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'create', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    clientName,
    clientMemberId,
    clientNif,
    subtotalHtMga,
    discountPercent,
    paymentMethod,
    items,
    projectName,
    notes,
    sendToDocuments,
  } = req.body ?? {};
  if (!clientName) {
    return res.status(400).json({ error: 'Nom du client requis.' });
  }
  if (clientMemberId !== undefined && typeof clientMemberId !== 'string') {
    return res.status(400).json({ error: 'Compte client invalide.' });
  }
  const linkedClient = clientMemberId
    ? ctx.org.members.find(
        (member) =>
          member.id === clientMemberId &&
          member.roleId === 'role-client' &&
          member.status === 'active'
      )
    : undefined;
  if (clientMemberId && !linkedClient) {
    return res.status(404).json({ error: 'Compte client actif introuvable dans cet espace.' });
  }

  const rawItems = Array.isArray(items) ? items : [];
  const hasStockItems = rawItems.length > 0;
  const discount = Math.max(0, Math.min(90, Number(discountPercent || 0)));

  if (!hasStockItems) {
    const manualHt = Number(subtotalHtMga || 0);
    if (!Number.isFinite(manualHt) || manualHt <= 0) {
      return res.status(400).json({ error: 'Client et montant HT (ou articles du stock) requis.' });
    }
  }

  let validationError: string | null = null;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const seq = nextSequenceFromRefs(org.invoices.map((i) => i.invoiceNumber));
    const invoiceNumber = `FAC-2026-${String(seq).padStart(4, '0')}`;
    const issuedAt = madagascarTodayISO();
    const dueDate = new Date(Date.now() + 15 * 86400_000).toISOString().slice(0, 10);

    let resolvedItems: InvoiceLineItem[] | undefined;
    let grossHt = Math.round(Number(subtotalHtMga || 0));

    if (hasStockItems) {
      const stockResult = resolveStockLines(org, rawItems, true, invoiceNumber, access.actorName);
      if (stockResult.error) {
        validationError = stockResult.error;
        return;
      }
      resolvedItems = stockResult.items;
      grossHt = (resolvedItems || []).reduce((acc, l) => acc + l.lineTotalMga, 0);
    }

    const netHt = discount > 0 ? Math.round(grossHt * (1 - discount / 100)) : grossHt;
    const tva = Math.round(netHt * 0.2);
    const ttc = netHt + tva;

    const cleanProject = projectName ? String(projectName).trim() : '';
    const newInvoice: InvoiceRecord = {
      id: `inv-${Date.now()}`,
      invoiceNumber,
      clientName: linkedClient?.fullName || String(clientName).trim(),
      clientMemberId: linkedClient?.id,
      clientNif: String(clientNif || '3000000000').trim(),
      discountPercent: discount > 0 ? discount : undefined,
      subtotalHtMga: netHt,
      tvaMga: tva,
      totalTtcMga: ttc,
      amountPaidMga: 0,
      paymentMethod: paymentMethod || 'MVola',
      paymentReference: 'EN ATTENTE',
      status: 'pending',
      issuedAt,
      dueAt: dueDate,
      items: resolvedItems,
      stockDeducted: Boolean(resolvedItems && resolvedItems.length > 0),
      projectName: cleanProject || undefined,
      notes: notes ? String(notes).trim() : undefined,
    };

    if (sendToDocuments) {
      const linked = linkSalesDocToDocuments(
        org,
        'Facture',
        invoiceNumber,
        newInvoice.clientName,
        newInvoice.clientNif,
        ttc,
        resolvedItems
      );
      newInvoice.linkedDocumentId = linked.docId;
      newInvoice.linkedDocumentRef = linked.docRef;
    }

    org.invoices.unshift(newInvoice);

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'sales-crm-service',
      action: resolvedItems ? 'Facture Ariary émise (Stock déduit)' : 'Facture Ariary émise',
      resourceRef: resolvedItems
        ? `${invoiceNumber} · ${clientName} · ${resolvedItems.length} réf. stock`
        : `${invoiceNumber} · ${clientName}`,
    });
  });

  if (validationError) {
    return res.status(400).json({ error: validationError });
  }
  res.status(201).json(serializeOrgState(nextOrg));
});

// 11. Sales Service — Record Payment, Cancel Invoice (with Stock Return), Send to Documents
apiGatewayRouter.patch('/sales/invoices/:id/pay', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'approve', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { paymentMethod, paymentReference, projectName } = req.body ?? {};
  let found = false;
  let errorMsg: string | null = null;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const inv = org.invoices.find((i) => i.id === id);
    if (!inv) return;
    found = true;
    if (inv.status === 'cancelled') {
      errorMsg = 'Impossible d’encaisser une facture annulée.';
      return;
    }
    const method = paymentMethod || inv.paymentMethod;
    const prefix =
      method === 'MVola'
        ? 'MV'
        : method === 'Orange Money'
          ? 'OM'
          : method === 'Airtel Money'
            ? 'AM'
            : method === 'Espèces'
              ? 'ESP'
              : 'VIR';
    const customRef = typeof paymentReference === 'string' ? paymentReference.trim().slice(0, 64) : '';
    inv.paymentMethod = method;
    inv.status = 'paid';
    inv.amountPaidMga = inv.totalTtcMga;
    if (projectName !== undefined) {
      inv.projectName = String(projectName).trim() || undefined;
    }
    inv.paymentReference =
      customRef || `${prefix}-${Math.floor(1000000 + Math.random() * 8999999)}`;
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'sales-crm-service',
      action: `Paiement ${method} encaissé`,
      resourceRef: `${inv.invoiceNumber} · ${inv.paymentReference}`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Facture introuvable.' });
  if (errorMsg) return res.status(400).json({ error: errorMsg });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/sales/invoices/:id/client', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'update', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  const { clientMemberId } = req.body ?? {};
  if (typeof clientMemberId !== 'string' || !clientMemberId) {
    return res.status(400).json({ error: 'Compte client requis.' });
  }
  const invoice = ctx.org.invoices.find((item) => item.id === id);
  if (!invoice) return res.status(404).json({ error: 'Facture introuvable.' });
  const client = ctx.org.members.find(
    (member) =>
      member.id === clientMemberId &&
      member.roleId === 'role-client' &&
      member.status === 'active'
  );
  if (!client) return res.status(404).json({ error: 'Compte client actif introuvable.' });
  if (normalizeName(client.fullName) !== normalizeName(invoice.clientName)) {
    return res.status(400).json({
      error: 'Le nom du compte client ne correspond pas au nom porté sur la facture.',
    });
  }
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const target = org.invoices.find((item) => item.id === id);
    if (!target) return;
    target.clientMemberId = client.id;
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'sales-crm-service',
      action: 'Facture liée à un compte client mobile',
      resourceRef: `${target.invoiceNumber} · ${client.fullName}`,
    });
  });
  res.json(serializeStateForContext(ctx, nextOrg));
});

apiGatewayRouter.patch('/sales/invoices/:id/cancel', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'update', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  let found = false;
  let errorMsg: string | null = null;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const inv = org.invoices.find((i) => i.id === id);
    if (!inv) return;
    found = true;
    if (inv.status === 'cancelled') {
      errorMsg = 'Cette facture est déjà annulée.';
      return;
    }

    if (inv.stockDeducted && inv.items && inv.items.length > 0) {
      for (const line of inv.items) {
        const invItem = org.inventory.find((item) => item.id === line.inventoryItemId);
        if (invItem) {
          invItem.quantityOnHand += line.quantity;
          appendStockMovement(org, {
            inventoryItemId: invItem.id,
            sku: invItem.sku,
            itemName: invItem.name,
            type: 'Retour Vente',
            quantityDelta: line.quantity,
            balanceAfter: invItem.quantityOnHand,
            reference: `Annul. ${inv.invoiceNumber}`,
            actorName: access.actorName,
          });
        }
      }
    }

    inv.status = 'cancelled';
    inv.paymentReference = 'ANNULÉE';
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'sales-crm-service',
      action: inv.stockDeducted ? 'Facture annulée (Stock réintégré)' : 'Facture annulée',
      resourceRef: `${inv.invoiceNumber} · ${inv.clientName}`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Facture introuvable.' });
  if (errorMsg) return res.status(400).json({ error: errorMsg });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/sales/invoices/:id/send-document', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'update', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const inv = org.invoices.find((i) => i.id === id);
    if (!inv) return;
    found = true;
    if (!inv.linkedDocumentId) {
      const linked = linkSalesDocToDocuments(
        org,
        'Facture',
        inv.invoiceNumber,
        inv.clientName,
        inv.clientNif,
        inv.totalTtcMga,
        inv.items
      );
      inv.linkedDocumentId = linked.docId;
      inv.linkedDocumentRef = linked.docRef;
      if (linked.docRef) {
        appendAuditLog(org, {
          actorName: access.actorName,
          actorRole: access.actorRole,
          serviceName: 'sales-crm-service',
          action: 'Facture envoyée pour signature/tampon',
          resourceRef: `${inv.invoiceNumber} -> ${linked.docRef}`,
        });
      }
    }
  });

  if (!found) return res.status(404).json({ error: 'Facture introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

// 11b. Sales Quotes (Devis & Proforma) & Conversion to Invoice
apiGatewayRouter.post('/sales/quotes', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'create', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    clientName,
    clientNif,
    subtotalHtMga,
    discountPercent,
    validUntil,
    items,
    linkedLeadId,
    projectName,
    notes,
    sendToDocuments,
  } = req.body ?? {};
  if (!clientName) {
    return res.status(400).json({ error: 'Nom du client / prospect requis pour le devis.' });
  }

  const rawItems = Array.isArray(items) ? items : [];
  const hasStockItems = rawItems.length > 0;
  const discount = Math.max(0, Math.min(90, Number(discountPercent || 0)));

  if (!hasStockItems) {
    const manualHt = Number(subtotalHtMga || 0);
    if (!Number.isFinite(manualHt) || manualHt <= 0) {
      return res.status(400).json({ error: 'Montant HT ou articles requis pour le devis.' });
    }
  }

  let validationError: string | null = null;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const seq = nextSequenceFromRefs((org.quotes || []).map((q) => q.quoteNumber));
    const quoteNumber = `DEV-2026-${String(seq).padStart(4, '0')}`;
    const today = madagascarTodayISO();
    const defaultValid = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);

    let resolvedItems: InvoiceLineItem[] | undefined;
    let grossHt = Math.round(Number(subtotalHtMga || 0));

    if (hasStockItems) {
      const stockResult = resolveStockLines(org, rawItems, false, quoteNumber, access.actorName);
      if (stockResult.error) {
        validationError = stockResult.error;
        return;
      }
      resolvedItems = stockResult.items;
      grossHt = (resolvedItems || []).reduce((acc, l) => acc + l.lineTotalMga, 0);
    }

    const netHt = discount > 0 ? Math.round(grossHt * (1 - discount / 100)) : grossHt;
    const tva = Math.round(netHt * 0.2);
    const ttc = netHt + tva;

    const cleanQuoteProject = projectName ? String(projectName).trim() : '';
    const quote: SalesQuoteRecord = {
      id: `quo-${Date.now()}`,
      quoteNumber,
      clientName: String(clientName).trim(),
      clientNif: String(clientNif || '3000000000').trim(),
      discountPercent: discount > 0 ? discount : undefined,
      subtotalHtMga: netHt,
      tvaMga: tva,
      totalTtcMga: ttc,
      validUntil: validUntil ? String(validUntil) : defaultValid,
      status: 'Envoyé',
      items: resolvedItems,
      linkedLeadId: linkedLeadId ? String(linkedLeadId) : undefined,
      projectName: cleanQuoteProject || undefined,
      notes: notes ? String(notes).trim() : undefined,
      createdAt: today,
    };

    if (linkedLeadId) {
      const lead = org.leads.find((l) => l.id === linkedLeadId);
      if (lead && (lead.stage === 'Prospection' || lead.stage === 'Qualification')) {
        lead.stage = 'Devis envoyé';
      }
    }

    if (sendToDocuments) {
      const linked = linkSalesDocToDocuments(
        org,
        'Devis / Proforma',
        quoteNumber,
        quote.clientName,
        quote.clientNif,
        ttc,
        resolvedItems
      );
      quote.linkedDocumentId = linked.docId;
      quote.linkedDocumentRef = linked.docRef;
    }

    org.quotes!.unshift(quote);

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'sales-crm-service',
      action: 'Devis Proforma Ariary créé',
      resourceRef: `${quoteNumber} · ${quote.clientName} · ${ttc.toLocaleString('fr-FR')} Ar`,
    });
  });

  if (validationError) {
    return res.status(400).json({ error: validationError });
  }
  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/sales/quotes/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'update', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { status, sendToDocuments } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const quote = org.quotes!.find((q) => q.id === id);
    if (!quote) return;
    found = true;

    if (
      status === 'Brouillon' ||
      status === 'Envoyé' ||
      status === 'Accepté' ||
      status === 'Refusé'
    ) {
      quote.status = status;
    }
    if (sendToDocuments && !quote.linkedDocumentId) {
      const linked = linkSalesDocToDocuments(
        org,
        'Devis / Proforma',
        quote.quoteNumber,
        quote.clientName,
        quote.clientNif,
        quote.totalTtcMga,
        quote.items
      );
      quote.linkedDocumentId = linked.docId;
      quote.linkedDocumentRef = linked.docRef;
    }

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'sales-crm-service',
      action: `Devis mis à jour (${quote.status})`,
      resourceRef: `${quote.quoteNumber} · ${quote.clientName}`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Devis introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/sales/quotes/:id/convert', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'create', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { paymentMethod } = req.body ?? {};
  let found = false;
  let conversionError: string | null = null;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const quote = org.quotes!.find((q) => q.id === id);
    if (!quote) return;
    found = true;
    if (quote.status === 'Converti en facture') {
      conversionError = 'Ce devis a déjà été converti en facture.';
      return;
    }
    if (quote.status === 'Refusé') {
      conversionError = 'Un devis refusé ne peut pas être converti en facture.';
      return;
    }
    if (quote.validUntil && quote.validUntil < madagascarTodayISO()) {
      conversionError = 'Ce devis est expiré et ne peut plus être converti en facture.';
      return;
    }

    const seq = nextSequenceFromRefs(org.invoices.map((i) => i.invoiceNumber));
    const invoiceNumber = `FAC-2026-${String(seq).padStart(4, '0')}`;
    const issuedAt = madagascarTodayISO();
    const dueDate = new Date(Date.now() + 15 * 86400_000).toISOString().slice(0, 10);

    let resolvedItems: InvoiceLineItem[] | undefined;
    if (quote.items && quote.items.length > 0) {
      const stockResult = resolveStockLines(
        org,
        quote.items.map((l) => ({ inventoryItemId: l.inventoryItemId, quantity: l.quantity })),
        true,
        invoiceNumber,
        access.actorName
      );
      if (stockResult.error) {
        conversionError = stockResult.error;
        return;
      }
      resolvedItems = stockResult.items;
    }

    org.invoices.unshift({
      id: `inv-${Date.now()}`,
      invoiceNumber,
      clientName: quote.clientName,
      clientNif: quote.clientNif,
      discountPercent: quote.discountPercent,
      subtotalHtMga: quote.subtotalHtMga,
      tvaMga: quote.tvaMga,
      totalTtcMga: quote.totalTtcMga,
      paymentMethod: paymentMethod || 'MVola',
      paymentReference: 'EN ATTENTE',
      status: 'pending',
      issuedAt,
      dueAt: dueDate,
      items: resolvedItems,
      stockDeducted: Boolean(resolvedItems && resolvedItems.length > 0),
      linkedQuoteNumber: quote.quoteNumber,
      projectName: quote.projectName,
      notes: quote.notes,
    });

    quote.status = 'Converti en facture';
    quote.convertedInvoiceNumber = invoiceNumber;

    if (quote.linkedLeadId) {
      const lead = org.leads.find((l) => l.id === quote.linkedLeadId);
      if (lead) lead.stage = 'Gagné';
    }

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'sales-crm-service',
      action: 'Devis converti en Facture Ariary',
      resourceRef: `${quote.quoteNumber} -> ${invoiceNumber} (${quote.clientName})`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Devis introuvable.' });
  if (conversionError) return res.status(400).json({ error: conversionError });
  res.status(201).json(serializeOrgState(nextOrg));
});

// 12. CRM Service — Create Lead & Advance Lead Stage
apiGatewayRouter.post('/sales/leads', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'crm', 'create', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { companyName, contactName, phone, city, estimatedValueMga, stage, notes } = req.body ?? {};
  if (!companyName || !contactName) {
    return res.status(400).json({ error: 'Nom de l’entreprise/client et contact requis.' });
  }

  const validStages = ['Prospection', 'Qualification', 'Devis envoyé', 'Négociation', 'Gagné'] as const;
  const resolvedStage = validStages.includes(stage) ? stage : 'Prospection';
  const estValue = Math.max(0, Math.round(Number(estimatedValueMga || 0)));

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    org.leads.unshift({
      id: `lead-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      companyName: String(companyName).trim(),
      contactName: String(contactName).trim(),
      phone: String(phone || '').trim() || '+261 34 00 000 00',
      city: String(city || 'Antananarivo').trim(),
      stage: resolvedStage,
      estimatedValueMga: estValue,
      notes: notes ? String(notes).trim() : undefined,
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'sales-crm-service',
      action: 'Nouveau prospect CRM ajouté',
      resourceRef: `${String(companyName).trim()} · ${estValue.toLocaleString('fr-FR')} Ar`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/sales/leads/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'crm', 'update', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { stage } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const lead = org.leads.find((l) => l.id === id);
    if (lead && stage) {
      found = true;
      lead.stage = stage;
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'sales-crm-service',
        action: 'Pipeline CRM mis à jour',
        resourceRef: `${lead.companyName} -> ${stage}`,
      });
    }
  });

  if (!found) return res.status(404).json({ error: 'Prospect introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

// 13. Inventory Service — Add Item & Restock
apiGatewayRouter.post('/inventory/items', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'achats_stocks', 'create', 'inventory');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { sku, name, category, warehouse, quantityOnHand, reorderThreshold, unitPriceMga, supplierName } =
    req.body ?? {};
  if (!sku || !name) {
    return res.status(400).json({ error: 'SKU et désignation requis.' });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const itemId = `inv-item-${Date.now()}`;
    const cleanSku = String(sku).toUpperCase().trim();
    const cleanName = String(name).trim();
    const initialQty = Math.max(0, Number(quantityOnHand || 0));
    org.inventory.unshift({
      id: itemId,
      sku: cleanSku,
      name: cleanName,
      category: category || 'Matériel',
      warehouse: warehouse || 'Antananarivo - Analakely',
      quantityOnHand: initialQty,
      reorderThreshold: Math.max(1, Number(reorderThreshold || 5)),
      unitPriceMga: Math.max(0, Number(unitPriceMga || 100_000)),
      supplierName: supplierName || 'Fournisseur Local',
    });
    if (initialQty > 0) {
      appendStockMovement(org, {
        inventoryItemId: itemId,
        sku: cleanSku,
        itemName: cleanName,
        type: 'Entrée / Réappro',
        quantityDelta: initialQty,
        balanceAfter: initialQty,
        reference: 'Stock initial',
        actorName: access.actorName,
      });
    }
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'inventory-service',
      action: 'Article ajouté au catalogue',
      resourceRef: `${cleanSku} · ${cleanName}`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/inventory/items/:id/restock', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'achats_stocks', 'update', 'inventory');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const delta = Number(req.body?.quantity ?? 10);
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const item = org.inventory.find((i) => i.id === id);
    if (item) {
      found = true;
      item.quantityOnHand = Math.max(0, item.quantityOnHand + delta);
      appendStockMovement(org, {
        inventoryItemId: item.id,
        sku: item.sku,
        itemName: item.name,
        type: 'Entrée / Réappro',
        quantityDelta: delta,
        balanceAfter: item.quantityOnHand,
        reference: 'Réapprovisionnement',
        actorName: access.actorName,
      });
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'inventory-service',
        action: `Réapprovisionnement (+${delta})`,
        resourceRef: `${item.sku} · Stock: ${item.quantityOnHand}`,
      });
    }
  });

  if (!found) return res.status(404).json({ error: 'Article introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/inventory/items/:id/receipts', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'achats_stocks', 'update', 'inventory');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const quantity = Number(req.body?.quantity);
  const unitCostMga = Number(req.body?.unitCostMga);
  const supplierName =
    typeof req.body?.supplierName === 'string' ? req.body.supplierName.trim() : '';
  const reference =
    typeof req.body?.reference === 'string' ? req.body.reference.trim() : '';
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    return res.status(400).json({ error: 'La quantité réceptionnée doit être un entier positif.' });
  }
  if (!Number.isSafeInteger(unitCostMga) || unitCostMga <= 0) {
    return res.status(400).json({ error: 'Le coût unitaire MGA doit être un entier positif.' });
  }
  const totalCostMga = quantity * unitCostMga;
  if (!Number.isSafeInteger(totalCostMga)) {
    return res.status(400).json({ error: 'Le montant total de la réception dépasse la capacité autorisée.' });
  }
  if (!supplierName || supplierName.length > 120) {
    return res.status(400).json({ error: 'Le fournisseur est requis (120 caractères maximum).' });
  }
  if (!reference || reference.length > 80) {
    return res.status(400).json({ error: 'La référence du bon de réception est requise (80 caractères maximum).' });
  }

  const item = ctx.org.inventory.find((candidate) => candidate.id === id);
  if (!item) return res.status(404).json({ error: 'Article introuvable.' });
  let validationError: string | null = null;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const currentItem = org.inventory.find((candidate) => candidate.id === id);
    if (!currentItem) {
      validationError = 'Article introuvable.';
      return;
    }
    const nextQuantity = currentItem.quantityOnHand + quantity;
    if (!Number.isSafeInteger(nextQuantity)) {
      validationError = 'La quantité reçue dépasse la capacité de stock autorisée.';
      return;
    }
    currentItem.quantityOnHand = nextQuantity;
    currentItem.supplierName = supplierName;
    appendStockMovement(org, {
      inventoryItemId: currentItem.id,
      sku: currentItem.sku,
      itemName: currentItem.name,
      type: 'Entrée / Réappro',
      quantityDelta: quantity,
      balanceAfter: currentItem.quantityOnHand,
      reference: reference.slice(0, 80),
      actorName: access.actorName,
      supplierName,
      unitCostMga,
      totalCostMga,
    });
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'inventory-service',
      action: 'Bon de réception enregistré',
      resourceRef: `${currentItem.sku} · ${quantity} unité(s) · ${reference}`,
    });
  });

  if (validationError) return res.status(400).json({ error: validationError });
  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/inventory/purchase-orders', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'achats_stocks', 'create', 'inventory');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const supplierName =
    typeof req.body?.supplierName === 'string' ? req.body.supplierName.trim() : '';
  const rawLines: unknown = req.body?.lines;
  if (!supplierName || supplierName.length > 120) {
    return res.status(400).json({ error: 'Le fournisseur est requis (120 caractères maximum).' });
  }
  if (!Array.isArray(rawLines) || rawLines.length === 0 || rawLines.length > 50) {
    return res.status(400).json({ error: 'La commande doit contenir de 1 à 50 lignes.' });
  }

  const lines: PurchaseOrderRecord['lines'] = [];
  const seenItemIds = new Set<string>();
  let orderTotalMga = 0;
  for (const rawLine of rawLines) {
    if (typeof rawLine !== 'object' || rawLine === null) {
      return res.status(400).json({ error: 'Une ligne de commande est invalide.' });
    }
    const line = rawLine as Record<string, unknown>;
    const inventoryItemId =
      typeof line.inventoryItemId === 'string' ? line.inventoryItemId.trim() : '';
    const quantityOrdered = Number(line.quantityOrdered);
    const unitCostMga = Number(line.unitCostMga);
    const item = ctx.org.inventory.find((candidate) => candidate.id === inventoryItemId);
    if (!item || seenItemIds.has(inventoryItemId)) {
      return res.status(400).json({ error: 'Chaque article doit exister et apparaître une seule fois.' });
    }
    if (!Number.isSafeInteger(quantityOrdered) || quantityOrdered <= 0 ||
        !Number.isSafeInteger(unitCostMga) || unitCostMga <= 0) {
      return res.status(400).json({ error: 'Quantités et coûts unitaires doivent être des entiers MGA positifs.' });
    }
    const lineTotalMga = quantityOrdered * unitCostMga;
    if (!Number.isSafeInteger(lineTotalMga) || !Number.isSafeInteger(orderTotalMga + lineTotalMga)) {
      return res.status(400).json({ error: 'Le total de la commande dépasse la capacité autorisée.' });
    }
    seenItemIds.add(inventoryItemId);
    orderTotalMga += lineTotalMga;
    lines.push({
      inventoryItemId,
      sku: item.sku,
      itemName: item.name,
      quantityOrdered,
      quantityReceived: 0,
      unitCostMga,
    });
  }

  let createdOrderId = '';
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const sequence = String(
      nextSequenceFromRefs((org.purchaseOrders || []).map((order) => order.reference))
    ).padStart(3, '0');
    const year = madagascarTodayISO().slice(0, 4);
    const order: PurchaseOrderRecord = {
      id: `po-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      reference: `BC-${year}-${sequence}`,
      supplierName,
      status: 'Commandée',
      lines,
      createdBy: access.actorName,
      createdAt: madagascarNowStamp(),
    };
    org.purchaseOrders!.unshift(order);
    createdOrderId = order.id;
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'inventory-service',
      action: 'Bon de commande fournisseur créé',
      resourceRef: `${order.reference} · ${supplierName} · ${orderTotalMga.toLocaleString('fr-FR')} Ar`,
    });
  });

  res.status(201).json({
    purchaseOrderId: createdOrderId,
    state: serializeOrgState(nextOrg),
  });
});

apiGatewayRouter.post('/inventory/purchase-orders/:id/receipts', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'achats_stocks', 'update', 'inventory');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const orderId = req.params.id;
  const inventoryItemId =
    typeof req.body?.inventoryItemId === 'string' ? req.body.inventoryItemId : '';
  const quantity = Number(req.body?.quantity);
  const reference = typeof req.body?.reference === 'string' ? req.body.reference.trim() : '';
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    return res.status(400).json({ error: 'La quantité réceptionnée doit être un entier positif.' });
  }
  if (!reference || reference.length > 80) {
    return res.status(400).json({ error: 'La référence du bon de réception est requise (80 caractères maximum).' });
  }

  const errors: Array<{ status: number; message: string }> = [];
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const order = org.purchaseOrders!.find((candidate) => candidate.id === orderId);
    if (!order) {
      errors.push({ status: 404, message: 'Bon de commande introuvable.' });
      return;
    }
    if (order.status === 'Annulée' || order.supplierInvoiceReference) {
      errors.push({ status: 409, message: 'Cette commande ne peut plus recevoir de marchandise.' });
      return;
    }
    const line = order.lines.find((candidate) => candidate.inventoryItemId === inventoryItemId);
    const item = org.inventory.find((candidate) => candidate.id === inventoryItemId);
    if (!line || !item) {
      errors.push({ status: 404, message: 'Ligne de commande ou article introuvable.' });
      return;
    }
    const remaining = line.quantityOrdered - line.quantityReceived;
    if (quantity > remaining) {
      errors.push({ status: 400, message: `La quantité reçue dépasse le reliquat de ${remaining}.` });
      return;
    }
    const nextQuantity = item.quantityOnHand + quantity;
    if (!Number.isSafeInteger(nextQuantity)) {
      errors.push({ status: 400, message: 'La quantité reçue dépasse la capacité de stock autorisée.' });
      return;
    }
    item.quantityOnHand = nextQuantity;
    item.supplierName = order.supplierName;
    line.quantityReceived += quantity;
    appendStockMovement(org, {
      inventoryItemId: item.id,
      sku: item.sku,
      itemName: item.name,
      type: 'Entrée / Réappro',
      quantityDelta: quantity,
      balanceAfter: item.quantityOnHand,
      reference: reference.slice(0, 80),
      actorName: access.actorName,
      supplierName: order.supplierName,
      unitCostMga: line.unitCostMga,
      totalCostMga: quantity * line.unitCostMga,
    });
    order.status = order.lines.every((candidate) =>
      candidate.quantityReceived === candidate.quantityOrdered
    ) ? 'Reçue' : 'Partiellement reçue';
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'inventory-service',
      action: 'Réception liée à un bon de commande',
      resourceRef: `${order.reference} · ${item.sku} · ${quantity} unité(s) · ${reference}`,
    });
  });

  if (errors.length > 0) {
    return res.status(errors[0].status).json({ error: errors[0].message });
  }
  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/inventory/purchase-orders/:id/cancel', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'achats_stocks', 'update', 'inventory');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const errors: Array<{ status: number; message: string }> = [];
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const order = org.purchaseOrders!.find((candidate) => candidate.id === req.params.id);
    if (!order) {
      errors.push({ status: 404, message: 'Bon de commande introuvable.' });
      return;
    }
    if (order.status !== 'Commandée' || order.lines.some((line) => line.quantityReceived > 0)) {
      errors.push({ status: 409, message: 'Seule une commande sans réception peut être annulée.' });
      return;
    }
    order.status = 'Annulée';
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'inventory-service',
      action: 'Bon de commande annulé',
      resourceRef: order.reference,
    });
  });

  if (errors.length > 0) {
    return res.status(errors[0].status).json({ error: errors[0].message });
  }
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/inventory/purchase-orders/:id/invoice-match', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const inventoryAccess = checkAccess(ctx, 'achats_stocks', 'update', 'inventory');
  if (!inventoryAccess.allowed) {
    return res.status(inventoryAccess.statusCode).json({ error: inventoryAccess.error });
  }
  const financeAccess = checkAccess(ctx, 'finance_juridique', 'create', 'finance');
  if (!financeAccess.allowed) {
    return res.status(financeAccess.statusCode).json({ error: financeAccess.error });
  }

  const supplierInvoiceReference =
    typeof req.body?.supplierInvoiceReference === 'string'
      ? req.body.supplierInvoiceReference.trim()
      : '';
  const invoiceAmountMga = Number(req.body?.invoiceAmountMga);
  if (!supplierInvoiceReference || supplierInvoiceReference.length > 80) {
    return res.status(400).json({ error: 'La référence de facture fournisseur est requise (80 caractères maximum).' });
  }
  if (!Number.isSafeInteger(invoiceAmountMga) || invoiceAmountMga <= 0) {
    return res.status(400).json({ error: 'Le total TTC de la facture doit être un entier MGA positif.' });
  }

  const errors: Array<{ status: number; message: string }> = [];
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const order = org.purchaseOrders!.find((candidate) => candidate.id === req.params.id);
    if (!order) {
      errors.push({ status: 404, message: 'Bon de commande introuvable.' });
      return;
    }
    const matchError = getSupplierInvoiceMatchError(order, invoiceAmountMga);
    if (matchError) {
      errors.push({ status: 409, message: matchError });
      return;
    }
    const duplicateInvoice = org.purchaseOrders!.some(
      (candidate) =>
        candidate.id !== order.id &&
        candidate.supplierName.toLowerCase() === order.supplierName.toLowerCase() &&
        candidate.supplierInvoiceReference?.toLowerCase() ===
          supplierInvoiceReference.toLowerCase()
    );
    if (duplicateInvoice) {
      errors.push({
        status: 409,
        message: 'Cette référence de facture est déjà rapprochée pour ce fournisseur.',
      });
      return;
    }
    const expenseSequence = String(
      nextSequenceFromRefs((org.financeExpenses || []).map((expense) => expense.reference))
    ).padStart(3, '0');
    const today = madagascarTodayISO();
    const expenseReference = `DEP-${today.slice(0, 4)}-${expenseSequence}`;
    const expenseId = `exp-po-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    org.financeExpenses!.unshift({
      id: expenseId,
      reference: expenseReference,
      label: `Facture fournisseur ${supplierInvoiceReference} · ${order.reference}`,
      category: 'Achat / Logistique',
      pcgAccount: EXPENSE_PCG_MAP['Achat / Logistique'],
      amountMga: invoiceAmountMga,
      beneficiary: order.supplierName,
      paymentMethod: 'Virement',
      expenseDate: today,
      status: 'Engagée',
      purchaseOrderId: order.id,
      createdAt: today,
    });
    order.supplierInvoiceReference = supplierInvoiceReference;
    order.supplierInvoiceAmountMga = invoiceAmountMga;
    order.financeExpenseId = expenseId;
    appendAuditLog(org, {
      actorName: financeAccess.actorName,
      actorRole: financeAccess.actorRole,
      serviceName: 'finance-projects-service',
      action: 'Facture fournisseur rapprochée à réception complète',
      resourceRef: `${order.reference} · ${supplierInvoiceReference} · ${invoiceAmountMga.toLocaleString('fr-FR')} Ar`,
    });
  });

  if (errors.length > 0) {
    return res.status(errors[0].status).json({ error: errors[0].message });
  }
  res.status(201).json(serializeOrgState(nextOrg));
});

// 14. Projects, MEAL (Monitoring, Evaluation, Accountability & Learning) & Kanban Service
apiGatewayRouter.post('/projects/meal/projects', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'create', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    code,
    title,
    donorOrPartner,
    zone,
    managerName,
    managerEmployeeId,
    startDate,
    endDate,
    budgetMga,
    status,
    objective,
  } = req.body ?? {};

  if (!title) {
    return res.status(400).json({ error: 'Intitulé du projet requis.' });
  }

  const today = madagascarTodayISO();
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const seq = String(nextSequenceFromRefs((org.mealProjects || []).map((p) => p.code))).padStart(2, '0');
    const cleanCode = String(code || `PRJ-2026-${seq}`).trim().toUpperCase();
    const mgrEmp = managerEmployeeId
      ? org.employees.find((e) => e.id === managerEmployeeId)
      : undefined;
    const validStatus =
      status === 'Planifié' || status === 'Clôturé' ? status : 'En cours';

    org.mealProjects!.unshift({
      id: `prj-${Date.now()}`,
      code: cleanCode,
      title: String(title).trim(),
      donorOrPartner: String(donorOrPartner || 'Fonds propres / Partenaire').trim(),
      zone: String(zone || org.city).trim(),
      managerName: String(managerName || mgrEmp?.fullName || access.actorName).trim(),
      managerEmployeeId: mgrEmp?.id,
      startDate: String(startDate || today).slice(0, 10),
      endDate: String(endDate || new Date(Date.now() + 180 * 86400_000).toISOString().slice(0, 10)).slice(0, 10),
      budgetMga: Math.max(0, Math.round(Number(budgetMga || 0))),
      status: validStatus,
      objective: String(objective || '').trim() || `Objectif opérationnel du projet ${String(title).trim()}.`,
      createdAt: today,
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: 'Projet MEAL créé',
      resourceRef: `${cleanCode} · ${String(title).trim()}`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/projects/meal/projects/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'update', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { status, budgetMga, objective, endDate } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const prj = org.mealProjects!.find((p) => p.id === id);
    if (!prj) return;
    found = true;

    if (status === 'Planifié' || status === 'En cours' || status === 'Clôturé') {
      prj.status = status;
    }
    if (budgetMga !== undefined && Number.isFinite(Number(budgetMga))) {
      prj.budgetMga = Math.max(0, Math.round(Number(budgetMga)));
    }
    if (objective !== undefined && String(objective).trim()) {
      prj.objective = String(objective).trim();
    }
    if (endDate) {
      prj.endDate = String(endDate).slice(0, 10);
    }

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: `Statut projet MEAL mis à jour (${prj.status})`,
      resourceRef: `${prj.code} · ${prj.title}`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Projet MEAL introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/projects/meal/activities', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'create', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    projectId,
    code,
    title,
    description,
    logicalLevel,
    indicatorId,
    targetValue,
    unitLabel,
    responsible,
    startDate,
    dueDate,
  } = req.body ?? {};

  if (!projectId || !title) {
    return res.status(400).json({ error: 'Projet parent et intitulé de l’activité requis.' });
  }

  let missingProject = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const prj = org.mealProjects!.find((p) => p.id === projectId);
    if (!prj) {
      missingProject = true;
      return;
    }

    const existingForPrj = org.mealActivities!.filter((a) => a.projectId === prj.id);
    const seq = String(nextSequenceFromRefs(org.mealActivities!.filter((a) => a.projectId === prj.id).map((a) => a.code))).padStart(2, '0');
    const cleanCode = String(code || `ACT-${seq}`).trim().toUpperCase();
    const linkedInd = indicatorId
      ? org.mealIndicators.find((i) => i.id === indicatorId)
      : undefined;
    const resolvedLevel =
      logicalLevel === 'Produit (Output)' || logicalLevel === 'Effet (Outcome)'
        ? logicalLevel
        : 'Activité';

    org.mealActivities!.unshift({
      id: `act-${Date.now()}`,
      code: cleanCode,
      projectId: prj.id,
      projectName: prj.title,
      title: String(title).trim(),
      description: description ? String(description).trim() : undefined,
      logicalLevel: resolvedLevel,
      indicatorId: linkedInd?.id,
      indicatorCode: linkedInd?.code,
      targetValue: Math.max(0, Number(targetValue || 1)),
      unitLabel: String(unitLabel || linkedInd?.unit || 'sessions / livrables').trim(),
      responsible: String(responsible || prj.managerName || access.actorName).trim(),
      startDate: startDate ? String(startDate).slice(0, 10) : prj.startDate,
      dueDate: dueDate ? String(dueDate).slice(0, 10) : prj.endDate,
      status: 'Planifiée',
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: `Activité MEAL créée (${cleanCode})`,
      resourceRef: `${prj.code} · ${cleanCode} · ${String(title).trim()}`,
    });
  });

  if (missingProject) return res.status(404).json({ error: 'Projet MEAL introuvable.' });
  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/projects/meal/activities/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'update', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { status, indicatorId, targetValue } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const act = org.mealActivities!.find((a) => a.id === id);
    if (!act) return;
    found = true;

    if (
      status === 'Planifiée' ||
      status === 'En cours' ||
      status === 'Réalisée' ||
      status === 'En retard'
    ) {
      act.status = status;
    }
    if (indicatorId !== undefined) {
      const ind = org.mealIndicators.find((i) => i.id === indicatorId);
      act.indicatorId = ind?.id;
      act.indicatorCode = ind?.code;
    }
    if (targetValue !== undefined && Number.isFinite(Number(targetValue))) {
      act.targetValue = Math.max(0, Number(targetValue));
    }

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: `Activité MEAL (${act.code}) -> ${act.status}`,
      resourceRef: `${act.projectName} · ${act.title}`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Activité MEAL introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/projects/meal/reports', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'create', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    projectId,
    activityId,
    indicatorId,
    title,
    reportDate,
    periodLabel,
    participantsReached,
    unitsDelivered,
    findingsSummary,
    challenges,
    recommendations,
    autoSyncIndicator,
    sendToDocuments,
  } = req.body ?? {};

  if (!projectId || !title || !findingsSummary) {
    return res.status(400).json({ error: 'Projet, titre du rapport et synthèse terrain requis.' });
  }

  let missingProject = false;
  const today = madagascarTodayISO();

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const prj = org.mealProjects!.find((p) => p.id === projectId);
    if (!prj) {
      missingProject = true;
      return;
    }

    const act = activityId ? org.mealActivities!.find((a) => a.id === activityId) : undefined;
    const resolvedIndId = indicatorId || act?.indicatorId;
    const ind = resolvedIndId ? org.mealIndicators.find((i) => i.id === resolvedIndId) : undefined;

    const seq = String(nextSequenceFromRefs((org.mealActivityReports || []).map((r) => r.reference))).padStart(3, '0');
    const reference = `RAP-2026-${seq}`;
    const reached = Math.max(0, Math.round(Number(participantsReached || 0)));
    const delivered = Math.max(0, Number(unitsDelivered || 0));

    let linkedDocumentId: string | undefined;
    let linkedDocumentRef: string | undefined;

    if (sendToDocuments && org.enabledModules.includes('documents')) {
      const docSeq = nextSequenceFromRefs(org.documents.map((d) => d.reference));
      linkedDocumentRef = `MEAL-RAP-2026-0${docSeq}`;
      linkedDocumentId = `doc-${Date.now()}-${Math.floor(Math.random() * 999)}`;
      org.documents.unshift({
        id: linkedDocumentId,
        reference: linkedDocumentRef,
        title: `Rapport d'Activité MEAL (${reference}) — ${String(title).trim()}`,
        category: 'Rapport d’Activité MEAL',
        targetType: 'Interne',
        counterparty: `${prj.title} (${prj.donorOrPartner})`,
        summaryContent: [
          `Projet : ${prj.code} · ${prj.title}.`,
          act ? `Activité : ${act.code} · ${act.title}.` : null,
          ind ? `Indicateur : ${ind.code} (Baseline ${ind.baselineValue} -> Réalisé ${ind.actualValue} / Cible ${ind.targetValue} ${ind.unit}).` : null,
          `Période : ${String(periodLabel || today).trim()} · Bénéficiaires touchés : ${reached} · Livrables : ${delivered}.`,
          `Synthèse : ${String(findingsSummary).trim()}`,
        ]
          .filter(Boolean)
          .join(' '),
        fileName: `${reference.toLowerCase()}.html`,
        status: 'En attente de visa',
        createdAt: today,
      });
    }

    const report: MealActivityReportRecord = {
      id: `rap-${Date.now()}`,
      reference,
      projectId: prj.id,
      projectName: prj.title,
      activityId: act?.id,
      activityCode: act?.code,
      activityTitle: act?.title,
      indicatorId: ind?.id,
      indicatorCode: ind?.code,
      title: String(title).trim(),
      reportDate: String(reportDate || today).slice(0, 10),
      periodLabel: String(periodLabel || today.slice(0, 7)).trim(),
      participantsReached: reached,
      unitsDelivered: delivered,
      findingsSummary: String(findingsSummary).trim(),
      challenges: challenges ? String(challenges).trim() : undefined,
      recommendations: recommendations ? String(recommendations).trim() : undefined,
      submittedBy: access.actorName,
      status: 'Soumis',
      linkedDocumentId,
      linkedDocumentRef,
    };
    org.mealActivityReports!.unshift(report);

    // A submitted activity report marks the linked activity as completed.
    if (act) {
      act.status = 'Réalisée';
    }

    if (autoSyncIndicator && ind && !report.mealSynced && isCountUnit(ind.unit)) {
      const increment = delivered > 0 ? delivered : reached;
      if (increment > 0) {
        ind.actualValue += increment;
        ind.lastMeasuredAt = today;
        report.mealSynced = true;
      }
    }

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: 'Rapport d’activité MEAL envoyé',
      resourceRef: `${reference} · ${prj.code}${act ? ` (${act.code})` : ''}${ind ? ` · ${ind.code}` : ''}`,
    });
  });

  if (missingProject) return res.status(404).json({ error: 'Projet MEAL introuvable.' });
  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/projects/meal/reports/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'update', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { status, sendToDocuments } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const rap = org.mealActivityReports!.find((r) => r.id === id);
    if (!rap) return;
    found = true;

    if (status === 'Soumis' || status === 'Validé MEAL' || status === 'Visé Direction') {
      rap.status = status;
    }

    if (sendToDocuments && !rap.linkedDocumentId && org.enabledModules.includes('documents')) {
      const docSeq = nextSequenceFromRefs(org.documents.map((d) => d.reference));
      const docRef = `MEAL-RAP-2026-0${docSeq}`;
      const docId = `doc-${Date.now()}-${Math.floor(Math.random() * 999)}`;
      org.documents.unshift({
        id: docId,
        reference: docRef,
        title: `Rapport d'Activité MEAL (${rap.reference}) — ${rap.title}`,
        category: 'Rapport d’Activité MEAL',
        targetType: 'Interne',
        counterparty: rap.projectName,
        summaryContent: `${rap.projectName}${rap.activityCode ? ` · ${rap.activityCode}` : ''} · Période ${rap.periodLabel} · ${rap.participantsReached} participants, ${rap.unitsDelivered} livrables. Synthèse : ${rap.findingsSummary}`,
        fileName: `${rap.reference.toLowerCase()}.html`,
        status: 'En attente de visa',
        createdAt: madagascarTodayISO(),
      });
      rap.linkedDocumentId = docId;
      rap.linkedDocumentRef = docRef;
    }

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: `Rapport MEAL mis à jour (${rap.status})`,
      resourceRef: `${rap.reference} · ${rap.projectName}`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Rapport d’activité introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/projects/operations/time-entries', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'create', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { projectId, workDate, hours, hourlyCostMga, description } = req.body ?? {};
  if (typeof projectId !== 'string' || !projectId.trim()) {
    return res.status(400).json({ error: 'Le projet associé au temps passé est requis.' });
  }
  if (!isValidIsoDate(workDate) || workDate > madagascarTodayISO()) {
    return res.status(400).json({ error: 'La date du temps passé est invalide ou future.' });
  }
  const parsedHours = Number(hours);
  if (!Number.isFinite(parsedHours) || parsedHours <= 0 || parsedHours > 24) {
    return res.status(400).json({ error: 'La durée doit être supérieure à 0 et ne pas dépasser 24 heures.' });
  }
  const parsedRate = Number(hourlyCostMga);
  if (!Number.isSafeInteger(parsedRate) || parsedRate < 0) {
    return res.status(400).json({ error: 'Le coût horaire doit être un montant MGA entier positif ou nul.' });
  }
  if (typeof description !== 'string' || !description.trim() || description.trim().length > 500) {
    return res.status(400).json({ error: 'La description est requise (500 caractères maximum).' });
  }
  const totalCostMga = Math.round(parsedHours * parsedRate);
  if (!Number.isSafeInteger(totalCostMga)) {
    return res.status(400).json({ error: 'Le coût total calculé dépasse la capacité autorisée.' });
  }
  const project = (ctx.org.mealProjects || []).find((item) => item.id === projectId);
  if (!project) return res.status(404).json({ error: 'Projet introuvable.' });

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    org.projectTimeEntries!.unshift({
      id: `time-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      projectId: project.id,
      projectName: project.title,
      workDate,
      memberName: ctx.effectiveMember.fullName,
      hours: Math.round(parsedHours * 100) / 100,
      hourlyCostMga: parsedRate,
      totalCostMga,
      description: description.trim(),
      createdAt: madagascarNowStamp(),
    });
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: 'Temps passé sur projet enregistré',
      resourceRef: `${project.code} · ${parsedHours} h · ${totalCostMga.toLocaleString('fr-FR')} Ar`,
    });
  });
  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/projects/operations/milestones', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'create', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { projectId, title, dueDate, responsible, notes } = req.body ?? {};
  if (typeof projectId !== 'string' || !projectId.trim()) {
    return res.status(400).json({ error: 'Le projet associé au jalon est requis.' });
  }
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 160) {
    return res.status(400).json({ error: 'Le titre du jalon est requis (160 caractères maximum).' });
  }
  if (!isValidIsoDate(dueDate)) {
    return res.status(400).json({ error: 'La date cible du jalon est invalide.' });
  }
  if (typeof responsible !== 'string' || !responsible.trim() || responsible.trim().length > 120) {
    return res.status(400).json({ error: 'Le responsable du jalon est requis (120 caractères maximum).' });
  }
  if (notes !== undefined && (typeof notes !== 'string' || notes.length > 500)) {
    return res.status(400).json({ error: 'Les notes sont limitées à 500 caractères.' });
  }
  const project = (ctx.org.mealProjects || []).find((item) => item.id === projectId);
  if (!project) return res.status(404).json({ error: 'Projet introuvable.' });

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    org.projectMilestones!.unshift({
      id: `milestone-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      projectId: project.id,
      projectName: project.title,
      title: title.trim(),
      dueDate,
      responsible: responsible.trim(),
      status: 'Planifié',
      notes: typeof notes === 'string' ? notes.trim() || undefined : undefined,
      createdAt: madagascarNowStamp(),
    });
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: 'Jalon de projet créé',
      resourceRef: `${project.code} · ${title.trim()} · ${dueDate}`,
    });
  });
  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/projects/operations/milestones/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'update', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { status } = req.body ?? {};
  if (!['Planifié', 'En cours', 'Terminé'].includes(status)) {
    return res.status(400).json({ error: 'Le statut du jalon est invalide.' });
  }
  const milestone = (ctx.org.projectMilestones || []).find((item) => item.id === req.params.id);
  if (!milestone) return res.status(404).json({ error: 'Jalon introuvable.' });

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const current = (org.projectMilestones || []).find((item) => item.id === req.params.id);
    if (!current) return;
    current.status = status;
    current.deliveredAt = status === 'Terminé' ? madagascarTodayISO() : undefined;
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: `Statut de jalon mis à jour (${status})`,
      resourceRef: `${current.projectName} · ${current.title}`,
    });
  });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/projects/tasks', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'create', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { projectId, projectName, activityId, title, assignee, priority, indicatorCode, logicalLevel } =
    req.body ?? {};
  if (!title) {
    return res.status(400).json({ error: 'Titre d’activité requis.' });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const prj = projectId ? org.mealProjects!.find((p) => p.id === projectId) : undefined;
    const act = activityId ? org.mealActivities!.find((a) => a.id === activityId) : undefined;
    const resolvedProjectName = prj?.title || String(projectName || 'Programme MEAL').trim();

    org.tasks.unshift({
      id: `tsk-${Date.now()}`,
      projectId: prj?.id,
      projectName: resolvedProjectName,
      activityId: act?.id,
      activityCode: act?.code,
      title: String(title).trim(),
      assignee: String(assignee || access.actorName).trim(),
      priority: priority || 'Normale',
      columnStatus: 'todo',
      sprintLabel: act ? `${act.code} · Cycle MEAL` : 'Cycle MEAL',
      indicatorCode: indicatorCode ? String(indicatorCode).trim() : act?.indicatorCode,
      logicalLevel: logicalLevel ? String(logicalLevel).trim() : act?.logicalLevel,
      dueDate: new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10),
    });
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: 'Activité Kanban créée',
      resourceRef: indicatorCode ? `${indicatorCode} · ${String(title).trim()}` : String(title).trim(),
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/projects/tasks/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'update', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { columnStatus } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const task = org.tasks.find((t) => t.id === id);
    if (task && columnStatus) {
      found = true;
      task.columnStatus = columnStatus;
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'finance-projects-service',
        action: 'Statut activité Kanban modifié',
        resourceRef: `${task.title} -> ${columnStatus}`,
      });
    }
  });

  if (!found) return res.status(404).json({ error: 'Activité introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/projects/meal/indicators', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'create', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    code,
    projectId,
    projectName,
    title,
    logicalLevel,
    unit,
    baselineValue,
    baselineDate,
    targetValue,
    actualValue,
    verificationSource,
    frequency,
    responsible,
    notes,
  } = req.body ?? {};

  if (!title || (!projectName && !projectId)) {
    return res.status(400).json({ error: 'Projet/programme et intitulé de l’indicateur requis.' });
  }

  const today = madagascarTodayISO();
  const validLevels = ['Impact', 'Effet (Outcome)', 'Produit (Output)', 'Activité'] as const;
  const validFreqs = ['Mensuelle', 'Trimestrielle', 'Semestrielle', 'Annuelle'] as const;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    if (!Array.isArray(org.mealIndicators)) org.mealIndicators = [];
    const prj = projectId ? org.mealProjects!.find((p) => p.id === projectId) : undefined;
    const resolvedProjectName = prj?.title || String(projectName).trim();

    const seq = String(nextSequenceFromRefs((org.mealIndicators || []).map((i) => i.code))).padStart(2, '0');
    const indicatorCode = String(code || `IND-${seq}`).trim().toUpperCase();
    const baselineNum = Number.isFinite(Number(baselineValue)) ? Number(baselineValue) : 0;
    const targetNum = Number.isFinite(Number(targetValue)) ? Number(targetValue) : 100;
    const actualNum = Number.isFinite(Number(actualValue)) ? Number(actualValue) : baselineNum;

    org.mealIndicators.unshift({
      id: `meal-ind-${Date.now()}`,
      code: indicatorCode,
      projectId: prj?.id,
      projectName: resolvedProjectName,
      title: String(title).trim(),
      logicalLevel: validLevels.includes(logicalLevel) ? logicalLevel : 'Produit (Output)',
      unit: String(unit || '%').trim(),
      baselineValue: baselineNum,
      baselineDate: String(baselineDate || today).slice(0, 10),
      targetValue: targetNum,
      actualValue: actualNum,
      verificationSource: String(verificationSource || 'Rapport de suivi terrain & fiches de présence').trim(),
      frequency: validFreqs.includes(frequency) ? frequency : 'Trimestrielle',
      responsible: String(responsible || access.actorName).trim(),
      lastMeasuredAt: today,
      notes: notes ? String(notes).trim() : undefined,
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: 'Indicateur MEAL créé',
      resourceRef: `${indicatorCode} · Baseline ${baselineNum} -> Cible ${targetNum}`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/projects/meal/indicators/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'update', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { actualValue, baselineValue, targetValue, verificationSource, notes } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    if (!Array.isArray(org.mealIndicators)) org.mealIndicators = [];
    const indicator = org.mealIndicators.find((i) => i.id === id);
    if (!indicator) return;
    found = true;

    if (actualValue !== undefined && Number.isFinite(Number(actualValue))) {
      indicator.actualValue = Number(actualValue);
    }
    if (baselineValue !== undefined && Number.isFinite(Number(baselineValue))) {
      indicator.baselineValue = Number(baselineValue);
    }
    if (targetValue !== undefined && Number.isFinite(Number(targetValue))) {
      indicator.targetValue = Number(targetValue);
    }
    if (verificationSource !== undefined && String(verificationSource).trim()) {
      indicator.verificationSource = String(verificationSource).trim();
    }
    if (notes !== undefined) {
      indicator.notes = String(notes).trim() || undefined;
    }
    indicator.lastMeasuredAt = madagascarTodayISO();

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: 'Mesure MEAL mise à jour',
      resourceRef: `${indicator.code} · Réalisé ${indicator.actualValue} ${indicator.unit} / Cible ${indicator.targetValue}`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Indicateur MEAL introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/projects/meal/logs', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'create', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { projectId, projectName, activityId, logType, channel, summary, correctiveAction } =
    req.body ?? {};
  if (!summary || (!projectName && !projectId)) {
    return res.status(400).json({ error: 'Projet et synthèse de redevabilité requis.' });
  }

  const validTypes = [
    'Retour bénéficiaire',
    'Leçon apprise',
    'Évaluation terrain',
    'Plainte / Correction',
  ] as const;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    if (!Array.isArray(org.mealLogs)) org.mealLogs = [];
    const prj = projectId ? org.mealProjects!.find((p) => p.id === projectId) : undefined;
    const act = activityId ? org.mealActivities!.find((a) => a.id === activityId) : undefined;
    const resolvedProjectName = prj?.title || String(projectName).trim();

    const seq = String(nextSequenceFromRefs((org.mealLogs || []).map((l) => l.reference))).padStart(3, '0');
    const reference = `MEAL-2026-${seq}`;

    org.mealLogs.unshift({
      id: `meal-log-${Date.now()}`,
      reference,
      projectId: prj?.id,
      projectName: resolvedProjectName,
      activityId: act?.id,
      activityCode: act?.code,
      logType: validTypes.includes(logType) ? logType : 'Retour bénéficiaire',
      channel: String(channel || 'Réunion communautaire / Terrain').trim(),
      summary: String(summary).trim(),
      correctiveAction: String(correctiveAction || 'Analyse et intégration au plan d’amélioration').trim(),
      recordedBy: access.actorName,
      recordedAt: madagascarTodayISO(),
      status: 'Ouvert',
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: 'Note Redevabilité & Apprentissage (MEAL) ajoutée',
      resourceRef: `${reference} · ${resolvedProjectName}`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/projects/meal/logs/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'update', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { status, correctiveAction } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    if (!Array.isArray(org.mealLogs)) org.mealLogs = [];
    const log = org.mealLogs.find((l) => l.id === id);
    if (!log) return;
    found = true;

    if (status === 'Ouvert' || status === 'En traitement' || status === 'Clôturé') {
      log.status = status;
    }
    if (correctiveAction !== undefined && String(correctiveAction).trim()) {
      log.correctiveAction = String(correctiveAction).trim();
    }

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: `Suivi redevabilité MEAL (${log.status})`,
      resourceRef: `${log.reference} · ${log.projectName}`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Enregistrement MEAL introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

// 14b. Finance & Juridique Service — Fundings (Bailleurs ONG, Dons, Subventions, Revenus), Expenses & Legal Contracts
const VALID_FUNDING_TYPES: FundingType[] = [
  'Bailleur ONG',
  'Don privé',
  'Subvention publique',
  'Dotation budgétaire',
  'Cotisation / Fonds propres',
  'Autre revenu',
];

const EXPENSE_PCG_MAP: Record<ExpenseCategory, string> = {
  'Prestataire local': '611',
  'Activité terrain / MEAL': '625',
  'Achat / Logistique': '601',
  'Personnel / Indemnité': '641',
  Fonctionnement: '626',
  'Fiscalité / Redevance': '635',
};

const VALID_CONTRACT_KINDS: LegalContractKind[] = [
  'Prestataire local',
  'Offre / Appel d’offres',
  'Convention Partenaire',
  'Convention Bailleur / Subvention',
  'Bail / Autre',
];

function linkContractToDocuments(org: OrganizationWorkspace, contract: LegalContractRecord): void {
  if (!org.enabledModules.includes('documents') || contract.linkedDocumentId) return;
  const seq = nextSequenceFromRefs(org.documents.map((d) => d.reference));
  const isPublic = contract.contractKind === 'Convention Bailleur / Subvention';
  const targetType = isPublic ? 'Établissement public' : 'Client';
  const prefix = isPublic ? 'EP-DOC' : 'VISA-JUR';
  const ref = `${prefix}-2026-0${seq}`;
  const docId = `doc-${Date.now()}-${Math.floor(Math.random() * 999)}`;
  const safeFileName = `${(contract.title || 'contrat_juridique')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')}.html`;

  org.documents.unshift({
    id: docId,
    reference: ref,
    title: `${contract.contractKind || 'Contrat'} — ${contract.title}`,
    category: contract.contractKind || contract.category || 'Contrat Juridique',
    targetType,
    counterparty: contract.counterparty,
    summaryContent: [
      `Référence juridique : ${contract.reference || contract.id}`,
      contract.amountMga ? `Montant Ariary : ${contract.amountMga.toLocaleString('fr-FR')} Ar` : null,
      contract.projectName ? `Projet / MEAL : ${contract.projectName}` : null,
      `Échéance : ${contract.expiresAt}`,
      contract.notes ? `Notes : ${contract.notes}` : null,
    ]
      .filter(Boolean)
      .join(' · '),
    fileName: safeFileName,
    status: 'En attente de visa',
    createdAt: madagascarTodayISO(),
  });
  contract.linkedDocumentId = docId;
  contract.linkedDocumentRef = ref;
}

apiGatewayRouter.post('/finance/fundings', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'finance_juridique', 'create', 'finance');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    title,
    fundingType,
    donorOrSource,
    projectName,
    pledgedAmountMga,
    receivedAmountMga,
    channel,
    paymentReference,
    startDate,
    endDate,
    status,
    notes,
  } = req.body ?? {};

  const pledged = Math.round(Number(pledgedAmountMga || 0));
  const received = Math.max(0, Math.round(Number(receivedAmountMga || 0)));
  if (!title || !donorOrSource || !Number.isFinite(pledged) || pledged <= 0) {
    return res.status(400).json({ error: 'Intitulé, bailleur/source et montant alloué (> 0 Ar) requis.' });
  }

  const resolvedType: FundingType = VALID_FUNDING_TYPES.includes(fundingType)
    ? fundingType
    : 'Bailleur ONG';
  const resolvedChannel =
    channel === 'MVola' ||
    channel === 'Orange Money' ||
    channel === 'Airtel Money' ||
    channel === 'Espèces' ||
    channel === 'Trésor Public'
      ? channel
      : 'Virement';

  const autoStatus: 'Promis' | 'Reçu partiellement' | 'Encaissé' | 'Clôturé' =
    status === 'Clôturé' || status === 'Promis' || status === 'Reçu partiellement' || status === 'Encaissé'
      ? status
      : received >= pledged
        ? 'Encaissé'
        : received > 0
          ? 'Reçu partiellement'
          : 'Promis';

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const seq = String(nextSequenceFromRefs((org.fundingSources || []).map((f) => f.reference))).padStart(3, '0');
    const ref = `FIN-2026-${seq}`;
    const cleanProject = projectName ? String(projectName).trim() : undefined;
    const cleanPayRef = typeof paymentReference === 'string' ? paymentReference.trim().slice(0, 64) : '';

    org.fundingSources!.unshift({
      id: `fund-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      reference: ref,
      title: String(title).trim(),
      fundingType: resolvedType,
      donorOrSource: String(donorOrSource).trim(),
      projectName: cleanProject || undefined,
      pledgedAmountMga: pledged,
      receivedAmountMga: received,
      channel: resolvedChannel,
      paymentReference: cleanPayRef || undefined,
      startDate: startDate ? String(startDate) : madagascarTodayISO(),
      endDate: endDate ? String(endDate) : undefined,
      status: autoStatus,
      notes: notes ? String(notes).trim() : undefined,
      createdAt: madagascarTodayISO(),
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: `${resolvedType} enregistré (${autoStatus})`,
      resourceRef: `${ref} · ${String(donorOrSource).trim()} · ${pledged.toLocaleString('fr-FR')} Ar`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/finance/fundings/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'finance_juridique', 'update', 'finance');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { addReceivedMga, receivedAmountMga, paymentReference, status, projectName, notes } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const fund = org.fundingSources!.find((f) => f.id === id);
    if (!fund) return;
    found = true;

    const addAmt = Number(addReceivedMga || 0);
    if (Number.isFinite(addAmt) && addAmt > 0) {
      fund.receivedAmountMga += Math.round(addAmt);
    } else if (receivedAmountMga !== undefined && Number.isFinite(Number(receivedAmountMga))) {
      fund.receivedAmountMga = Math.max(0, Math.round(Number(receivedAmountMga)));
    }

    if (typeof paymentReference === 'string' && paymentReference.trim()) {
      fund.paymentReference = paymentReference.trim().slice(0, 64);
    }
    if (projectName !== undefined) {
      fund.projectName = String(projectName).trim() || undefined;
    }
    if (notes !== undefined) {
      fund.notes = String(notes).trim() || undefined;
    }

    if (
      status === 'Promis' ||
      status === 'Reçu partiellement' ||
      status === 'Encaissé' ||
      status === 'Clôturé'
    ) {
      fund.status = status;
    } else if (fund.status !== 'Clôturé') {
      fund.status =
        fund.receivedAmountMga >= fund.pledgedAmountMga
          ? 'Encaissé'
          : fund.receivedAmountMga > 0
            ? 'Reçu partiellement'
            : 'Promis';
    }

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: `Financement mis à jour (${fund.status})`,
      resourceRef: `${fund.reference} · Encaissé ${fund.receivedAmountMga.toLocaleString('fr-FR')} / ${fund.pledgedAmountMga.toLocaleString('fr-FR')} Ar`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Financement introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/finance/expenses', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'finance_juridique', 'create', 'finance');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    label,
    category,
    amountMga,
    beneficiary,
    paymentMethod,
    paymentReference,
    expenseDate,
    fundingSourceId,
    projectName,
    legalContractId,
    status,
  } = req.body ?? {};

  const amount = Math.round(Number(amountMga || 0));
  if (!label || !beneficiary || !Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Libellé, bénéficiaire/prestataire et montant (> 0 Ar) requis.' });
  }

  const resolvedCat: ExpenseCategory = Object.prototype.hasOwnProperty.call(EXPENSE_PCG_MAP, category)
    ? (category as ExpenseCategory)
    : 'Prestataire local';
  const pcgAccount = EXPENSE_PCG_MAP[resolvedCat];
  const resolvedMethod =
    paymentMethod === 'MVola' ||
    paymentMethod === 'Orange Money' ||
    paymentMethod === 'Airtel Money' ||
    paymentMethod === 'Espèces'
      ? paymentMethod
      : 'Virement';
  const resolvedStatus = status === 'Payée' ? 'Payée' : 'Engagée';
  const cleanExpRef = typeof paymentReference === 'string' ? paymentReference.trim().slice(0, 64) : '';

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const seq = String(nextSequenceFromRefs((org.financeExpenses || []).map((e) => e.reference))).padStart(3, '0');
    const ref = `DEP-2026-${seq}`;

    const linkedFund = fundingSourceId
      ? org.fundingSources!.find((f) => f.id === fundingSourceId)
      : undefined;
    const linkedContract = legalContractId
      ? org.contracts.find((c) => c.id === legalContractId)
      : undefined;
    const resolvedProject =
      (projectName ? String(projectName).trim() : '') ||
      linkedFund?.projectName ||
      linkedContract?.projectName ||
      undefined;

    org.financeExpenses!.unshift({
      id: `exp-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      reference: ref,
      label: String(label).trim(),
      category: resolvedCat,
      pcgAccount,
      amountMga: amount,
      beneficiary: String(beneficiary).trim(),
      paymentMethod: resolvedMethod,
      paymentReference: cleanExpRef || undefined,
      expenseDate: expenseDate ? String(expenseDate) : madagascarTodayISO(),
      fundingSourceId: linkedFund?.id,
      fundingSourceTitle: linkedFund ? `${linkedFund.reference} · ${linkedFund.title}` : undefined,
      projectName: resolvedProject,
      legalContractId: linkedContract?.id,
      legalContractRef: linkedContract ? linkedContract.reference || linkedContract.title : undefined,
      status: resolvedStatus,
      createdAt: madagascarTodayISO(),
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: `Dépense PCG ${pcgAccount} (${resolvedStatus})`,
      resourceRef: `${ref} · ${String(beneficiary).trim()} · ${amount.toLocaleString('fr-FR')} Ar`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/finance/expenses/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'finance_juridique', 'update', 'finance');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { status, paymentReference } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const exp = org.financeExpenses!.find((e) => e.id === id);
    if (!exp) return;
    found = true;

    if (status === 'Engagée' || status === 'Payée') {
      exp.status = status;
    }
    if (typeof paymentReference === 'string' && paymentReference.trim()) {
      exp.paymentReference = paymentReference.trim().slice(0, 64);
    }

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: `Dépense marquée ${exp.status}`,
      resourceRef: `${exp.reference} · ${exp.amountMga.toLocaleString('fr-FR')} Ar`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Dépense introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/finance/contracts', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'finance_juridique', 'create', 'finance');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    contractKind,
    title,
    counterparty,
    category,
    amountMga,
    startDate,
    expiresAt,
    projectName,
    fundingSourceId,
    status,
    notes,
    sendToDocuments,
  } = req.body ?? {};

  if (!title || !counterparty || !expiresAt) {
    return res.status(400).json({ error: 'Objet du contrat/offre, contrepartie et date d’échéance requis.' });
  }

  const resolvedKind: LegalContractKind = VALID_CONTRACT_KINDS.includes(contractKind)
    ? contractKind
    : 'Prestataire local';
  const resolvedStatus: LegalContractRecord['status'] =
    status === 'À renouveler' || status === 'En révision' || status === 'Clôturé' ? status : 'Conforme';
  const parsedAmount =
    amountMga !== undefined && amountMga !== '' && Number.isFinite(Number(amountMga))
      ? Math.max(0, Math.round(Number(amountMga)))
      : undefined;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const seq = String(nextSequenceFromRefs((org.contracts || []).map((c) => c.reference))).padStart(3, '0');
    const ref = `JUR-2026-${seq}`;
    const linkedFund = fundingSourceId
      ? org.fundingSources!.find((f) => f.id === fundingSourceId)
      : undefined;

    const newContract: LegalContractRecord = {
      id: `leg-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      reference: ref,
      contractKind: resolvedKind,
      title: String(title).trim(),
      counterparty: String(counterparty).trim(),
      category: String(category || resolvedKind).trim(),
      amountMga: parsedAmount,
      startDate: startDate ? String(startDate) : madagascarTodayISO(),
      expiresAt: String(expiresAt),
      projectName: (projectName ? String(projectName).trim() : '') || linkedFund?.projectName || undefined,
      fundingSourceId: linkedFund?.id,
      notes: notes ? String(notes).trim() : undefined,
      status: resolvedStatus,
    };

    if (sendToDocuments) {
      linkContractToDocuments(org, newContract);
    }

    org.contracts.unshift(newContract);

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: `Acte juridique archivé (${resolvedKind})`,
      resourceRef: `${ref} · ${newContract.counterparty}`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/finance/contracts/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'finance_juridique', 'update', 'finance');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { status, expiresAt, amountMga, notes, sendToDocuments } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const contract = org.contracts.find((c) => c.id === id);
    if (!contract) return;
    found = true;

    if (
      status === 'Conforme' ||
      status === 'À renouveler' ||
      status === 'En révision' ||
      status === 'Clôturé'
    ) {
      contract.status = status;
    }
    if (expiresAt) {
      contract.expiresAt = String(expiresAt);
    }
    if (amountMga !== undefined && Number.isFinite(Number(amountMga))) {
      contract.amountMga = Math.max(0, Math.round(Number(amountMga)));
    }
    if (notes !== undefined) {
      contract.notes = String(notes).trim() || undefined;
    }
    if (sendToDocuments) {
      linkContractToDocuments(org, contract);
    }

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: `Contrat juridique mis à jour (${contract.status})`,
      resourceRef: `${contract.reference || contract.id} · ${contract.counterparty}`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Contrat juridique introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

// 15. Organization Plan Switcher
apiGatewayRouter.patch('/organization/plan', (req, res) => {
  const ctx = resolvePlatformAdmin(req, res);
  if (!ctx) return;
  const { plan } = req.body ?? {};
  if (!isPlatformPlanId(plan)) {
    return res.status(400).json({ error: 'Formule invalide.' });
  }
  const nextOrg = updatePlatformOrganization(ctx.org.id, (org) => {
    org.plan = plan;
    org.platformSubscriptionAmountMga = getPlatformPlan(plan).monthlyMga;
    appendAuditLog(org, {
      actorName: ctx.realMember.fullName,
      actorRole: 'Propriétaire MisainaHUB',
      serviceName: 'auth-service',
      action: 'Formule abonnement mise à jour',
      resourceRef: `Plan ${plan.toUpperCase()}`,
    });
  });
  res.json(serializeOrgState(nextOrg));
});

// 16. Documents Exchange, Auto First-Name Signature, Employee Dual-Signing & Online Stamp (docs-signature-service)
apiGatewayRouter.post('/documents', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'documents_sign', 'create', 'documents');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const memberEmployee = resolveMemberEmployee(ctx.org, ctx.realMember);
  const role = ctx.org.roles.find((item) => item.id === ctx.realMember.roleId);
  const canManageEmployeeDocuments = Boolean(
    role?.permissions.documents_sign.update ||
      role?.permissions.documents_sign.approve
  );

  const {
    title,
    category,
    targetType,
    counterparty,
    summaryContent,
    fileName,
    employeeId,
    hrContractId,
    serviceAssetId,
    requiresEmployeeSignature,
  } = req.body ?? {};
  if (!title || (!counterparty && !employeeId)) {
    return res.status(400).json({ error: 'Titre du document et destinataire (ou employé) requis.' });
  }
  if (employeeId !== undefined && typeof employeeId !== 'string') {
    return res.status(400).json({ error: 'Dossier employé invalide.' });
  }
  if (hrContractId !== undefined && typeof hrContractId !== 'string') {
    return res.status(400).json({ error: 'Contrat RH invalide.' });
  }
  if (serviceAssetId !== undefined && typeof serviceAssetId !== 'string') {
    return res.status(400).json({ error: 'Équipement invalide.' });
  }

  const emp = employeeId ? ctx.org.employees.find((e) => e.id === employeeId) : undefined;
  const ctr = hrContractId ? ctx.org.hrContracts?.find((c) => c.id === hrContractId) : undefined;
  const ast = serviceAssetId
    ? ctx.org.serviceAssets?.find((a) => a.id === serviceAssetId)
    : undefined;
  if (employeeId && !emp) return res.status(404).json({ error: 'Dossier employé introuvable dans cet espace.' });
  if (hrContractId && !ctr) return res.status(404).json({ error: 'Contrat RH introuvable dans cet espace.' });
  if (serviceAssetId && !ast) return res.status(404).json({ error: 'Équipement introuvable dans cet espace.' });
  const linkedEmployeeIds = [emp?.id, ctr?.employeeId, ast?.assignedEmployeeId].filter(
    (id): id is string => Boolean(id)
  );
  if (
    linkedEmployeeIds.some((id) => id !== memberEmployee?.id) &&
    !canManageEmployeeDocuments
  ) {
    return res.status(403).json({
      error: 'Vous ne pouvez créer un document que pour votre propre dossier employé.',
    });
  }
  if (emp && ctr?.employeeId && emp.id !== ctr.employeeId) {
    return res.status(400).json({ error: 'Le contrat RH ne correspond pas au dossier employé sélectionné.' });
  }
  if (emp && ast?.assignedEmployeeId && emp.id !== ast.assignedEmployeeId) {
    return res.status(400).json({ error: 'L’équipement ne correspond pas au dossier employé sélectionné.' });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const resolvedCounterparty =
      String(counterparty || '').trim() ||
      (emp ? `${emp.fullName} (${emp.matricule})` : 'Collaborateur');

    const resolvedTargetType =
      targetType === 'Établissement public' ||
      targetType === 'Interne' ||
      targetType === 'Employé / Personnel RH'
        ? targetType
        : emp
          ? 'Employé / Personnel RH'
          : 'Client';

    const seq = nextSequenceFromRefs(org.documents.map((d) => d.reference));
    const prefix =
      resolvedTargetType === 'Établissement public'
        ? 'EP-DOC'
        : resolvedTargetType === 'Employé / Personnel RH'
          ? 'RH-DOC'
          : resolvedTargetType === 'Client'
            ? 'VISA-CLI'
            : 'INT-DOC';
    const reference = `${prefix}-2026-0${seq}`;
    const docId = `doc-${Date.now()}`;
    const safeFileName =
      String(fileName || '').trim() ||
      `${String(title)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')}.html`;

    const needsEmpSign =
      requiresEmployeeSignature !== undefined
        ? Boolean(requiresEmployeeSignature)
        : resolvedTargetType === 'Employé / Personnel RH' || Boolean(emp);

    org.documents.unshift({
      id: docId,
      reference,
      title: String(title).trim(),
      category: String(category || (emp ? 'Acte Personnel RH' : 'Dossier Officiel')).trim(),
      targetType: resolvedTargetType,
      counterparty: resolvedCounterparty,
      summaryContent:
        String(summaryContent || '').trim() ||
        `Document officiel émis par ${org.name} à l'attention de ${resolvedCounterparty}.`,
      fileName: safeFileName,
      status: 'En attente de visa',
      createdAt: madagascarTodayISO(),
      employeeId: emp?.id,
      employeeMatricule: emp?.matricule,
      employeeName: emp?.fullName,
      hrContractId: ctr?.id,
      serviceAssetId: ast?.id,
      requiresEmployeeSignature: needsEmpSign,
    });

    if (ctr && !ctr.linkedDocumentId) {
      ctr.linkedDocumentId = docId;
      ctr.linkedDocumentRef = reference;
    }
    if (ast && !ast.linkedDocumentId) {
      ast.linkedDocumentId = docId;
      ast.linkedDocumentRef = reference;
    }

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'docs-signature-service',
      action: 'Document déposé pour visa/signature',
      resourceRef: `${reference} · ${resolvedCounterparty}`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/documents/stamp', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'documents_sign', 'update', 'documents');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { stampImageUrl } = req.body ?? {};
  if (!stampImageUrl || typeof stampImageUrl !== 'string') {
    return res.status(400).json({ error: 'Image de tampon invalide.' });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    org.organizationStampUrl = stampImageUrl;
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'docs-signature-service',
      action: 'Photo de tampon entreprise mise à jour',
      resourceRef: org.name,
    });
  });

  res.json(serializeOrgState(nextOrg));
});

// The official organisation visa & stamp is a management act: it requires the
// documents_sign:approve (or documents_sign:update) permission. Any member may
// still use /employee-sign below to sign as themselves.
apiGatewayRouter.post('/documents/:id/sign', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  if (!ctx.org.enabledModules.includes('documents')) {
    return res.status(403).json({ error: `Module "documents" non activé pour l’espace ${ctx.org.name}.` });
  }
  const approveAccess = checkAccess(ctx, 'documents_sign', 'approve', 'documents');
  if (!approveAccess.allowed) {
    const updateAccess = checkAccess(ctx, 'documents_sign', 'update', 'documents');
    if (!updateAccess.allowed) {
      return res.status(updateAccess.statusCode).json({ error: updateAccess.error });
    }
  }
  const role = ctx.org.roles.find((r) => r.id === ctx.effectiveMember.roleId) || ctx.org.roles[0];
  const actorName = ctx.effectiveMember.fullName || 'Collaborateur';
  const actorRole = role?.name || 'Collaborateur';

  const { id } = req.params;
  const { includeStamp, stampImageUrl } = req.body ?? {};
  const signerFirst = actorName.split(' ')[0] || 'Signataire';
  const signerFull = actorName;

  let found = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const doc = org.documents.find((d) => d.id === id);
    if (!doc) return;
    found = true;

    const svgPath = generateAutoSignatureSvg(signerFirst);
    const chosenStamp =
      typeof stampImageUrl === 'string' && stampImageUrl.length > 0
        ? stampImageUrl
        : org.organizationStampUrl;
    if (typeof stampImageUrl === 'string' && stampImageUrl.length > 0) {
      org.organizationStampUrl = stampImageUrl;
    }

    const stampNow = madagascarNowStamp();
    const hash = `MHUB-SIG-${Math.floor(10000000 + Math.random() * 89999999).toString(16).toUpperCase()}`;

    doc.signedByFirstName = signerFirst;
    doc.signedByFullName = signerFull;
    doc.signedAt = stampNow;
    doc.signatureSvgPath = svgPath;
    doc.stampApplied = Boolean(includeStamp ?? true);
    if (chosenStamp) {
      doc.stampImageUrl = chosenStamp;
    }
    doc.verificationHash = hash;

    if (doc.requiresEmployeeSignature && !doc.employeeSignedAt) {
      doc.status = 'Visé Organisation (Attente Employé)';
    } else {
      doc.status = 'Signé & Tamponné';
    }

    appendAuditLog(org, {
      actorName,
      actorRole,
      serviceName: 'docs-signature-service',
      action: doc.stampApplied
        ? 'Document visé & tamponné en ligne'
        : 'Document visé en ligne',
      resourceRef: `${doc.reference} · Signataire: ${signerFirst} (${hash})`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Document introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/documents/:id/employee-sign', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  if (!ctx.org.enabledModules.includes('documents')) {
    return res.status(403).json({ error: `Module "documents" non activé pour l’espace ${ctx.org.name}.` });
  }
  const access = checkAccess(ctx, 'documents_sign', 'create', 'documents');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const actorName = ctx.realMember.fullName || 'Collaborateur';
  const ownEmployee = resolveMemberEmployee(ctx.org, ctx.realMember);
  if (!ownEmployee) {
    return res.status(403).json({
      error: 'La signature employé est réservée aux comptes liés à leur dossier RH.',
    });
  }
  const role = ctx.org.roles.find((item) => item.id === ctx.realMember.roleId);
  const actorRole = role?.name || 'Collaborateur';
  const { id } = req.params;
  const signerFull = ownEmployee.fullName;
  const signerFirst = signerFull.split(' ')[0] || 'Employé';

  let found = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const doc = org.documents.find((d) => d.id === id);
    if (!doc) return;
    const isAssignedToMember = doc.recipientMemberId === ctx.realMember.id;
    const isAssignedToEmployee = doc.employeeId === ownEmployee.id;
    if (
      (doc.employeeId && !isAssignedToEmployee) ||
      (doc.recipientMemberId && !isAssignedToMember) ||
      (!isAssignedToEmployee && !isAssignedToMember)
    ) {
      return;
    }
    found = true;

    if (!doc.employeeId) {
      doc.employeeId = ownEmployee.id;
      doc.employeeMatricule = ownEmployee.matricule;
      doc.employeeName = ownEmployee.fullName;
    }

    const svgPath = generateAutoSignatureSvg(signerFirst);
    const stampNow = madagascarNowStamp();
    const hash = `MHUB-EMP-${Math.floor(10000000 + Math.random() * 89999999).toString(16).toUpperCase()}`;

    doc.requiresEmployeeSignature = true;
    doc.employeeSignedByFirstName = signerFirst;
    doc.employeeSignedByFullName = signerFull;
    doc.employeeSignedAt = stampNow;
    doc.employeeSignatureSvgPath = svgPath;
    doc.employeeVerificationHash = hash;
    doc.status = doc.signedAt ? 'Signé & Tamponné' : 'Signé par Employé (Attente Visa)';

    appendAuditLog(org, {
      actorName,
      actorRole,
      serviceName: 'docs-signature-service',
      action: 'Signature employé apposée (DocuSign)',
      resourceRef: `${doc.reference} · Employé: ${signerFull} (${hash})`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Document introuvable.' });
  res.json(serializeStateForContext(ctx, nextOrg));
});

// Any active employee can submit a filled administrative form/request into the document vault
apiGatewayRouter.post('/documents/admin-request', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  if (!ctx.org.enabledModules.includes('documents')) {
    return res.status(403).json({ error: `Module "documents" non activé pour l’espace ${ctx.org.name}.` });
  }
  const access = checkAccess(ctx, 'documents_sign', 'create', 'documents');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const role = ctx.org.roles.find((r) => r.id === ctx.realMember.roleId);
  const actorName = ctx.realMember.fullName || 'Collaborateur';
  const actorRole = role?.name || 'Collaborateur';

  const { title, category, summaryContent, fileName, employeeId, signAsEmployee } = req.body ?? {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'Intitulé du document administratif requis.' });
  }
  if (
    employeeId !== undefined &&
    employeeId !== null &&
    employeeId !== '' &&
    typeof employeeId !== 'string'
  ) {
    return res.status(400).json({ error: 'Dossier employé invalide.' });
  }
  const ownEmployee = resolveMemberEmployee(ctx.org, ctx.realMember);
  const canSubmitForOtherEmployee = Boolean(
    role?.permissions.documents_sign.update ||
      role?.permissions.documents_sign.approve
  );
  const requestedEmployeeId =
    typeof employeeId === 'string' && employeeId.trim() ? employeeId : ownEmployee?.id;
  if (!requestedEmployeeId) {
    return res.status(400).json({ error: 'Sélectionnez un dossier employé pour cette demande.' });
  }
  const requestedEmployee = ctx.org.employees.find(
    (employee) => employee.id === requestedEmployeeId
  );
  if (!requestedEmployee) {
    return res.status(404).json({ error: 'Dossier employé introuvable dans cet espace.' });
  }
  if (requestedEmployee.id !== ownEmployee?.id && !canSubmitForOtherEmployee) {
    return res.status(403).json({
      error: 'Vous ne pouvez soumettre une demande que pour votre propre dossier employé.',
    });
  }
  if (signAsEmployee === true && requestedEmployee.id !== ownEmployee?.id) {
    return res.status(403).json({
      error: 'Vous ne pouvez signer qu’en votre propre nom.',
    });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const matchedEmp = requestedEmployee;

    const resolvedName = matchedEmp?.fullName || actorName;
    const resolvedCounterparty = matchedEmp
      ? `${matchedEmp.fullName} (${matchedEmp.matricule})`
      : resolvedName;

    const seq = nextSequenceFromRefs(org.documents.map((d) => d.reference));
    const reference = `ADM-RH-2026-0${seq}`;
    const docId = `doc-${Date.now()}`;
    const safeFileName =
      String(fileName || '').trim() ||
      `${String(title)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')}.html`;

    const shouldAutoEmpSign = signAsEmployee === true;
    const firstName = resolvedName.split(' ')[0] || 'Employé';
    const stampNow = madagascarNowStamp();
    const hash = shouldAutoEmpSign
      ? `MHUB-EMP-${Math.floor(10000000 + Math.random() * 89999999).toString(16).toUpperCase()}`
      : undefined;

    org.documents.unshift({
      id: docId,
      reference,
      title: String(title).trim(),
      category: String(category || 'Document Administratif').trim(),
      targetType: 'Employé / Personnel RH',
      counterparty: resolvedCounterparty,
      summaryContent:
        String(summaryContent || '').trim() ||
        `Formulaire administratif soumis par ${resolvedCounterparty} au sein de ${org.name}.`,
      fileName: safeFileName,
      status: shouldAutoEmpSign ? 'Signé par Employé (Attente Visa)' : 'En attente de visa',
      createdAt: madagascarTodayISO(),
      employeeId: matchedEmp?.id,
      employeeMatricule: matchedEmp?.matricule,
      employeeName: resolvedName,
      requiresEmployeeSignature: true,
      ...(shouldAutoEmpSign
        ? {
            employeeSignedByFirstName: firstName,
            employeeSignedByFullName: resolvedName,
            employeeSignedAt: stampNow,
            employeeSignatureSvgPath: generateAutoSignatureSvg(firstName),
            employeeVerificationHash: hash,
          }
        : {}),
    });

    appendAuditLog(org, {
      actorName,
      actorRole,
      serviceName: 'docs-signature-service',
      action: shouldAutoEmpSign
        ? 'Document administratif rempli & signé par employé'
        : 'Document administratif soumis au coffre',
      resourceRef: `${reference} · ${String(title).trim()}`,
    });
  });

  res.status(201).json(serializeStateForContext(ctx, nextOrg));
});

// 17. Entraide & Formations / Dons (Entreprises, Secteur Public & ONG) — Linked to Projects, MEAL, HR & Finance
apiGatewayRouter.post('/entraide/trainings', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'entraide_social', 'create', 'entraide');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    title,
    category,
    trainer,
    trainerEmployeeId,
    sessionDate,
    location,
    capacity,
    isPaid,
    feeMga,
    projectId,
    projectName,
    activityId,
    mealIndicatorId,
    autoSyncMeal,
  } = req.body ?? {};
  if (!title) {
    return res.status(400).json({ error: 'Titre de formation requis.' });
  }

  const paidFlag = Boolean(isPaid);
  const fee = paidFlag ? Math.max(1000, Number(feeMga || 25_000)) : 0;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const trainerEmp = trainerEmployeeId
      ? org.employees.find((e) => e.id === trainerEmployeeId)
      : undefined;
    const prj = projectId ? org.mealProjects!.find((p) => p.id === projectId) : undefined;
    const act = activityId ? org.mealActivities!.find((a) => a.id === activityId) : undefined;
    const linkedInd = mealIndicatorId
      ? org.mealIndicators.find((m) => m.id === mealIndicatorId)
      : act?.indicatorId
        ? org.mealIndicators.find((m) => m.id === act.indicatorId)
        : undefined;
    const cleanProject =
      prj?.title ||
      act?.projectName ||
      (projectName ? String(projectName).trim() : '') ||
      linkedInd?.projectName ||
      undefined;

    org.trainings.unshift({
      id: `trn-${Date.now()}`,
      title: String(title).trim(),
      category: String(category || 'Renforcement de capacités').trim(),
      trainer: String(trainer || trainerEmp?.fullName || access.actorName).trim(),
      trainerEmployeeId: trainerEmp?.id,
      trainerMatricule: trainerEmp?.matricule,
      trainerDepartment: trainerEmp?.department,
      sessionDate: String(sessionDate || madagascarTodayISO()),
      location: String(location || org.city).trim(),
      capacity: Math.max(5, Number(capacity || 30)),
      isPaid: paidFlag,
      feeMga: fee,
      projectId: prj?.id || act?.projectId,
      projectName: cleanProject,
      activityId: act?.id,
      activityCode: act?.code,
      mealIndicatorId: linkedInd?.id,
      mealIndicatorCode: linkedInd?.code,
      autoSyncMeal: Boolean(autoSyncMeal ?? Boolean(linkedInd)),
      enrollments: [],
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'entraide-service',
      action: paidFlag ? 'Formation payante créée (liée Projet/Finance)' : 'Formation gratuite créée',
      resourceRef: `${String(title).trim()}${cleanProject ? ` · ${cleanProject}` : ''}${act ? ` (${act.code})` : ''}${paidFlag ? ` · ${fee} Ar` : ' · Gratuit'}`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/entraide/trainings/:id/enroll', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'entraide_social', 'update', 'entraide');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const {
    participantName,
    participantType,
    employeeId,
    locality,
    phone,
    attendanceStatus,
    paymentMethod,
    paymentReference,
  } = req.body ?? {};
  if (!participantName && !employeeId) {
    return res.status(400).json({ error: 'Nom du participant requis.' });
  }

  let found = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const trn = org.trainings.find((t) => t.id === id);
    if (!trn) return;
    found = true;

    const today = madagascarTodayISO();
    const resolvedType =
      participantType === 'Employé / Personnel RH' || participantType === 'Partenaire local'
        ? participantType
        : 'Bénéficiaire externe';
    const emp =
      resolvedType === 'Employé / Personnel RH' && employeeId
        ? org.employees.find((e) => e.id === employeeId)
        : undefined;
    const resolvedName = String(participantName || emp?.fullName || '').trim();
    const resolvedAttendance =
      attendanceStatus === 'Présent / Certifié' || attendanceStatus === 'Absent'
        ? attendanceStatus
        : 'Inscrit';

    let linkedInvoiceNumber: string | undefined;

    if (trn.isPaid && trn.feeMga > 0) {
      const method =
        paymentMethod === 'Orange Money' ||
        paymentMethod === 'Airtel Money' ||
        paymentMethod === 'Virement' ||
        paymentMethod === 'Espèces'
          ? paymentMethod
          : 'MVola';
      const prefix =
        method === 'MVola' ? 'MV' : method === 'Orange Money' ? 'OM' : method === 'Airtel Money' ? 'AM' : 'VIR';
      const seq = String(nextSequenceFromRefs(org.invoices.map((i) => i.invoiceNumber))).padStart(3, '0');
      linkedInvoiceNumber = `ENT-2026-${seq}`;
      const customRef = typeof paymentReference === 'string' ? paymentReference.trim().slice(0, 64) : '';
      const resolvedRef = customRef || `${prefix}-ENT-${Math.floor(1000 + Math.random() * 8999)}`;

      org.invoices.unshift({
        id: `ent-inv-${Date.now()}`,
        invoiceNumber: linkedInvoiceNumber,
        clientName: `Formation (${trn.title}) — ${resolvedName}`,
        clientNif: 'ENTRAIDE',
        subtotalHtMga: trn.feeMga,
        tvaMga: 0,
        totalTtcMga: trn.feeMga,
        paymentMethod: method,
        paymentReference: resolvedRef,
        status: 'paid',
        issuedAt: today,
        dueAt: today,
        projectName: trn.projectName,
      });

      trn.enrollments.unshift({
        id: `enr-${Date.now()}`,
        participantName: resolvedName,
        participantType: resolvedType,
        employeeId: emp?.id,
        employeeMatricule: emp?.matricule,
        locality: locality ? String(locality).trim() : undefined,
        phone: String(phone || '+261 34 00 000 00').trim(),
        enrolledAt: today,
        attendanceStatus: resolvedAttendance,
        amountPaidMga: trn.feeMga,
        paymentMethod: method,
        paymentReference: resolvedRef,
        linkedInvoiceNumber,
      });

      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'finance-projects-service',
        action: 'Recette formation enregistrée en Finance',
        resourceRef: `${linkedInvoiceNumber} · ${trn.feeMga} Ar (${method} · ${resolvedRef})${trn.projectName ? ` · ${trn.projectName}` : ''}`,
      });
    } else {
      trn.enrollments.unshift({
        id: `enr-${Date.now()}`,
        participantName: resolvedName,
        participantType: resolvedType,
        employeeId: emp?.id,
        employeeMatricule: emp?.matricule,
        locality: locality ? String(locality).trim() : undefined,
        phone: String(phone || '+261 34 00 000 00').trim(),
        enrolledAt: today,
        attendanceStatus: resolvedAttendance,
        amountPaidMga: 0,
        paymentMethod: 'Gratuit',
      });

      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'entraide-service',
        action: 'Inscription formation gratuite validée',
        resourceRef: `${resolvedName} · ${trn.title}`,
      });
    }

    if (
      resolvedAttendance === 'Présent / Certifié' &&
      trn.autoSyncMeal &&
      trn.mealIndicatorId
    ) {
      const ind = org.mealIndicators.find((m) => m.id === trn.mealIndicatorId);
      if (ind && isCountUnit(ind.unit)) {
        ind.actualValue += 1;
        ind.lastMeasuredAt = today;
      }
    }
  });

  if (!found) return res.status(404).json({ error: 'Formation introuvable.' });
  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/entraide/trainings/:id/enrollments/:enrollmentId', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'entraide_social', 'update', 'entraide');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id, enrollmentId } = req.params;
  const { attendanceStatus } = req.body ?? {};
  if (
    attendanceStatus !== 'Inscrit' &&
    attendanceStatus !== 'Présent / Certifié' &&
    attendanceStatus !== 'Absent'
  ) {
    return res.status(400).json({ error: 'Statut de présence invalide.' });
  }

  let found = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const trn = org.trainings.find((t) => t.id === id);
    const enr = trn?.enrollments.find((e) => e.id === enrollmentId);
    if (!trn || !enr) return;
    found = true;

    const prevStatus = enr.attendanceStatus || 'Inscrit';
    enr.attendanceStatus = attendanceStatus;

    if (trn.autoSyncMeal && trn.mealIndicatorId && prevStatus !== attendanceStatus) {
      const ind = org.mealIndicators.find((m) => m.id === trn.mealIndicatorId);
      if (ind && isCountUnit(ind.unit)) {
        if (attendanceStatus === 'Présent / Certifié') {
          ind.actualValue += 1;
          ind.lastMeasuredAt = madagascarTodayISO();
        } else if (prevStatus === 'Présent / Certifié') {
          ind.actualValue = Math.max(0, ind.actualValue - 1);
          ind.lastMeasuredAt = madagascarTodayISO();
        }
      }
    }

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'entraide-service',
      action: `Assiduité formation (${attendanceStatus})`,
      resourceRef: `${enr.participantName} · ${trn.title}`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Inscription introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/entraide/distributions', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'entraide_social', 'create', 'entraide');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    distributionType,
    itemName,
    category,
    beneficiaryGroup,
    region,
    quantityDistributed,
    unitLabel,
    unitValueMga,
    responsibleEmployeeId,
    projectId,
    projectName,
    activityId,
    mealIndicatorId,
    autoSyncMeal,
    fundingSourceId,
    paymentMethod,
    paymentReference,
  } = req.body ?? {};
  if (!itemName || !beneficiaryGroup) {
    return res.status(400).json({ error: 'Article/dotation et bénéficiaire requis.' });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const seq = String(nextSequenceFromRefs((org.distributions || []).map((d) => d.reference))).padStart(3, '0');
    const reference = `DIST-2026-${seq}`;
    const qty = Math.max(1, Number(quantityDistributed || 1));

    const respEmp = responsibleEmployeeId
      ? org.employees.find((e) => e.id === responsibleEmployeeId)
      : undefined;
    const linkedFund = fundingSourceId
      ? org.fundingSources!.find((f) => f.id === fundingSourceId)
      : undefined;
    const prj = projectId ? org.mealProjects!.find((p) => p.id === projectId) : undefined;
    const act = activityId ? org.mealActivities!.find((a) => a.id === activityId) : undefined;
    const linkedInd = mealIndicatorId
      ? org.mealIndicators.find((m) => m.id === mealIndicatorId)
      : act?.indicatorId
        ? org.mealIndicators.find((m) => m.id === act.indicatorId)
        : undefined;
    const cleanProject =
      prj?.title ||
      act?.projectName ||
      (projectName ? String(projectName).trim() : '') ||
      linkedFund?.projectName ||
      linkedInd?.projectName ||
      undefined;

    const resolvedPayMethod =
      paymentMethod === 'Espèces' ||
      paymentMethod === 'MVola' ||
      paymentMethod === 'Orange Money' ||
      paymentMethod === 'Airtel Money' ||
      paymentMethod === 'Virement' ||
      paymentMethod === 'Nature'
        ? paymentMethod
        : distributionType === 'Don cash (Transfert monétaire)'
          ? 'MVola'
          : 'Nature';
    const cleanPayRef = typeof paymentReference === 'string' ? paymentReference.trim().slice(0, 64) : '';

    org.distributions.unshift({
      id: `dist-${Date.now()}`,
      reference,
      distributionType: distributionType || undefined,
      itemName: String(itemName).trim(),
      category: String(category || distributionType || 'Soutien social / RSE').trim(),
      beneficiaryGroup: String(beneficiaryGroup).trim(),
      region: String(region || org.city).trim(),
      quantityDistributed: qty,
      unitLabel: String(unitLabel || 'unités').trim(),
      unitValueMga: Math.max(0, Number(unitValueMga || 0)),
      distributionDate: madagascarTodayISO(),
      status: 'Planifiée',
      responsibleEmployeeId: respEmp?.id,
      responsibleName: respEmp?.fullName,
      responsibleMatricule: respEmp?.matricule,
      projectId: prj?.id || act?.projectId,
      projectName: cleanProject,
      activityId: act?.id,
      activityCode: act?.code,
      mealIndicatorId: linkedInd?.id,
      mealIndicatorCode: linkedInd?.code,
      autoSyncMeal: Boolean(autoSyncMeal ?? Boolean(linkedInd)),
      fundingSourceId: linkedFund?.id,
      fundingSourceTitle: linkedFund ? `${linkedFund.reference} · ${linkedFund.title}` : undefined,
      paymentMethod: resolvedPayMethod,
      paymentReference: cleanPayRef || undefined,
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'entraide-service',
      action: 'Opération de don / distribution créée',
      resourceRef: `${reference} · ${qty} ${unitLabel || 'unités'} -> ${beneficiaryGroup}${cleanProject ? ` · ${cleanProject}` : ''}${act ? ` (${act.code})` : ''}`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/entraide/distributions/:id/status', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'entraide_social', 'approve', 'entraide');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { status, paymentMethod, paymentReference } = req.body ?? {};
  if (status !== 'Planifiée' && status !== 'En cours' && status !== 'Distribuée') {
    return res.status(400).json({ error: 'Statut de distribution invalide.' });
  }

  let found = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const dist = org.distributions.find((d) => d.id === id);
    if (!dist) return;
    found = true;

    const today = madagascarTodayISO();
    if (
      paymentMethod === 'Espèces' ||
      paymentMethod === 'MVola' ||
      paymentMethod === 'Orange Money' ||
      paymentMethod === 'Airtel Money' ||
      paymentMethod === 'Virement' ||
      paymentMethod === 'Nature'
    ) {
      dist.paymentMethod = paymentMethod;
    }
    if (typeof paymentReference === 'string' && paymentReference.trim()) {
      dist.paymentReference = paymentReference.trim().slice(0, 64);
    }

    dist.status = status;

    // Roll back the MEAL indicator increment when a distribution is moved back
    // out of the "Distribuée" state (mirrors training attendance rollback).
    if (status !== 'Distribuée' && dist.mealSynced && dist.mealIndicatorId) {
      const ind = org.mealIndicators.find((m) => m.id === dist.mealIndicatorId);
      if (ind) {
        ind.actualValue = Math.max(0, ind.actualValue - dist.quantityDistributed);
        ind.lastMeasuredAt = today;
      }
      dist.mealSynced = false;
    }

    if (status === 'Distribuée') {
      if (dist.autoSyncMeal && dist.mealIndicatorId && !dist.mealSynced) {
        const ind = org.mealIndicators.find((m) => m.id === dist.mealIndicatorId);
        if (ind && isCountUnit(ind.unit)) {
          ind.actualValue += dist.quantityDistributed;
          ind.lastMeasuredAt = today;
          dist.mealSynced = true;
        }
      }

      const totalVal = Math.round(dist.quantityDistributed * dist.unitValueMga);
      const shouldImputeFinance =
        !dist.linkedExpenseRef &&
        totalVal > 0 &&
        (Boolean(dist.fundingSourceId) ||
          dist.distributionType === 'Don cash (Transfert monétaire)' ||
          (dist.paymentMethod && dist.paymentMethod !== 'Nature'));

      if (shouldImputeFinance) {
        const expSeq = String(nextSequenceFromRefs((org.financeExpenses || []).map((e) => e.reference))).padStart(3, '0');
        const expRef = `DEP-2026-${expSeq}`;
        const expMethod: 'Virement' | 'MVola' | 'Orange Money' | 'Airtel Money' | 'Espèces' =
          dist.paymentMethod && dist.paymentMethod !== 'Nature' ? dist.paymentMethod : 'Espèces';
        const expPcg = EXPENSE_PCG_MAP['Activité terrain / MEAL'];

        org.financeExpenses!.unshift({
          id: `exp-dist-${Date.now()}`,
          reference: expRef,
          label: `${dist.distributionType || 'Don / Dotation'} — ${dist.itemName} (${dist.reference})`,
          category: 'Activité terrain / MEAL',
          pcgAccount: expPcg,
          amountMga: totalVal,
          beneficiary: dist.beneficiaryGroup,
          paymentMethod: expMethod,
          paymentReference: dist.paymentReference,
          expenseDate: today,
          fundingSourceId: dist.fundingSourceId,
          fundingSourceTitle: dist.fundingSourceTitle,
          projectName: dist.projectName,
          status: 'Payée',
          createdAt: today,
        });
        dist.linkedExpenseRef = expRef;

        appendAuditLog(org, {
          actorName: access.actorName,
          actorRole: access.actorRole,
          serviceName: 'finance-projects-service',
          action: `Don / Distribution imputé en Finance PCG ${expPcg}`,
          resourceRef: `${expRef} · ${dist.reference} · ${totalVal.toLocaleString('fr-FR')} Ar`,
        });
      }
    }

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'entraide-service',
      action: `Distribution mise à jour (${status})`,
      resourceRef: `${dist.reference} · ${dist.beneficiaryGroup}`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Distribution introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

// 18. Mobile Employé & Sécurité Endpoints (QR Pass Oubli Badge, Échange Collègues, Réunions, Notifications)
apiGatewayRouter.get('/mobile/my-qr-pass', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'rh_paie', 'read', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const matchedEmp = resolveMemberEmployee(ctx.org, ctx.realMember);
  if (!matchedEmp) {
    return res.status(403).json({
      error: 'Aucun dossier employé lié à ce compte. Contactez votre administrateur RH.',
    });
  }
  const today = madagascarTodayISO();
  const identifier = matchedEmp.matricule;
  const sig = computeDailyQrSignature(ctx.org.id, identifier, today);
  const qrPayload = `MHQR:${ctx.org.slug}:${identifier}:${sig}`;

  res.json({
    qrPayload,
    identifier,
    employeeId: matchedEmp.id,
    matricule: matchedEmp.matricule,
    fullName: matchedEmp.fullName,
    department: matchedEmp.department,
    jobTitle: matchedEmp.jobTitle,
    organizationName: ctx.org.name,
    structureType: ctx.org.structureType,
    validDate: today,
  });
});

apiGatewayRouter.post('/documents/peer-share', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  if (!ctx.org.enabledModules.includes('documents')) {
    return res.status(403).json({ error: `Module "documents" non activé pour l’espace ${ctx.org.name}.` });
  }
  const access = checkAccess(ctx, 'documents_sign', 'create', 'documents');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const role = ctx.org.roles.find((r) => r.id === ctx.effectiveMember.roleId) || ctx.org.roles[0];
  const { recipientMemberId, title, category, summaryContent, fileName, attachmentDataUrl } = req.body ?? {};
  if (!recipientMemberId || !title || !String(title).trim()) {
    return res.status(400).json({ error: 'Destinataire collègue et titre du document requis.' });
  }

  let errMsg: string | null = null;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const recipient = org.members.find(
      (candidate) => candidate.id === recipientMemberId && candidate.status === 'active'
    );
    if (
      !recipient ||
      (ctx.session.clientType === 'mobile' && !resolveMemberEmployee(org, recipient))
    ) {
      errMsg = 'Collègue destinataire introuvable.';
      return;
    }

    const seq = nextSequenceFromRefs(org.documents.map((d) => d.reference));
    const reference = `COL-DOC-2026-0${seq}`;
    const docId = `doc-peer-${Date.now()}`;
    const safeFileName =
      String(fileName || '').trim() ||
      `${String(title)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')}.html`;

    const matchedSenderEmp = resolveMemberEmployee(org, ctx.effectiveMember);

    org.documents.unshift({
      id: docId,
      reference,
      title: String(title).trim(),
      category: String(category || 'Échange Collègue').trim(),
      targetType: 'Interne',
      counterparty: `${ctx.effectiveMember.fullName} → ${recipient.fullName}`,
      summaryContent:
        String(summaryContent || '').trim() ||
        `Document partagé par ${ctx.effectiveMember.fullName} avec ${recipient.fullName}.`,
      fileName: safeFileName,
      status: 'En attente de visa',
      createdAt: madagascarTodayISO(),
      employeeId: matchedSenderEmp?.id,
      employeeMatricule: matchedSenderEmp?.matricule,
      employeeName: ctx.effectiveMember.fullName,
      isPeerExchange: true,
      senderMemberId: ctx.effectiveMember.id,
      senderName: ctx.effectiveMember.fullName,
      recipientMemberId: recipient.id,
      recipientName: recipient.fullName,
      peerNote: String(summaryContent || '').trim(),
      attachmentDataUrl:
        typeof attachmentDataUrl === 'string' && attachmentDataUrl.startsWith('data:')
          ? attachmentDataUrl.slice(0, 2_000_000)
          : undefined,
    });

    appendNotification(org, {
      title: `Document partagé par ${ctx.effectiveMember.fullName}`,
      body: `${String(title).trim()} (${reference}) envoyé dans votre espace Échange Collègues.`,
      category: 'document',
      recipientMemberId: recipient.id,
      recipientName: recipient.fullName,
      actionTarget: 'documents',
      resourceRef: reference,
    });

    appendAuditLog(org, {
      actorName: ctx.effectiveMember.fullName,
      actorRole: role?.name || 'Collaborateur',
      serviceName: 'docs-signature-service',
      action: 'Document échangé entre collègues',
      resourceRef: `${reference} · ${ctx.effectiveMember.fullName} -> ${recipient.fullName}`,
    });
  });

  if (errMsg) return res.status(404).json({ error: errMsg });
  res.status(201).json(serializeStateForContext(ctx, nextOrg));
});

apiGatewayRouter.patch('/documents/:id/peer-ack', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  if (!ctx.org.enabledModules.includes('documents')) {
    return res.status(403).json({ error: `Module "documents" non activé pour l’espace ${ctx.org.name}.` });
  }
  const access = checkAccess(ctx, 'documents_sign', 'create', 'documents');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  let found = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const doc = org.documents.find((d) => d.id === id);
    if (!doc || !doc.isPeerExchange || doc.recipientMemberId !== ctx.effectiveMember.id) return;
    found = true;
    doc.peerAcknowledgedAt = new Date().toISOString().replace('T', ' ').slice(0, 16);

    if (doc.senderMemberId) {
      appendNotification(org, {
        title: `Accusé de réception — ${ctx.effectiveMember.fullName}`,
        body: `Votre collègue a consulté et accusé réception de "${doc.title}" (${doc.reference}).`,
        category: 'document',
        recipientMemberId: doc.senderMemberId,
        recipientName: doc.senderName,
        actionTarget: 'documents',
        resourceRef: doc.reference,
      });
    }
  });

  if (!found) return res.status(404).json({ error: 'Document introuvable.' });
  res.json(serializeStateForContext(ctx, nextOrg));
});

apiGatewayRouter.post('/meetings', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'create', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const role = ctx.org.roles.find((r) => r.id === ctx.effectiveMember.roleId) || ctx.org.roles[0];
  const { title, category, date, startTime, endTime, mode, locationOrLink, agenda } = req.body ?? {};
  if (!title || !date) {
    return res.status(400).json({ error: 'Titre et date de réunion requis.' });
  }

  const validCats = ['Direction', 'Équipe RH', 'Terrain MEAL', 'Service Public', 'Point Client'] as const;
  const validModes = ['Présentiel', 'Visioconférence', 'Hybride'] as const;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const seq = String(nextSequenceFromRefs((org.meetings || []).map((m) => m.reference))).padStart(3, '0');
    const reference = `REU-2026-${seq}`;
    const resolvedCat = validCats.includes(category) ? category : 'Équipe RH';
    const resolvedMode = validModes.includes(mode) ? mode : 'Hybride';

    org.meetings!.unshift({
      id: `mtg-${Date.now()}`,
      reference,
      title: String(title).trim(),
      category: resolvedCat,
      date: String(date).slice(0, 10),
      startTime: String(startTime || '09:30').slice(0, 5),
      endTime: String(endTime || '10:30').slice(0, 5),
      mode: resolvedMode,
      locationOrLink: String(locationOrLink || 'Salle MisainaHUB / Lien Visio').trim(),
      organizerName: ctx.effectiveMember.fullName,
      organizerMemberId: ctx.effectiveMember.id,
      agenda: String(agenda || 'Point d’avancement et coordination équipe').trim(),
      status: 'Planifiée',
      rsvps: [
        {
          memberId: ctx.effectiveMember.id,
          memberName: ctx.effectiveMember.fullName,
          response: resolvedMode === 'Visioconférence' ? 'En ligne' : 'Présent',
          respondedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
        },
      ],
      createdAt: madagascarTodayISO(),
    });

    appendNotification(org, {
      title: `Convocation réunion : ${String(title).trim()}`,
      body: `Le ${String(date).slice(0, 10)} à ${String(startTime || '09:30').slice(0, 5)} (${resolvedMode}) · ${String(locationOrLink || 'Salle / Visio').trim()}.`,
      category: 'reunion',
      recipientMemberId: ctx.effectiveMember.id,
      actionTarget: 'meetings',
      resourceRef: reference,
    });

    appendAuditLog(org, {
      actorName: ctx.effectiveMember.fullName,
      actorRole: role?.name || 'Collaborateur',
      serviceName: 'auth-service',
      action: 'Réunion planifiée (Mobile & ERP)',
      resourceRef: `${reference} · ${String(title).trim()}`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/meetings/:id/rsvp', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const readAccess = checkAccess(ctx, 'projets_kanban', 'read', 'projects');
  if (!readAccess.allowed) return res.status(readAccess.statusCode).json({ error: readAccess.error });

  const { id } = req.params;
  const { response, status, pvSummary } = req.body ?? {};
  const existingMeeting = ctx.org.meetings?.find((meeting) => meeting.id === id);
  if (!existingMeeting) return res.status(404).json({ error: 'Réunion introuvable.' });
  const managementRequested = status !== undefined || pvSummary !== undefined;
  const manageAccess = checkAccess(ctx, 'projets_kanban', 'update', 'projects');
  if (
    managementRequested &&
    !manageAccess.allowed &&
    existingMeeting.organizerMemberId !== ctx.effectiveMember.id
  ) {
    return res.status(manageAccess.statusCode).json({ error: manageAccess.error });
  }
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const mtg = org.meetings!.find((m) => m.id === id);
    if (!mtg) return;
    found = true;

    if (response === 'Présent' || response === 'En ligne' || response === 'Excusé') {
      const existing = mtg.rsvps.find((r) => r.memberId === ctx.effectiveMember.id);
      const stamp = new Date().toISOString().replace('T', ' ').slice(0, 16);
      if (existing) {
        existing.response = response;
        existing.respondedAt = stamp;
      } else {
        mtg.rsvps.push({
          memberId: ctx.effectiveMember.id,
          memberName: ctx.effectiveMember.fullName,
          response,
          respondedAt: stamp,
        });
      }
    }

    const canManageMeeting =
      manageAccess.allowed || mtg.organizerMemberId === ctx.effectiveMember.id;
    if (
      canManageMeeting &&
      (status === 'Planifiée' || status === 'En cours' || status === 'Terminée')
    ) {
      mtg.status = status;
    }
    if (canManageMeeting && pvSummary !== undefined) {
      mtg.pvSummary = String(pvSummary).trim() || undefined;
    }
  });

  if (!found) return res.status(404).json({ error: 'Réunion introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.get('/notifications', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const all = ctx.org.notifications || [];
  const filtered = all.filter((notification) =>
    canViewNotification(notification, ctx.effectiveMember)
  );
  res.json({ notifications: filtered });
});

apiGatewayRouter.patch('/notifications/:id/read', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const { id } = req.params;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const notif = org.notifications!.find((n) => n.id === id);
    if (
      notif &&
      canViewNotification(notif, ctx.effectiveMember) &&
      !notif.readByMemberIds.includes(ctx.effectiveMember.id)
    ) {
      notif.readByMemberIds.push(ctx.effectiveMember.id);
    }
  });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/notifications/read-all', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    for (const notif of org.notifications!) {
      if (
        canViewNotification(notif, ctx.effectiveMember) &&
        !notif.readByMemberIds.includes(ctx.effectiveMember.id)
      ) {
        notif.readByMemberIds.push(ctx.effectiveMember.id);
      }
    }
  });
  res.json(serializeOrgState(nextOrg));
});

// 18. Deletions (RBAC delete permission) — previously the "Suppr." column was
// decorative and no DELETE route existed. Each resource is protected by the
// matching resource:delete permission.
apiGatewayRouter.delete('/hr/employees/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'rh_paie', 'delete', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  let removed = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const emp = org.employees.find((e) => e.id === id);
    if (!emp) return;
    org.employees = org.employees.filter((e) => e.id !== id);
    org.hrContracts = (org.hrContracts || []).filter((c) => c.employeeId !== id);
    org.leaves = org.leaves.filter((l) => l.employeeId !== id);
    const linkedMember = org.members.find((m) => m.employeeId === id);
    if (linkedMember) delete linkedMember.employeeId;
    removed = true;
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'hr-payroll-service',
      action: 'Dossier employé supprimé',
      resourceRef: `${emp.matricule} · ${emp.fullName}`,
    });
  });
  if (!removed) return res.status(404).json({ error: 'Employé introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.delete('/hr/leaves/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'conges', 'delete', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  let removed = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const before = org.leaves.length;
    org.leaves = org.leaves.filter((l) => l.id !== id);
    removed = org.leaves.length < before;
    if (removed) {
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'hr-payroll-service',
        action: 'Demande de congé supprimée',
        resourceRef: id,
      });
    }
  });
  if (!removed) return res.status(404).json({ error: 'Demande introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.delete('/sales/invoices/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'delete', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  let removed = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const inv = org.invoices.find((i) => i.id === id);
    if (!inv) return;
    if (inv.status !== 'cancelled') {
      removed = false;
      return;
    }
    org.invoices = org.invoices.filter((i) => i.id !== id);
    removed = true;
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'sales-crm-service',
      action: 'Facture annulée supprimée',
      resourceRef: inv.invoiceNumber,
    });
  });
  if (!removed) return res.status(404).json({ error: 'Facture introuvable ou non annulée.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.delete('/sales/quotes/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'delete', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  let removed = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const before = (org.quotes || []).length;
    org.quotes = (org.quotes || []).filter((q) => q.id !== id);
    removed = (org.quotes || []).length < before;
    if (removed) {
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'sales-crm-service',
        action: 'Devis supprimé',
        resourceRef: id,
      });
    }
  });
  if (!removed) return res.status(404).json({ error: 'Devis introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.delete('/sales/leads/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'crm', 'delete', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  let removed = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const before = org.leads.length;
    org.leads = org.leads.filter((l) => l.id !== id);
    removed = org.leads.length < before;
    if (removed) {
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'sales-crm-service',
        action: 'Prospect CRM supprimé',
        resourceRef: id,
      });
    }
  });
  if (!removed) return res.status(404).json({ error: 'Prospect introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.delete('/inventory/items/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'achats_stocks', 'delete', 'inventory');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  let removed = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const item = org.inventory.find((i) => i.id === id);
    if (!item) return;
    if (item.quantityOnHand > 0) return;
    org.inventory = org.inventory.filter((i) => i.id !== id);
    removed = true;
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'inventory-service',
      action: 'Article de stock supprimé',
      resourceRef: `${item.sku} · ${item.name}`,
    });
  });
  if (!removed) return res.status(404).json({ error: 'Article introuvable ou stock non nul.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.delete('/finance/contracts/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'finance_juridique', 'delete', 'finance');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  let removed = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const before = org.contracts.length;
    org.contracts = org.contracts.filter((c) => c.id !== id);
    removed = org.contracts.length < before;
    if (removed) {
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'finance-projects-service',
        action: 'Contrat juridique supprimé',
        resourceRef: id,
      });
    }
  });
  if (!removed) return res.status(404).json({ error: 'Contrat introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.delete('/projects/meal/projects/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'delete', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  let removed = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    if (!org.mealProjects!.some((p) => p.id === id)) return;
    org.mealProjects = org.mealProjects!.filter((p) => p.id !== id);
    org.mealActivities = (org.mealActivities || []).filter((a) => a.projectId !== id);
    org.tasks = org.tasks.filter((t) => t.projectId !== id);
    removed = true;
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: 'Projet MEAL supprimé',
      resourceRef: id,
    });
  });
  if (!removed) return res.status(404).json({ error: 'Projet MEAL introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.delete('/projects/meal/indicators/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'delete', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  let removed = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    if (!Array.isArray(org.mealIndicators)) org.mealIndicators = [];
    const before = org.mealIndicators.length;
    org.mealIndicators = org.mealIndicators.filter((i) => i.id !== id);
    removed = org.mealIndicators.length < before;
    if (removed) {
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'finance-projects-service',
        action: 'Indicateur MEAL supprimé',
        resourceRef: id,
      });
    }
  });
  if (!removed) return res.status(404).json({ error: 'Indicateur introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.delete('/projects/tasks/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'delete', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  let removed = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const before = org.tasks.length;
    org.tasks = org.tasks.filter((t) => t.id !== id);
    removed = org.tasks.length < before;
    if (removed) {
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'finance-projects-service',
        action: 'Activité Kanban supprimée',
        resourceRef: id,
      });
    }
  });
  if (!removed) return res.status(404).json({ error: 'Activité introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.delete('/documents/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'documents_sign', 'delete', 'documents');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  let removed = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const before = org.documents.length;
    org.documents = org.documents.filter((d) => d.id !== id);
    removed = org.documents.length < before;
    if (removed) {
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'docs-signature-service',
        action: 'Document supprimé',
        resourceRef: id,
      });
    }
  });
  if (!removed) return res.status(404).json({ error: 'Document introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.delete('/rbac/members/:id', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'permissions_admin', 'delete');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });
  const { id } = req.params;
  let removed = false;
  let ownerLocked = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const member = org.members.find((m) => m.id === id);
    if (!member) return;
    if (member.roleId === 'role-owner') {
      ownerLocked = true;
      return;
    }
    org.members = org.members.filter((m) => m.id !== id);
    removed = true;
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'auth-service',
      action: 'Membre supprimé',
      resourceRef: member.fullName,
    });
  });
  if (ownerLocked) return res.status(403).json({ error: 'Le compte propriétaire ne peut pas être supprimé.' });
  if (!removed) return res.status(404).json({ error: 'Membre introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint API introuvable.' });
});

import express from 'express';
import { calculateMadagascarPayroll } from '../shared/taxEngine.ts';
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
  DEFAULT_ATTENDANCE_RULE,
  ensureHrCollections,
  type ErpModuleKey,
  type ExpenseCategory,
  type FundingType,
  generateAutoSignatureSvg,
  hashPassword,
  type HrContractType,
  type InvoiceLineItem,
  type InvoiceRecord,
  isEmailAlreadyRegistered,
  type LegalContractKind,
  type LegalContractRecord,
  type OrganizationWorkspace,
  type OrgMemberRecord,
  type PermissionAction,
  type PermissionResource,
  recomputeAttendanceForDate,
  resolveSessionToken,
  revokeSessionToken,
  type SalesQuoteRecord,
  updateOrganization,
} from '../shared/store.ts';
import {
  askBigDataDatasetAnalyst,
  parseExcelBuffer,
  runAutonomousBigDataAgent,
} from '../shared/geminiAgent.ts';

export const apiGatewayRouter = express.Router();
apiGatewayRouter.use(express.json({ limit: '15mb' }));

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

  const { organization, member } = resolved;
  const realRole = organization.roles.find((r) => r.id === member.roleId);
  let effectiveMember = member;

  // Only an administrator with permissions_admin:update can test another member's RBAC view within their own org
  const impersonateId = req.header('x-impersonate-member-id');
  if (impersonateId && realRole?.permissions?.permissions_admin?.update) {
    const target = organization.members.find((m) => m.id === impersonateId);
    if (target) {
      effectiveMember = target;
    }
  }

  return { org: organization, realMember: member, effectiveMember };
}

function checkAccess(
  ctx: AuthenticatedContext,
  resource: PermissionResource,
  action: PermissionAction,
  requiredModule?: ErpModuleKey
): { allowed: boolean; statusCode: number; error?: string; actorName: string; actorRole: string } {
  const { org, effectiveMember } = ctx;
  const role = org.roles.find((r) => r.id === effectiveMember.roleId) || org.roles[0];
  const actorName = effectiveMember.fullName || 'Administrateur';
  const actorRole = role?.name || 'Administrateur';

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

function serializeOrgState(org: OrganizationWorkspace) {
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

  return {
    ...org,
    attendanceRule: org.attendanceRule || DEFAULT_ATTENDANCE_RULE,
    attendanceEvents: org.attendanceEvents || [],
    attendanceRecords: org.attendanceRecords || [],
    hrContracts: org.hrContracts || [],
    serviceAssets: org.serviceAssets || [],
    meetings: org.meetings || [],
    notifications: org.notifications || [],
    stockMovements: org.stockMovements || [],
    mealProjects: org.mealProjects || [],
    mealActivities: org.mealActivities || [],
    mealActivityReports: org.mealActivityReports || [],
    mealIndicators: org.mealIndicators || [],
    mealLogs: org.mealLogs || [],
    fundingSources: org.fundingSources || [],
    financeExpenses: org.financeExpenses || [],
    quotes: org.quotes || [],
    bigDataDatasets: org.bigDataDatasets || [],
    members: safeMembers,
    payrollByEmployee,
  };
}

// 1. Health & Microservices Mesh Status (public, zero tenant data)
apiGatewayRouter.get('/health', (_req, res) => {
  res.json({
    gateway: 'misainahub-api-gateway',
    platform: 'MisainaHUB',
    status: 'operational',
    uptimeSeconds: Math.round(process.uptime()),
    databaseEngine: 'PostgreSQL 16 Multi-Tenant (Docker Ready / Local Runtime Store)',
    services: [
      { id: 'auth-service', port: 4001, schema: 'auth_svc', status: 'healthy', responsibilities: 'Multi-Tenant Orgs, Sessions, RBAC & Audit Trail' },
      { id: 'hr-payroll-service', port: 4002, schema: 'hr_svc', status: 'healthy', responsibilities: 'RH, Congés, Paie CNaPS/OSTIE/IRSA' },
      { id: 'sales-crm-service', port: 4003, schema: 'sales_svc', status: 'healthy', responsibilities: 'CRM, Devis, Factures Ariary & Mobile Money' },
      { id: 'inventory-service', port: 4004, schema: 'inventory_svc', status: 'healthy', responsibilities: 'Achats, Fournisseurs, Stocks Multi-Entrepôts' },
      { id: 'finance-projects-service', port: 4005, schema: 'finance_svc', status: 'healthy', responsibilities: 'Comptabilité PCG 2005, Kanban, Juridique' },
      { id: 'bigdata-analytics-service', port: 4006, schema: 'bigdata_svc', status: 'healthy', responsibilities: 'Pipelines CDC, Lakehouse, Prévisions & Anomalies' },
      { id: 'docs-signature-service', port: 4007, schema: 'docs_svc', status: 'healthy', responsibilities: 'Échange Documents, Signature Auto Prénom & Tampon' },
      { id: 'entraide-service', port: 4008, schema: 'entraide_svc', status: 'healthy', responsibilities: 'Formations (liées Finance) & Distributions Entraide' },
    ],
  });
});

// 2. Authentication (Login, Session Check, Logout) & Private Organization Registration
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
    state: serializeOrgState(auth.organization),
  });
});

apiGatewayRouter.get('/auth/me', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  res.json({
    memberId: ctx.realMember.id,
    state: serializeOrgState(ctx.org),
  });
});

apiGatewayRouter.post('/auth/logout', (req, res) => {
  const token = extractBearerToken(req);
  revokeSessionToken(token);
  res.json({ ok: true });
});

apiGatewayRouter.post('/organizations', (req, res) => {
  const { companyName, ownerName, ownerEmail, ownerPassword, structureType, city, nif, enabledModules } =
    req.body ?? {};
  if (!companyName || !ownerName || !ownerEmail || !ownerPassword) {
    return res.status(400).json({ error: 'Nom d’entreprise, dirigeant, e-mail et mot de passe requis.' });
  }
  if (String(ownerPassword).length < 6) {
    return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
  }
  if (isEmailAlreadyRegistered(String(ownerEmail))) {
    return res.status(409).json({ error: 'Cet e-mail professionnel est déjà associé à un espace.' });
  }

  const validModules = Array.isArray(enabledModules)
    ? enabledModules.filter((m): m is ErpModuleKey => ALL_ERP_MODULES.includes(m as ErpModuleKey))
    : undefined;

  const created = createOrganizationWorkspace({
    companyName: String(companyName),
    ownerName: String(ownerName),
    ownerEmail: String(ownerEmail),
    ownerPassword: String(ownerPassword),
    structureType: structureType || 'PME',
    city: city || 'Antananarivo',
    nif,
    enabledModules: validModules,
  });
  res.status(201).json({
    token: created.token,
    memberId: created.member.id,
    state: serializeOrgState(created.organization),
  });
});

// 3. Isolated Authenticated Organization ERP State
apiGatewayRouter.get('/erp/state', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  res.json(serializeOrgState(ctx.org));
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

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    org.enabledModules = sanitized;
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
          askedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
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
  const access = checkAccess(ctx, 'bigdata_bi', 'create', 'bigdata');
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
      resourceRef: `${org.bigData.eventsProcessed24h} événements · ${org.bigData.dataVolumeMb} Mo`,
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

  const { fullName, email, password, roleId, department } = req.body ?? {};
  if (!fullName || !email || !roleId || !password) {
    return res.status(400).json({ error: 'Nom, e-mail, mot de passe et rôle requis.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Le mot de passe du collaborateur doit contenir au moins 6 caractères.' });
  }
  if (isEmailAlreadyRegistered(String(email))) {
    return res.status(409).json({ error: 'Cet e-mail est déjà utilisé.' });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    org.members.push({
      id: `mem-${Date.now()}`,
      fullName: String(fullName).trim(),
      email: String(email).trim().toLowerCase(),
      passwordHash: hashPassword(String(password)),
      roleId: String(roleId),
      department: String(department || 'Opérations').trim(),
      status: 'active',
      joinedAt: new Date().toISOString().slice(0, 10),
    });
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

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const member = org.members.find((m) => m.id === id);
    if (!member) return;
    if (roleId) member.roleId = String(roleId);
    if (status === 'active' || status === 'suspended' || status === 'invited') {
      member.status = status;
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
    const num = org.employees.length + 1;
    const matricule = `MH-${String(num).padStart(3, '0')}`;
    const empId = `emp-${Date.now()}`;
    const hireDate = String(startDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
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

    const ctrSeq = String((org.hrContracts?.length || 0) + 1).padStart(3, '0');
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
      updatedAt: new Date().toISOString().slice(0, 10),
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
  const canSubmit =
    Boolean(role?.permissions?.conges?.create) ||
    Boolean(role?.permissions?.rh_paie?.read) ||
    ctx.effectiveMember.status === 'active';
  if (!canSubmit) {
    return res.status(403).json({ error: 'Accès refusé pour soumettre une demande de congé.' });
  }

  const { employeeId, leaveType, startDate, endDate, daysCount, reason, interimName } = req.body ?? {};
  if (!leaveType || !startDate || !endDate) {
    return res.status(400).json({ error: 'Nature du congé, date de départ et date de reprise requises.' });
  }

  const cleanStart = String(startDate).slice(0, 10);
  const cleanEnd = String(endDate).slice(0, 10);
  const parsedDays = Math.max(1, Math.round(Number(daysCount || 1)));

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const matchedEmp =
      (employeeId ? org.employees.find((e) => e.id === employeeId) : undefined) ||
      org.employees.find(
        (e) => e.fullName.toLowerCase() === ctx.effectiveMember.fullName.toLowerCase()
      );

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
      daysCount: parsedDays,
      reason: String(reason || 'Demande soumise depuis MisainaHUB Mobile / RH').trim(),
      interimName: interimName ? String(interimName).trim() : undefined,
      status: 'pending',
      createdAt: new Date().toISOString().slice(0, 10),
    });

    appendNotification(org, {
      title: `Nouvelle demande de congé — ${empName}`,
      body: `${String(leaveType).trim()} (${parsedDays}j : du ${cleanStart} au ${cleanEnd}). En attente de validation RH.`,
      category: 'conge',
      actionTarget: 'hr',
      resourceRef: leaveId,
    });

    appendAuditLog(org, {
      actorName: ctx.effectiveMember.fullName,
      actorRole: role?.name || 'Collaborateur',
      serviceName: 'hr-payroll-service',
      action: 'Demande de congé soumise',
      resourceRef: `${empName} · ${String(leaveType).trim()} (${parsedDays}j)`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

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
      const targetMember = org.members.find(
        (m) => m.fullName.toLowerCase() === leave.employeeName.toLowerCase()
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
  res.json(serializeOrgState(nextOrg));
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
  const targetDate = String(date || new Date().toISOString().slice(0, 10)).slice(0, 10);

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
  const role = ctx.org.roles.find((r) => r.id === ctx.effectiveMember.roleId) || ctx.org.roles[0];
  const isSecurityRole =
    role?.id === 'role-security' ||
    /sécurité|securite|accueil|vigile/i.test(role?.name || '');
  const access = checkAccess(ctx, 'rh_paie', 'create', 'hr');
  if (!access.allowed && !(isSecurityRole && ctx.org.enabledModules.includes('hr'))) {
    return res.status(access.statusCode).json({ error: access.error });
  }

  const { employeeId, badgeOrMatricule, qrPayload, eventType, date, time, source } = req.body ?? {};
  const targetDate = String(date || new Date().toISOString().slice(0, 10)).slice(0, 10);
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

    const matchedMember = org.members.find(
      (m) => m.fullName.toLowerCase() === emp.fullName.toLowerCase()
    );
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

  const targetDate = String(req.body?.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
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
    emp.contractType = resolvedType;
    emp.status = 'active';

    const seq = String((org.hrContracts?.length || 0) + 1).padStart(3, '0');
    const reference = `CTR-2026-${seq}`;
    const today = new Date().toISOString().slice(0, 10);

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
      status:
        status === 'Période d’essai' || status === 'En passation' || status === 'Rupture / Clôturé'
          ? status
          : 'Actif',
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

    const today = new Date().toISOString().slice(0, 10);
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
      emp.status = 'inactive';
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
    const today = new Date().toISOString().slice(0, 10);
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

    const today = new Date().toISOString().slice(0, 10);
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

    const today = new Date().toISOString().slice(0, 10);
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
    const seq = 100 + org.documents.length + 1;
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
      createdAt: new Date().toISOString().slice(0, 10),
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

    const seq = 100 + org.documents.length + 1;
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
      createdAt: new Date().toISOString().slice(0, 10),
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
  const seq = 100 + org.documents.length + 1;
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
    createdAt: new Date().toISOString().slice(0, 10),
  });
  return { docId, docRef: ref };
}

apiGatewayRouter.post('/sales/invoices', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'create', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const {
    clientName,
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
    const seq = 100 + org.invoices.length + 1;
    const invoiceNumber = `FAC-2026-0${seq}`;
    const issuedAt = new Date().toISOString().slice(0, 10);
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
      clientName: String(clientName).trim(),
      clientNif: String(clientNif || '3000000000').trim(),
      discountPercent: discount > 0 ? discount : undefined,
      subtotalHtMga: netHt,
      tvaMga: tva,
      totalTtcMga: ttc,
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
    const seq = 100 + org.quotes!.length + 1;
    const quoteNumber = `DEV-2026-0${seq}`;
    const today = new Date().toISOString().slice(0, 10);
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

    const seq = 100 + org.invoices.length + 1;
    const invoiceNumber = `FAC-2026-0${seq}`;
    const issuedAt = new Date().toISOString().slice(0, 10);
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

  const today = new Date().toISOString().slice(0, 10);
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const seq = String(org.mealProjects!.length + 1).padStart(2, '0');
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
    const seq = String(existingForPrj.length + 1).padStart(2, '0');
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
  const today = new Date().toISOString().slice(0, 10);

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

    const seq = String(org.mealActivityReports!.length + 1).padStart(3, '0');
    const reference = `RAP-2026-${seq}`;
    const reached = Math.max(0, Math.round(Number(participantsReached || 0)));
    const delivered = Math.max(0, Number(unitsDelivered || 0));

    let linkedDocumentId: string | undefined;
    let linkedDocumentRef: string | undefined;

    if (sendToDocuments && org.enabledModules.includes('documents')) {
      const docSeq = 100 + org.documents.length + 1;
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

    org.mealActivityReports!.unshift({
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
    });

    if (autoSyncIndicator && ind) {
      const increment = delivered > 0 ? delivered : reached;
      if (increment > 0) {
        ind.actualValue += increment;
        ind.lastMeasuredAt = today;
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
      const docSeq = 100 + org.documents.length + 1;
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
        createdAt: new Date().toISOString().slice(0, 10),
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

  const today = new Date().toISOString().slice(0, 10);
  const validLevels = ['Impact', 'Effet (Outcome)', 'Produit (Output)', 'Activité'] as const;
  const validFreqs = ['Mensuelle', 'Trimestrielle', 'Semestrielle', 'Annuelle'] as const;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    if (!Array.isArray(org.mealIndicators)) org.mealIndicators = [];
    const prj = projectId ? org.mealProjects!.find((p) => p.id === projectId) : undefined;
    const resolvedProjectName = prj?.title || String(projectName).trim();

    const seq = String(org.mealIndicators.length + 1).padStart(2, '0');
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
    indicator.lastMeasuredAt = new Date().toISOString().slice(0, 10);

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

    const seq = String(org.mealLogs.length + 1).padStart(3, '0');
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
      recordedAt: new Date().toISOString().slice(0, 10),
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
  const seq = 100 + org.documents.length + 1;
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
    createdAt: new Date().toISOString().slice(0, 10),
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
    const seq = String(org.fundingSources!.length + 1).padStart(3, '0');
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
      startDate: startDate ? String(startDate) : new Date().toISOString().slice(0, 10),
      endDate: endDate ? String(endDate) : undefined,
      status: autoStatus,
      notes: notes ? String(notes).trim() : undefined,
      createdAt: new Date().toISOString().slice(0, 10),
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
    const seq = String(org.financeExpenses!.length + 1).padStart(3, '0');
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
      expenseDate: expenseDate ? String(expenseDate) : new Date().toISOString().slice(0, 10),
      fundingSourceId: linkedFund?.id,
      fundingSourceTitle: linkedFund ? `${linkedFund.reference} · ${linkedFund.title}` : undefined,
      projectName: resolvedProject,
      legalContractId: linkedContract?.id,
      legalContractRef: linkedContract ? linkedContract.reference || linkedContract.title : undefined,
      status: resolvedStatus,
      createdAt: new Date().toISOString().slice(0, 10),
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
    const seq = String(org.contracts.length + 1).padStart(3, '0');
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
      startDate: startDate ? String(startDate) : new Date().toISOString().slice(0, 10),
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
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'permissions_admin', 'update');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { plan } = req.body ?? {};
  if (plan !== 'gratuit' && plan !== 'pro' && plan !== 'premium') {
    return res.status(400).json({ error: 'Formule invalide.' });
  }
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    org.plan = plan;
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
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

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const emp = employeeId ? org.employees.find((e) => e.id === employeeId) : undefined;
    const ctr = hrContractId ? org.hrContracts!.find((c) => c.id === hrContractId) : undefined;
    const ast = serviceAssetId ? org.serviceAssets!.find((a) => a.id === serviceAssetId) : undefined;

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

    const seq = 100 + org.documents.length + 1;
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
      createdAt: new Date().toISOString().slice(0, 10),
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

// Any active member/employee in the org has the right to sign when Documents module is active
apiGatewayRouter.post('/documents/:id/sign', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  if (!ctx.org.enabledModules.includes('documents')) {
    return res.status(403).json({ error: `Module "documents" non activé pour l’espace ${ctx.org.name}.` });
  }
  const role = ctx.org.roles.find((r) => r.id === ctx.effectiveMember.roleId) || ctx.org.roles[0];
  const actorName = ctx.effectiveMember.fullName || 'Collaborateur';
  const actorRole = role?.name || 'Collaborateur';

  const { id } = req.params;
  const { firstName, fullName, includeStamp, stampImageUrl } = req.body ?? {};
  const signerFirst = String(firstName || '').trim() || actorName.split(' ')[0] || 'Signataire';
  const signerFull = String(fullName || '').trim() || actorName;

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

    const stampNow = new Date().toISOString().replace('T', ' ').slice(0, 19);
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
  const role = ctx.org.roles.find((r) => r.id === ctx.effectiveMember.roleId) || ctx.org.roles[0];
  const actorName = ctx.effectiveMember.fullName || 'Collaborateur';
  const actorRole = role?.name || 'Collaborateur';

  const { id } = req.params;
  const { firstName, fullName, employeeId } = req.body ?? {};

  let found = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const doc = org.documents.find((d) => d.id === id);
    if (!doc) return;
    found = true;

    const targetEmp = employeeId
      ? org.employees.find((e) => e.id === employeeId)
      : doc.employeeId
        ? org.employees.find((e) => e.id === doc.employeeId)
        : undefined;

    const resolvedFull =
      String(fullName || '').trim() || targetEmp?.fullName || doc.employeeName || actorName;
    const resolvedFirst =
      String(firstName || '').trim() || resolvedFull.split(' ')[0] || 'Employé';

    if (targetEmp && !doc.employeeId) {
      doc.employeeId = targetEmp.id;
      doc.employeeMatricule = targetEmp.matricule;
      doc.employeeName = targetEmp.fullName;
    }

    const svgPath = generateAutoSignatureSvg(resolvedFirst);
    const stampNow = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const hash = `MHUB-EMP-${Math.floor(10000000 + Math.random() * 89999999).toString(16).toUpperCase()}`;

    doc.requiresEmployeeSignature = true;
    doc.employeeSignedByFirstName = resolvedFirst;
    doc.employeeSignedByFullName = resolvedFull;
    doc.employeeSignedAt = stampNow;
    doc.employeeSignatureSvgPath = svgPath;
    doc.employeeVerificationHash = hash;
    doc.status = doc.signedAt ? 'Signé & Tamponné' : 'Signé par Employé (Attente Visa)';

    appendAuditLog(org, {
      actorName,
      actorRole,
      serviceName: 'docs-signature-service',
      action: 'Signature employé apposée (DocuSign)',
      resourceRef: `${doc.reference} · Employé: ${resolvedFull} (${hash})`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Document introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

// Any active employee can submit a filled administrative form/request into the document vault
apiGatewayRouter.post('/documents/admin-request', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  if (!ctx.org.enabledModules.includes('documents')) {
    return res.status(403).json({ error: `Module "documents" non activé pour l’espace ${ctx.org.name}.` });
  }
  const role = ctx.org.roles.find((r) => r.id === ctx.effectiveMember.roleId) || ctx.org.roles[0];
  const actorName = ctx.effectiveMember.fullName || 'Collaborateur';
  const actorRole = role?.name || 'Collaborateur';

  const { title, category, summaryContent, fileName, employeeId, signAsEmployee } = req.body ?? {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'Intitulé du document administratif requis.' });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const matchedEmp = employeeId
      ? org.employees.find((e) => e.id === employeeId)
      : org.employees.find((e) => e.fullName.toLowerCase() === actorName.toLowerCase());

    const resolvedName = matchedEmp?.fullName || actorName;
    const resolvedCounterparty = matchedEmp
      ? `${matchedEmp.fullName} (${matchedEmp.matricule})`
      : resolvedName;

    const seq = 100 + org.documents.length + 1;
    const reference = `ADM-RH-2026-0${seq}`;
    const docId = `doc-${Date.now()}`;
    const safeFileName =
      String(fileName || '').trim() ||
      `${String(title)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')}.html`;

    const shouldAutoEmpSign = Boolean(signAsEmployee);
    const firstName = resolvedName.split(' ')[0] || 'Employé';
    const stampNow = new Date().toISOString().replace('T', ' ').slice(0, 19);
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
      createdAt: new Date().toISOString().slice(0, 10),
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

  res.status(201).json(serializeOrgState(nextOrg));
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
      sessionDate: String(sessionDate || new Date().toISOString().slice(0, 10)),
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

    const today = new Date().toISOString().slice(0, 10);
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
      const seq = String(org.invoices.length + 1).padStart(3, '0');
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

    if (resolvedAttendance === 'Présent / Certifié' && trn.autoSyncMeal && trn.mealIndicatorId) {
      const ind = org.mealIndicators.find((m) => m.id === trn.mealIndicatorId);
      if (ind) {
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
      if (ind) {
        if (attendanceStatus === 'Présent / Certifié') {
          ind.actualValue += 1;
          ind.lastMeasuredAt = new Date().toISOString().slice(0, 10);
        } else if (prevStatus === 'Présent / Certifié') {
          ind.actualValue = Math.max(0, ind.actualValue - 1);
          ind.lastMeasuredAt = new Date().toISOString().slice(0, 10);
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
    const seq = String(org.distributions.length + 1).padStart(3, '0');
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
      distributionDate: new Date().toISOString().slice(0, 10),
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

    const today = new Date().toISOString().slice(0, 10);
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

    if (status === 'Distribuée') {
      if (dist.autoSyncMeal && dist.mealIndicatorId && !dist.mealSynced) {
        const ind = org.mealIndicators.find((m) => m.id === dist.mealIndicatorId);
        if (ind) {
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
        const expSeq = String(org.financeExpenses!.length + 1).padStart(3, '0');
        const expRef = `DEP-2026-${expSeq}`;
        const expMethod: 'Virement' | 'MVola' | 'Orange Money' | 'Airtel Money' | 'Espèces' =
          dist.paymentMethod && dist.paymentMethod !== 'Nature' ? dist.paymentMethod : 'Espèces';

        org.financeExpenses!.unshift({
          id: `exp-dist-${Date.now()}`,
          reference: expRef,
          label: `${dist.distributionType || 'Don / Dotation'} — ${dist.itemName} (${dist.reference})`,
          category: 'Activité terrain / MEAL',
          pcgAccount: EXPENSE_PCG_MAP['Activité terrain / MEAL'],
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
          action: 'Don / Distribution imputé en Finance PCG 623',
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

  const today = new Date().toISOString().slice(0, 10);
  const matchedEmp = ctx.org.employees.find(
    (e) => e.fullName.toLowerCase() === ctx.effectiveMember.fullName.toLowerCase()
  );
  const identifier = matchedEmp?.matricule || ctx.effectiveMember.fullName;
  const sig = computeDailyQrSignature(ctx.org.id, identifier, today);
  const qrPayload = `MHQR:${ctx.org.slug}:${identifier}:${sig}`;

  res.json({
    qrPayload,
    identifier,
    employeeId: matchedEmp?.id || null,
    matricule: matchedEmp?.matricule || 'SANS-MATRICULE',
    fullName: matchedEmp?.fullName || ctx.effectiveMember.fullName,
    department: matchedEmp?.department || ctx.effectiveMember.department,
    jobTitle: matchedEmp?.jobTitle || 'Collaborateur',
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

  const role = ctx.org.roles.find((r) => r.id === ctx.effectiveMember.roleId) || ctx.org.roles[0];
  const { recipientMemberId, title, category, summaryContent, fileName, attachmentDataUrl } = req.body ?? {};
  if (!recipientMemberId || !title || !String(title).trim()) {
    return res.status(400).json({ error: 'Destinataire collègue et titre du document requis.' });
  }

  let errMsg: string | null = null;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const recipient = org.members.find((m) => m.id === recipientMemberId);
    if (!recipient) {
      errMsg = 'Collègue destinataire introuvable.';
      return;
    }

    const seq = 100 + org.documents.length + 1;
    const reference = `COL-DOC-2026-0${seq}`;
    const docId = `doc-peer-${Date.now()}`;
    const safeFileName =
      String(fileName || '').trim() ||
      `${String(title)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')}.html`;

    const matchedSenderEmp = org.employees.find(
      (e) => e.fullName.toLowerCase() === ctx.effectiveMember.fullName.toLowerCase()
    );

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
      createdAt: new Date().toISOString().slice(0, 10),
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
  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/documents/:id/peer-ack', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;

  const { id } = req.params;
  let found = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const doc = org.documents.find((d) => d.id === id);
    if (!doc) return;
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
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/meetings', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const role = ctx.org.roles.find((r) => r.id === ctx.effectiveMember.roleId) || ctx.org.roles[0];
  const { title, category, date, startTime, endTime, mode, locationOrLink, agenda } = req.body ?? {};
  if (!title || !date) {
    return res.status(400).json({ error: 'Titre et date de réunion requis.' });
  }

  const validCats = ['Direction', 'Équipe RH', 'Terrain MEAL', 'Service Public', 'Point Client'] as const;
  const validModes = ['Présentiel', 'Visioconférence', 'Hybride'] as const;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    ensureHrCollections(org);
    const seq = String(org.meetings!.length + 1).padStart(3, '0');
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
      createdAt: new Date().toISOString().slice(0, 10),
    });

    appendNotification(org, {
      title: `Convocation réunion : ${String(title).trim()}`,
      body: `Le ${String(date).slice(0, 10)} à ${String(startTime || '09:30').slice(0, 5)} (${resolvedMode}) · ${String(locationOrLink || 'Salle / Visio').trim()}.`,
      category: 'reunion',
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

  const { id } = req.params;
  const { response, status, pvSummary } = req.body ?? {};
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

    if (status === 'Planifiée' || status === 'En cours' || status === 'Terminée') {
      mtg.status = status;
    }
    if (pvSummary !== undefined) {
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
  const filtered = all.filter(
    (n) => !n.recipientMemberId || n.recipientMemberId === ctx.effectiveMember.id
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
    if (notif && !notif.readByMemberIds.includes(ctx.effectiveMember.id)) {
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
        (!notif.recipientMemberId || notif.recipientMemberId === ctx.effectiveMember.id) &&
        !notif.readByMemberIds.includes(ctx.effectiveMember.id)
      ) {
        notif.readByMemberIds.push(ctx.effectiveMember.id);
      }
    }
  });
  res.json(serializeOrgState(nextOrg));
});

apiGatewayRouter.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint API introuvable.' });
});


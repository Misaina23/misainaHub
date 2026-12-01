import express from 'express';
import { calculateMadagascarPayroll } from '../shared/taxEngine.ts';
import {
  ALL_ERP_MODULES,
  appendAuditLog,
  authenticateMemberByEmail,
  computeBigDataReport,
  createFullPermissions,
  createOrganizationWorkspace,
  type ErpModuleKey,
  generateAutoSignatureSvg,
  hashPassword,
  isEmailAlreadyRegistered,
  type OrganizationWorkspace,
  type OrgMemberRecord,
  type PermissionAction,
  type PermissionResource,
  resolveSessionToken,
  revokeSessionToken,
  updateOrganization,
} from '../shared/store.ts';

export const apiGatewayRouter = express.Router();
apiGatewayRouter.use(express.json({ limit: '5mb' }));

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
    mealIndicators: org.mealIndicators || [],
    mealLogs: org.mealLogs || [],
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

// 8. HR Service — Add Employee
apiGatewayRouter.post('/hr/employees', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'rh_paie', 'create', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { fullName, department, jobTitle, contractType, grossSalaryMga, dependents } = req.body ?? {};
  if (!fullName || !department || !jobTitle) {
    return res.status(400).json({ error: 'Nom complet, département et poste requis.' });
  }
  const salary = Math.max(250_000, Number(grossSalaryMga || 800_000));
  const deps = Math.max(0, Number(dependents || 0));

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const num = org.employees.length + 1;
    const matricule = `MH-${String(num).padStart(3, '0')}`;
    org.employees.unshift({
      id: `emp-${Date.now()}`,
      matricule,
      fullName: String(fullName).trim(),
      department: String(department).trim(),
      jobTitle: String(jobTitle).trim(),
      contractType: contractType || 'CDI',
      grossSalaryMga: salary,
      dependents: deps,
      cnapsNumber: `CNAPS-MG-${Math.floor(10000 + Math.random() * 89999)}`,
      ostieNumber: `OSTIE-${Math.floor(10000 + Math.random() * 89999)}`,
      hireDate: new Date().toISOString().slice(0, 10),
      status: 'active',
    });
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'hr-payroll-service',
      action: 'Nouveau dossier employé créé',
      resourceRef: `${matricule} · ${fullName}`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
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

// 10. Sales & CRM Service — Create Ariary Invoice
apiGatewayRouter.post('/sales/invoices', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'create', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { clientName, clientNif, subtotalHtMga, paymentMethod } = req.body ?? {};
  const ht = Number(subtotalHtMga || 0);
  if (!clientName || !Number.isFinite(ht) || ht <= 0) {
    return res.status(400).json({ error: 'Client et montant HT requis.' });
  }
  const tva = Math.round(ht * 0.2);
  const ttc = ht + tva;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const seq = 100 + org.invoices.length + 1;
    const invoiceNumber = `FAC-2026-0${seq}`;
    const issuedAt = new Date().toISOString().slice(0, 10);
    const dueDate = new Date(Date.now() + 15 * 86400_000).toISOString().slice(0, 10);

    org.invoices.unshift({
      id: `inv-${Date.now()}`,
      invoiceNumber,
      clientName: String(clientName).trim(),
      clientNif: String(clientNif || '3000000000').trim(),
      subtotalHtMga: Math.round(ht),
      tvaMga: tva,
      totalTtcMga: ttc,
      paymentMethod: paymentMethod || 'MVola',
      paymentReference: 'EN ATTENTE',
      status: 'pending',
      issuedAt,
      dueAt: dueDate,
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'sales-crm-service',
      action: 'Facture Ariary émise',
      resourceRef: `${invoiceNumber} · ${clientName}`,
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

// 11. Sales Service — Record Payment
apiGatewayRouter.patch('/sales/invoices/:id/pay', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'ventes_factures', 'approve', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { paymentMethod } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const inv = org.invoices.find((i) => i.id === id);
    if (inv) {
      found = true;
      const method = paymentMethod || inv.paymentMethod;
      const prefix =
        method === 'MVola' ? 'MV' : method === 'Orange Money' ? 'OM' : method === 'Airtel Money' ? 'AM' : 'VIR';
      inv.paymentMethod = method;
      inv.status = 'paid';
      inv.paymentReference = `${prefix}-${Math.floor(1000000 + Math.random() * 8999999)}`;
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'sales-crm-service',
        action: `Paiement ${method} encaissé`,
        resourceRef: `${inv.invoiceNumber} · ${inv.paymentReference}`,
      });
    }
  });

  if (!found) return res.status(404).json({ error: 'Facture introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

// 12. CRM Service — Advance Lead Stage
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
    org.inventory.unshift({
      id: `inv-item-${Date.now()}`,
      sku: String(sku).toUpperCase().trim(),
      name: String(name).trim(),
      category: category || 'Matériel',
      warehouse: warehouse || 'Antananarivo - Analakely',
      quantityOnHand: Math.max(0, Number(quantityOnHand || 0)),
      reorderThreshold: Math.max(1, Number(reorderThreshold || 5)),
      unitPriceMga: Math.max(0, Number(unitPriceMga || 100_000)),
      supplierName: supplierName || 'Fournisseur Local',
    });
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'inventory-service',
      action: 'Article ajouté au catalogue',
      resourceRef: `${sku} · ${name}`,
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
    const item = org.inventory.find((i) => i.id === id);
    if (item) {
      found = true;
      item.quantityOnHand = Math.max(0, item.quantityOnHand + delta);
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
apiGatewayRouter.post('/projects/tasks', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'projets_kanban', 'create', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { projectName, title, assignee, priority, indicatorCode, logicalLevel } = req.body ?? {};
  if (!title) {
    return res.status(400).json({ error: 'Titre d’activité requis.' });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    org.tasks.unshift({
      id: `tsk-${Date.now()}`,
      projectName: String(projectName || 'Programme MEAL').trim(),
      title: String(title).trim(),
      assignee: String(assignee || access.actorName).trim(),
      priority: priority || 'Normale',
      columnStatus: 'todo',
      sprintLabel: 'Cycle MEAL',
      indicatorCode: indicatorCode ? String(indicatorCode).trim() : undefined,
      logicalLevel: logicalLevel ? String(logicalLevel).trim() : undefined,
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

  if (!title || !projectName) {
    return res.status(400).json({ error: 'Projet/programme et intitulé de l’indicateur requis.' });
  }

  const today = new Date().toISOString().slice(0, 10);
  const validLevels = ['Impact', 'Effet (Outcome)', 'Produit (Output)', 'Activité'] as const;
  const validFreqs = ['Mensuelle', 'Trimestrielle', 'Semestrielle', 'Annuelle'] as const;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    if (!Array.isArray(org.mealIndicators)) org.mealIndicators = [];
    const seq = String(org.mealIndicators.length + 1).padStart(2, '0');
    const indicatorCode = String(code || `IND-${seq}`).trim().toUpperCase();
    const baselineNum = Number.isFinite(Number(baselineValue)) ? Number(baselineValue) : 0;
    const targetNum = Number.isFinite(Number(targetValue)) ? Number(targetValue) : 100;
    const actualNum = Number.isFinite(Number(actualValue)) ? Number(actualValue) : baselineNum;

    org.mealIndicators.unshift({
      id: `meal-ind-${Date.now()}`,
      code: indicatorCode,
      projectName: String(projectName).trim(),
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

  const { projectName, logType, channel, summary, correctiveAction } = req.body ?? {};
  if (!summary || !projectName) {
    return res.status(400).json({ error: 'Projet et synthèse de redevabilité requis.' });
  }

  const validTypes = [
    'Retour bénéficiaire',
    'Leçon apprise',
    'Évaluation terrain',
    'Plainte / Correction',
  ] as const;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    if (!Array.isArray(org.mealLogs)) org.mealLogs = [];
    const seq = String(org.mealLogs.length + 1).padStart(3, '0');
    const reference = `MEAL-2026-${seq}`;

    org.mealLogs.unshift({
      id: `meal-log-${Date.now()}`,
      reference,
      projectName: String(projectName).trim(),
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
      resourceRef: `${reference} · ${String(projectName).trim()}`,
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

// 16. Documents Exchange, Auto First-Name Signature & Online Stamp (docs-signature-service)
apiGatewayRouter.post('/documents', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'documents_sign', 'create', 'documents');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { title, category, targetType, counterparty, summaryContent, fileName } = req.body ?? {};
  if (!title || !counterparty) {
    return res.status(400).json({ error: 'Titre du document et destinataire requis.' });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const seq = 100 + org.documents.length + 1;
    const prefix =
      targetType === 'Établissement public'
        ? 'EP-DOC'
        : targetType === 'Client'
          ? 'VISA-CLI'
          : 'INT-DOC';
    const reference = `${prefix}-2026-0${seq}`;
    const safeFileName =
      String(fileName || '').trim() ||
      `${String(title)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')}.html`;

    org.documents.unshift({
      id: `doc-${Date.now()}`,
      reference,
      title: String(title).trim(),
      category: String(category || 'Dossier Officiel').trim(),
      targetType:
        targetType === 'Établissement public' || targetType === 'Interne' ? targetType : 'Client',
      counterparty: String(counterparty).trim(),
      summaryContent:
        String(summaryContent || '').trim() ||
        `Document officiel émis par ${org.name} à l'attention de ${String(counterparty).trim()}.`,
      fileName: safeFileName,
      status: 'En attente de visa',
      createdAt: new Date().toISOString().slice(0, 10),
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'docs-signature-service',
      action: 'Document déposé pour visa/échange',
      resourceRef: `${reference} · ${counterparty}`,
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

apiGatewayRouter.post('/documents/:id/sign', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'documents_sign', 'approve', 'documents');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { firstName, fullName, includeStamp, stampImageUrl } = req.body ?? {};
  const signerFirst = String(firstName || '').trim() || access.actorName.split(' ')[0] || 'Signataire';
  const signerFull = String(fullName || '').trim() || access.actorName;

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

    doc.status = 'Signé & Tamponné';
    doc.signedByFirstName = signerFirst;
    doc.signedByFullName = signerFull;
    doc.signedAt = stampNow;
    doc.signatureSvgPath = svgPath;
    doc.stampApplied = Boolean(includeStamp ?? true);
    if (chosenStamp) {
      doc.stampImageUrl = chosenStamp;
    }
    doc.verificationHash = hash;

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'docs-signature-service',
      action: doc.stampApplied
        ? 'Document signé & tamponné en ligne'
        : 'Document signé en ligne',
      resourceRef: `${doc.reference} · Signataire: ${signerFirst} (${hash})`,
    });
  });

  if (!found) return res.status(404).json({ error: 'Document introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

// 17. Entraide Module — Free/Paid Trainings (Finance Linked) & Distributions (entraide-service)
apiGatewayRouter.post('/entraide/trainings', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'entraide_social', 'create', 'entraide');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { title, category, trainer, sessionDate, location, capacity, isPaid, feeMga } = req.body ?? {};
  if (!title) {
    return res.status(400).json({ error: 'Titre de formation requis.' });
  }

  const paidFlag = Boolean(isPaid);
  const fee = paidFlag ? Math.max(1000, Number(feeMga || 25_000)) : 0;

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    org.trainings.unshift({
      id: `trn-${Date.now()}`,
      title: String(title).trim(),
      category: String(category || 'Formation communautaire').trim(),
      trainer: String(trainer || access.actorName).trim(),
      sessionDate: String(sessionDate || new Date().toISOString().slice(0, 10)),
      location: String(location || org.city).trim(),
      capacity: Math.max(5, Number(capacity || 30)),
      isPaid: paidFlag,
      feeMga: fee,
      enrollments: [],
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'entraide-service',
      action: paidFlag ? 'Formation payante créée (liée Finance)' : 'Formation gratuite créée',
      resourceRef: `${title}${paidFlag ? ` · ${fee} Ar` : ' · Gratuit'}`,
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
  const { participantName, phone, paymentMethod } = req.body ?? {};
  if (!participantName) {
    return res.status(400).json({ error: 'Nom du participant requis.' });
  }

  let found = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const trn = org.trainings.find((t) => t.id === id);
    if (!trn) return;
    found = true;

    const today = new Date().toISOString().slice(0, 10);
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

      org.invoices.unshift({
        id: `ent-inv-${Date.now()}`,
        invoiceNumber: linkedInvoiceNumber,
        clientName: `Formation (${trn.title}) — ${String(participantName).trim()}`,
        clientNif: 'ENTRAIDE',
        subtotalHtMga: trn.feeMga,
        tvaMga: 0,
        totalTtcMga: trn.feeMga,
        paymentMethod: method,
        paymentReference: `${prefix}-ENT-${Math.floor(1000 + Math.random() * 8999)}`,
        status: 'paid',
        issuedAt: today,
        dueAt: today,
      });

      trn.enrollments.unshift({
        id: `enr-${Date.now()}`,
        participantName: String(participantName).trim(),
        phone: String(phone || '+261 34 00 000 00').trim(),
        enrolledAt: today,
        amountPaidMga: trn.feeMga,
        paymentMethod: method,
        linkedInvoiceNumber,
      });

      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'finance-projects-service',
        action: 'Recette formation Entraide enregistrée en Finance',
        resourceRef: `${linkedInvoiceNumber} · ${trn.feeMga} Ar (${method})`,
      });
    } else {
      trn.enrollments.unshift({
        id: `enr-${Date.now()}`,
        participantName: String(participantName).trim(),
        phone: String(phone || '+261 34 00 000 00').trim(),
        enrolledAt: today,
        amountPaidMga: 0,
        paymentMethod: 'Gratuit',
      });

      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'entraide-service',
        action: 'Inscription formation gratuite validée',
        resourceRef: `${participantName} · ${trn.title}`,
      });
    }
  });

  if (!found) return res.status(404).json({ error: 'Formation introuvable.' });
  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.post('/entraide/distributions', (req, res) => {
  const ctx = resolveAuthenticatedContext(req, res);
  if (!ctx) return;
  const access = checkAccess(ctx, 'entraide_social', 'create', 'entraide');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { itemName, category, beneficiaryGroup, region, quantityDistributed, unitLabel, unitValueMga } =
    req.body ?? {};
  if (!itemName || !beneficiaryGroup) {
    return res.status(400).json({ error: 'Article et bénéficiaire requis.' });
  }

  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const seq = String(org.distributions.length + 1).padStart(3, '0');
    const reference = `DIST-2026-${seq}`;
    const qty = Math.max(1, Number(quantityDistributed || 1));

    org.distributions.unshift({
      id: `dist-${Date.now()}`,
      reference,
      itemName: String(itemName).trim(),
      category: String(category || 'Soutien social').trim(),
      beneficiaryGroup: String(beneficiaryGroup).trim(),
      region: String(region || org.city).trim(),
      quantityDistributed: qty,
      unitLabel: String(unitLabel || 'unités').trim(),
      unitValueMga: Math.max(0, Number(unitValueMga || 0)),
      distributionDate: new Date().toISOString().slice(0, 10),
      status: 'Planifiée',
    });

    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'entraide-service',
      action: 'Opération de distribution créée',
      resourceRef: `${reference} · ${qty} ${unitLabel || 'unités'} -> ${beneficiaryGroup}`,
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
  const { status } = req.body ?? {};
  if (status !== 'Planifiée' && status !== 'En cours' && status !== 'Distribuée') {
    return res.status(400).json({ error: 'Statut de distribution invalide.' });
  }

  let found = false;
  const nextOrg = updateOrganization(ctx.org.id, (org) => {
    const dist = org.distributions.find((d) => d.id === id);
    if (!dist) return;
    found = true;
    dist.status = status;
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

apiGatewayRouter.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint API introuvable.' });
});


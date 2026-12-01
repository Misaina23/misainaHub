import express from 'express';
import { calculateMadagascarPayroll } from '../shared/taxEngine.ts';
import {
  ALL_ERP_MODULES,
  appendAuditLog,
  computeBigDataReport,
  createFullPermissions,
  createOrganizationWorkspace,
  type ErpModuleKey,
  getOrganizationById,
  getStore,
  type OrganizationWorkspace,
  type PermissionAction,
  type PermissionResource,
  updateOrganization,
} from '../shared/store.ts';

export const apiGatewayRouter = express.Router();
apiGatewayRouter.use(express.json());

function resolveOrgId(req: express.Request): string {
  const headerOrg = req.header('x-organization-id');
  const queryOrg = typeof req.query.orgId === 'string' ? req.query.orgId : undefined;
  return headerOrg || queryOrg || getStore().organizations[0].id;
}

function resolveMemberContext(org: OrganizationWorkspace, req: express.Request) {
  const memberId = req.header('x-member-id') || req.body?.actorMemberId;
  const member = org.members.find((m) => m.id === memberId) || org.members[0];
  const role = org.roles.find((r) => r.id === member?.roleId) || org.roles[0];
  return { member, role };
}

function checkAccess(
  org: OrganizationWorkspace,
  req: express.Request,
  resource: PermissionResource,
  action: PermissionAction,
  requiredModule?: ErpModuleKey
): { allowed: boolean; statusCode: number; error?: string; actorName: string; actorRole: string } {
  const { member, role } = resolveMemberContext(org, req);
  const actorName = member?.fullName || 'Administrateur';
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

  return {
    ...org,
    payrollByEmployee,
  };
}

// 1. Health & Microservices Mesh Status (6 services)
apiGatewayRouter.get('/health', (_req, res) => {
  res.json({
    gateway: 'misainahub-api-gateway',
    developer: 'DevMisaina (DM)',
    status: 'operational',
    uptimeSeconds: Math.round(process.uptime()),
    databaseEngine: 'PostgreSQL 16 Multi-Tenant (Docker Ready / Local Runtime Store)',
    services: [
      { id: 'auth-service', port: 4001, schema: 'auth_svc', status: 'healthy', responsibilities: 'Multi-Tenant Orgs, JWT, RBAC & Audit Trail' },
      { id: 'hr-payroll-service', port: 4002, schema: 'hr_svc', status: 'healthy', responsibilities: 'RH, Congés, Paie CNaPS/OSTIE/IRSA' },
      { id: 'sales-crm-service', port: 4003, schema: 'sales_svc', status: 'healthy', responsibilities: 'CRM, Devis, Factures Ariary & Mobile Money' },
      { id: 'inventory-service', port: 4004, schema: 'inventory_svc', status: 'healthy', responsibilities: 'Achats, Fournisseurs, Stocks Multi-Entrepôts' },
      { id: 'finance-projects-service', port: 4005, schema: 'finance_svc', status: 'healthy', responsibilities: 'Comptabilité PCG 2005, Kanban, Juridique' },
      { id: 'bigdata-analytics-service', port: 4006, schema: 'bigdata_svc', status: 'healthy', responsibilities: 'Pipelines CDC, Lakehouse, Prévisions & Anomalies' },
    ],
  });
});

// 2. Multi-Tenant Organizations Directory & Modular Registration
apiGatewayRouter.get('/organizations', (_req, res) => {
  const store = getStore();
  res.json(
    store.organizations.map((o) => ({
      id: o.id,
      name: o.name,
      structureType: o.structureType,
      city: o.city,
      nif: o.nif,
      plan: o.plan,
      enabledModules: o.enabledModules,
      membersCount: o.members.length,
      employeesCount: o.employees.length,
      members: o.members.map((m) => {
        const role = o.roles.find((r) => r.id === m.roleId);
        return {
          id: m.id,
          fullName: m.fullName,
          email: m.email,
          roleId: m.roleId,
          roleName: role?.name || 'Membre',
          status: m.status,
        };
      }),
    }))
  );
});

apiGatewayRouter.post('/organizations', (req, res) => {
  const { companyName, ownerName, ownerEmail, structureType, city, nif, enabledModules } = req.body ?? {};
  if (!companyName || !ownerName || !ownerEmail) {
    return res.status(400).json({ error: 'Nom d’entreprise, dirigeant et e-mail requis.' });
  }
  const validModules = Array.isArray(enabledModules)
    ? enabledModules.filter((m): m is ErpModuleKey => ALL_ERP_MODULES.includes(m as ErpModuleKey))
    : undefined;

  const created = createOrganizationWorkspace({
    companyName: String(companyName),
    ownerName: String(ownerName),
    ownerEmail: String(ownerEmail),
    structureType: structureType || 'PME',
    city: city || 'Antananarivo',
    nif,
    enabledModules: validModules,
  });
  res.status(201).json(serializeOrgState(created));
});

// 3. Isolated Organization ERP State
apiGatewayRouter.get('/erp/state', (req, res) => {
  const orgId = resolveOrgId(req);
  const org = getOrganizationById(orgId);
  res.json(serializeOrgState(org));
});

// 4. Organization Active Modules Management
apiGatewayRouter.patch('/organization/modules', (req, res) => {
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'permissions_admin', 'update');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { enabledModules } = req.body ?? {};
  if (!Array.isArray(enabledModules)) {
    return res.status(400).json({ error: 'Liste de modules invalide.' });
  }
  const sanitized = enabledModules.filter((m): m is ErpModuleKey =>
    ALL_ERP_MODULES.includes(m as ErpModuleKey)
  );

  const nextOrg = updateOrganization(orgId, (org) => {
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
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'bigdata_bi', 'read', 'bigdata');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const nextOrg = updateOrganization(orgId, (org) => {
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
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'permissions_admin', 'update');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { roleId, resource, action, enabled } = req.body ?? {};
  const nextOrg = updateOrganization(orgId, (org) => {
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
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'permissions_admin', 'create');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { name, description } = req.body ?? {};
  if (!name) return res.status(400).json({ error: 'Nom du rôle requis.' });

  const nextOrg = updateOrganization(orgId, (org) => {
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
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'permissions_admin', 'create');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { fullName, email, roleId, department } = req.body ?? {};
  if (!fullName || !email || !roleId) {
    return res.status(400).json({ error: 'Nom, e-mail et rôle requis.' });
  }

  const nextOrg = updateOrganization(orgId, (org) => {
    org.members.push({
      id: `mem-${Date.now()}`,
      fullName: String(fullName).trim(),
      email: String(email).trim(),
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
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'permissions_admin', 'update');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { roleId, status } = req.body ?? {};

  const nextOrg = updateOrganization(orgId, (org) => {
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
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'rh_paie', 'create', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { fullName, department, jobTitle, contractType, grossSalaryMga, dependents } = req.body ?? {};
  if (!fullName || !department || !jobTitle) {
    return res.status(400).json({ error: 'Nom complet, département et poste requis.' });
  }
  const salary = Math.max(250_000, Number(grossSalaryMga || 800_000));
  const deps = Math.max(0, Number(dependents || 0));

  const nextOrg = updateOrganization(orgId, (org) => {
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
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'conges', 'approve', 'hr');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { status } = req.body ?? {};
  if (status !== 'approved' && status !== 'rejected') {
    return res.status(400).json({ error: 'Statut de congé invalide.' });
  }

  let found = false;
  const nextOrg = updateOrganization(orgId, (org) => {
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
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'ventes_factures', 'create', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { clientName, clientNif, subtotalHtMga, paymentMethod } = req.body ?? {};
  const ht = Number(subtotalHtMga || 0);
  if (!clientName || !Number.isFinite(ht) || ht <= 0) {
    return res.status(400).json({ error: 'Client et montant HT requis.' });
  }
  const tva = Math.round(ht * 0.2);
  const ttc = ht + tva;

  const nextOrg = updateOrganization(orgId, (org) => {
    const seq = 151 + org.invoices.length;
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
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'ventes_factures', 'approve', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { paymentMethod } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(orgId, (org) => {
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
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'crm', 'update', 'sales');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { stage } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(orgId, (org) => {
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
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'achats_stocks', 'create', 'inventory');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { sku, name, category, warehouse, quantityOnHand, reorderThreshold, unitPriceMga, supplierName } =
    req.body ?? {};
  if (!sku || !name) {
    return res.status(400).json({ error: 'SKU et désignation requis.' });
  }

  const nextOrg = updateOrganization(orgId, (org) => {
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
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'achats_stocks', 'update', 'inventory');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const delta = Number(req.body?.quantity ?? 10);
  let found = false;

  const nextOrg = updateOrganization(orgId, (org) => {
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

// 14. Projects & Kanban Service
apiGatewayRouter.post('/projects/tasks', (req, res) => {
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'projets_kanban', 'create', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { projectName, title, assignee, priority } = req.body ?? {};
  if (!title) {
    return res.status(400).json({ error: 'Titre de tâche requis.' });
  }

  const nextOrg = updateOrganization(orgId, (org) => {
    org.tasks.unshift({
      id: `tsk-${Date.now()}`,
      projectName: projectName || 'Opérations MisainaHUB',
      title: String(title).trim(),
      assignee: assignee || access.actorName,
      priority: priority || 'Normale',
      columnStatus: 'todo',
      sprintLabel: 'Sprint 14',
      dueDate: new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10),
    });
    appendAuditLog(org, {
      actorName: access.actorName,
      actorRole: access.actorRole,
      serviceName: 'finance-projects-service',
      action: 'Tâche Kanban créée',
      resourceRef: String(title).trim(),
    });
  });

  res.status(201).json(serializeOrgState(nextOrg));
});

apiGatewayRouter.patch('/projects/tasks/:id', (req, res) => {
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'projets_kanban', 'update', 'projects');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { id } = req.params;
  const { columnStatus } = req.body ?? {};
  let found = false;

  const nextOrg = updateOrganization(orgId, (org) => {
    const task = org.tasks.find((t) => t.id === id);
    if (task && columnStatus) {
      found = true;
      task.columnStatus = columnStatus;
      appendAuditLog(org, {
        actorName: access.actorName,
        actorRole: access.actorRole,
        serviceName: 'finance-projects-service',
        action: 'Statut Kanban modifié',
        resourceRef: `${task.title} -> ${columnStatus}`,
      });
    }
  });

  if (!found) return res.status(404).json({ error: 'Tâche introuvable.' });
  res.json(serializeOrgState(nextOrg));
});

// 15. Organization Plan Switcher
apiGatewayRouter.patch('/organization/plan', (req, res) => {
  const orgId = resolveOrgId(req);
  const currentOrg = getOrganizationById(orgId);
  const access = checkAccess(currentOrg, req, 'permissions_admin', 'update');
  if (!access.allowed) return res.status(access.statusCode).json({ error: access.error });

  const { plan } = req.body ?? {};
  if (plan !== 'gratuit' && plan !== 'pro' && plan !== 'premium') {
    return res.status(400).json({ error: 'Formule invalide.' });
  }
  const nextOrg = updateOrganization(orgId, (org) => {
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

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Briefcase,
  Building2,
  CheckCircle2,
  Container,
  CreditCard,
  Database,
  FileCheck2,
  FileText,
  FolderKanban,
  HeartHandshake,
  Info,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Moon,
  Package,
  Plus,
  RefreshCw,
  Scale,
  Server,
  ShieldCheck,
  Sun,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { DevMisainaLogo, MhubLogo } from './BrandLogos';
import { DocumentsSignatureModule } from './DocumentsSignatureModule';
import { EntraideModule } from './EntraideModule';
import { computeIndicatorProgress, ProjectsMealModule } from './ProjectsMealModule';
import { SELECTABLE_ERP_MODULES } from '../data/modules';
import type {
  EmployeePayrollEntry,
  ErpModuleKey,
  ErpStatePayload,
  HealthPayload,
  PermissionAction,
  PermissionResource,
} from '../types/erp';
import { formatCompactMga, formatMga } from '../utils/madagascarTax';

export type WorkspaceSection =
  | 'dashboard'
  | 'hr'
  | 'sales'
  | 'inventory'
  | 'projects'
  | 'finance'
  | 'bigdata'
  | 'documents'
  | 'entraide'
  | 'permissions'
  | 'architecture';

interface ErpWorkspaceProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onExitErp: () => void;
  onLogout: () => void;
  activeSection: WorkspaceSection;
  onChangeSection: (section: WorkspaceSection) => void;
  erpState: ErpStatePayload | null;
  realMemberId: string;
  activeMemberId: string;
  onChangeMemberId: (memberId: string) => void;
  healthState: HealthPayload | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onApiMutate: (url: string, method: 'POST' | 'PATCH', body: Record<string, unknown>) => Promise<void>;
}

const RESOURCE_LABELS: Array<{
  id: PermissionResource;
  label: string;
  moduleKey?: ErpModuleKey;
}> = [
  { id: 'rh_paie', label: 'RH & Paie IRSA', moduleKey: 'hr' },
  { id: 'conges', label: 'Congés & Absences', moduleKey: 'hr' },
  { id: 'ventes_factures', label: 'Facturation Ariary', moduleKey: 'sales' },
  { id: 'crm', label: 'CRM & Prospects', moduleKey: 'sales' },
  { id: 'achats_stocks', label: 'Achats & Stocks', moduleKey: 'inventory' },
  { id: 'projets_kanban', label: 'Projets Kanban', moduleKey: 'projects' },
  { id: 'finance_juridique', label: 'Finance & Juridique', moduleKey: 'finance' },
  { id: 'bigdata_bi', label: 'Big Data & Prévisions BI', moduleKey: 'bigdata' },
  { id: 'documents_sign', label: 'Documents, Signature & Tampon', moduleKey: 'documents' },
  { id: 'entraide_social', label: 'Entraide (Formations & Dons)', moduleKey: 'entraide' },
  { id: 'permissions_admin', label: 'Équipe & Permissions' },
];

const ACTION_LABELS: Array<{ id: PermissionAction; label: string }> = [
  { id: 'read', label: 'Lecture' },
  { id: 'create', label: 'Création' },
  { id: 'update', label: 'Modif.' },
  { id: 'delete', label: 'Suppr.' },
  { id: 'approve', label: 'Approb.' },
];

const NAV_ITEMS: Array<{
  id: WorkspaceSection;
  label: string;
  icon: React.FC<{ className?: string }>;
  resource?: PermissionResource;
  moduleKey?: ErpModuleKey;
}> = [
  { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'hr', label: 'RH & Paie IRSA', icon: Users, resource: 'rh_paie', moduleKey: 'hr' },
  { id: 'sales', label: 'Ventes & Ariary', icon: CreditCard, resource: 'ventes_factures', moduleKey: 'sales' },
  { id: 'inventory', label: 'Achats & Stocks', icon: Package, resource: 'achats_stocks', moduleKey: 'inventory' },
  { id: 'projects', label: 'Projets Kanban', icon: FolderKanban, resource: 'projets_kanban', moduleKey: 'projects' },
  { id: 'finance', label: 'Finance & Audit', icon: Scale, resource: 'finance_juridique', moduleKey: 'finance' },
  { id: 'documents', label: 'Documents & Signature', icon: FileCheck2, resource: 'documents_sign', moduleKey: 'documents' },
  { id: 'entraide', label: 'Entraide & Formations', icon: HeartHandshake, resource: 'entraide_social', moduleKey: 'entraide' },
  { id: 'bigdata', label: 'Big Data & BI', icon: Activity, resource: 'bigdata_bi', moduleKey: 'bigdata' },
  { id: 'permissions', label: 'Équipe & Permissions', icon: KeyRound, resource: 'permissions_admin' },
  { id: 'architecture', label: 'Docker & Services', icon: Container },
];

export const ErpWorkspace: React.FC<ErpWorkspaceProps> = ({
  theme,
  onToggleTheme,
  onExitErp,
  onLogout,
  activeSection,
  onChangeSection,
  erpState,
  realMemberId,
  activeMemberId,
  onChangeMemberId,
  healthState,
  loading,
  error,
  onRefresh,
  onApiMutate,
}) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [selectedPayslip, setSelectedPayslip] = useState<EmployeePayrollEntry | null>(null);

  // RBAC state inside Permissions view
  const [selectedRoleId, setSelectedRoleId] = useState<string>('role-hr');
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteDept, setInviteDept] = useState('Opérations');
  const [inviteRoleId, setInviteRoleId] = useState('role-sales');

  // Module forms state
  const [showEmpForm, setShowEmpForm] = useState(false);
  const [empName, setEmpName] = useState('');
  const [empDept, setEmpDept] = useState('Ventes & CRM');
  const [empTitle, setEmpTitle] = useState('');
  const [empGross, setEmpGross] = useState('1200000');
  const [empDeps, setEmpDeps] = useState('1');

  const [showInvForm, setShowInvForm] = useState(false);
  const [invClient, setInvClient] = useState('');
  const [invNif, setInvNif] = useState('3001928400');
  const [invAmountHt, setInvAmountHt] = useState('1500000');
  const [invMethod, setInvMethod] = useState<'MVola' | 'Orange Money' | 'Airtel Money' | 'Virement'>('MVola');

  const [warehouseFilter, setWarehouseFilter] = useState<string>('ALL');
  const [showSkuForm, setShowSkuForm] = useState(false);
  const [skuCode, setSkuCode] = useState('');
  const [skuName, setSkuName] = useState('');
  const [skuQty, setSkuQty] = useState('15');
  const [skuPrice, setSkuPrice] = useState('350000');

  const realMember = useMemo(() => {
    if (!erpState) return null;
    return erpState.members.find((m) => m.id === realMemberId) || erpState.members[0] || null;
  }, [erpState, realMemberId]);

  const realRole = useMemo(() => {
    if (!erpState || !realMember) return null;
    return erpState.roles.find((r) => r.id === realMember.roleId) || erpState.roles[0] || null;
  }, [erpState, realMember]);

  const canImpersonate = Boolean(realRole?.permissions?.permissions_admin?.update);

  const activeMember = useMemo(() => {
    if (!erpState) return null;
    if (canImpersonate) {
      return erpState.members.find((m) => m.id === activeMemberId) || realMember || null;
    }
    return realMember || null;
  }, [erpState, activeMemberId, canImpersonate, realMember]);

  const activeRole = useMemo(() => {
    if (!erpState || !activeMember) return null;
    return erpState.roles.find((r) => r.id === activeMember.roleId) || erpState.roles[0] || null;
  }, [erpState, activeMember]);

  const can = (resource: PermissionResource, action: PermissionAction): boolean => {
    if (!activeRole) return false;
    return Boolean(activeRole.permissions?.[resource]?.[action]);
  };

  const enabledModules = useMemo<ErpModuleKey[]>(
    () =>
      erpState?.enabledModules || [
        'hr',
        'sales',
        'inventory',
        'projects',
        'finance',
        'bigdata',
        'documents',
        'entraide',
      ],
    [erpState]
  );

  const hasModule = (moduleKey: ErpModuleKey): boolean => enabledModules.includes(moduleKey);

  const visibleNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => !item.moduleKey || enabledModules.includes(item.moduleKey)),
    [enabledModules]
  );

  const toggleWorkspaceModule = async (moduleKey: ErpModuleKey) => {
    const nextModules = enabledModules.includes(moduleKey)
      ? enabledModules.filter((m) => m !== moduleKey)
      : [...enabledModules, moduleKey];
    await runAction(`toggle-mod-${moduleKey}`, '/api/v1/organization/modules', 'PATCH', {
      enabledModules: nextModules,
    });
  };

  const metrics = useMemo(() => {
    if (!erpState) {
      return { paidRevenue: 0, pendingRevenue: 0, netPayrollTotal: 0, stockValue: 0, lowStockCount: 0 };
    }
    const paidRevenue = erpState.invoices
      .filter((i) => i.status === 'paid')
      .reduce((acc, i) => acc + i.totalTtcMga, 0);
    const pendingRevenue = erpState.invoices
      .filter((i) => i.status !== 'paid')
      .reduce((acc, i) => acc + i.totalTtcMga, 0);
    const netPayrollTotal = erpState.payrollByEmployee.reduce(
      (acc, p) => acc + p.breakdown.netPayableMga,
      0
    );
    const stockValue = erpState.inventory.reduce(
      (acc, item) => acc + item.quantityOnHand * item.unitPriceMga,
      0
    );
    const lowStockCount = erpState.inventory.filter(
      (item) => item.quantityOnHand <= item.reorderThreshold
    ).length;

    return { paidRevenue, pendingRevenue, netPayrollTotal, stockValue, lowStockCount };
  }, [erpState]);

  const runAction = async (
    key: string,
    url: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>
  ) => {
    setBusyAction(key);
    try {
      await onApiMutate(url, method, body);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empName.trim() || !empTitle.trim()) return;
    await runAction('add-emp', '/api/v1/hr/employees', 'POST', {
      fullName: empName,
      department: empDept,
      jobTitle: empTitle,
      contractType: 'CDI',
      grossSalaryMga: Number(empGross),
      dependents: Number(empDeps),
    });
    setEmpName('');
    setEmpTitle('');
    setShowEmpForm(false);
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invClient.trim()) return;
    await runAction('add-inv', '/api/v1/sales/invoices', 'POST', {
      clientName: invClient,
      clientNif: invNif,
      subtotalHtMga: Number(invAmountHt),
      paymentMethod: invMethod,
    });
    setInvClient('');
    setShowInvForm(false);
  };

  const handleCreateSku = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skuCode.trim() || !skuName.trim()) return;
    await runAction('add-sku', '/api/v1/inventory/items', 'POST', {
      sku: skuCode,
      name: skuName,
      category: 'Équipement',
      warehouse: 'Antananarivo - Analakely',
      quantityOnHand: Number(skuQty),
      reorderThreshold: 5,
      unitPriceMga: Number(skuPrice),
      supplierName: 'Fournisseur Mada',
    });
    setSkuCode('');
    setSkuName('');
    setShowSkuForm(false);
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    await runAction('add-role', '/api/v1/rbac/roles', 'POST', {
      name: newRoleName.trim(),
      description: newRoleDesc.trim() || 'Rôle personnalisé',
    });
    setNewRoleName('');
    setNewRoleDesc('');
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim() || invitePassword.length < 6) return;
    await runAction('add-member', '/api/v1/rbac/members', 'POST', {
      fullName: inviteName.trim(),
      email: inviteEmail.trim(),
      password: invitePassword,
      department: inviteDept.trim(),
      roleId: inviteRoleId,
    });
    setInviteName('');
    setInviteEmail('');
    setInvitePassword('');
  };

  const inspectedRole =
    erpState?.roles.find((r) => r.id === selectedRoleId) || erpState?.roles[0] || null;

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between bg-[#fcf7e8] dark:bg-[#0f0a07] border-r border-[#e9e2d4] dark:border-white/10 p-4 overflow-y-auto">
      <div className="space-y-5">
        <div className="flex items-center justify-between px-1">
          <MhubLogo size={30} />
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-[#706052]"
            aria-label="Fermer le menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Isolated Organization Space Card */}
        <div className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#124c2a] dark:text-[#4da46b] inline-flex items-center gap-1">
              <Building2 className="w-3 h-3" /> Espace privé
            </span>
            <span className="font-mono text-[10px] uppercase font-semibold text-[#706052] dark:text-[#ada393]">
              {erpState?.plan || 'premium'}
            </span>
          </div>
          <div className="text-xs font-bold truncate">
            {erpState?.name || 'Mon espace'}
          </div>
          <div className="font-mono text-[11px] text-[#706052] dark:text-[#ada393] truncate">
            {erpState?.structureType} · {erpState?.city}
            {erpState?.nif ? ` · NIF ${erpState.nif}` : ''}
          </div>
        </div>

        <nav className="space-y-1" aria-label="Navigation ERP">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const locked = item.resource ? !can(item.resource, 'read') : false;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onChangeSection(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05]'
                    : 'text-[#3a2a1f] dark:text-[#e4ddcf] hover:bg-[#f6f2e7] dark:hover:bg-[#1e1712]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {locked && <Lock className="w-3.5 h-3.5 shrink-0 opacity-70" />}
              </button>
            );
          })}
        </nav>

        <div className="px-2 pt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
          {enabledModules.length} module(s) activé(s) pour cet espace
        </div>
      </div>

      <div className="space-y-3 pt-4 border-t border-[#e9e2d4] dark:border-white/10 mt-4">
        <div className="space-y-1">
          {canImpersonate && (erpState?.members.length || 0) > 1 ? (
            <>
              <label htmlFor="active-member" className="text-[11px] font-medium text-[#706052] dark:text-[#ada393]">
                Aperçu RBAC collaborateur
              </label>
              <select
                id="active-member"
                value={activeMember?.id || ''}
                onChange={(e) => onChangeMemberId(e.target.value)}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-1.5 text-xs font-medium"
              >
                {(erpState?.members || []).map((m) => {
                  const r = erpState?.roles.find((rl) => rl.id === m.roleId);
                  return (
                    <option key={m.id} value={m.id}>
                      {m.fullName} — {r?.name || 'Membre'}
                    </option>
                  );
                })}
              </select>
            </>
          ) : (
            <div className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] px-3 py-2">
              <div className="text-xs font-semibold truncate">{activeMember?.fullName}</div>
              <div className="text-[11px] text-[#706052] dark:text-[#ada393] truncate">
                {activeMember?.email}
              </div>
            </div>
          )}
          <div className="text-[11px] text-[#706052] dark:text-[#ada393] truncate">
            Rôle : <span className="font-semibold text-[#24180f] dark:text-[#f6f2e7]">{activeRole?.name}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onExitErp}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-2 text-xs font-semibold hover:bg-[#f6f2e7] dark:hover:bg-[#2a221d] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Accueil
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#c6001e]/30 bg-white dark:bg-[#1e1712] px-2.5 py-2 text-xs font-semibold text-[#c6001e] hover:bg-[#c6001e]/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Déconnexion
          </button>
        </div>

        <div className="pt-1 flex items-center justify-between">
          <DevMisainaLogo size={24} />
        </div>
      </div>
    </div>
  );

  const renderPermissionRestricted = (label: string) => (
    <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center space-y-3">
      <Lock className="w-7 h-7 mx-auto text-[#c2400c] dark:text-[#ef6c22]" />
      <h3 className="font-display text-lg font-bold">Accès restreint — {label}</h3>
      <p className="text-sm text-[#706052] dark:text-[#ada393] max-w-md mx-auto">
        Votre rôle actif (<strong>{activeRole?.name}</strong>) ne dispose pas de l’autorisation de lecture
        sur ce module dans l’espace <strong>{erpState?.name}</strong>.
      </p>
      <button
        type="button"
        onClick={() => onChangeSection('permissions')}
        className="inline-flex items-center gap-2 rounded-lg border border-[#e9e2d4] dark:border-white/15 px-4 py-2 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
      >
        Consulter la matrice des permissions
      </button>
    </div>
  );

  const renderModuleDisabled = (label: string) => (
    <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center space-y-3">
      <Info className="w-7 h-7 mx-auto text-[#706052] dark:text-[#ada393]" />
      <h3 className="font-display text-lg font-bold">Module non souscrit — {label}</h3>
      <p className="text-sm text-[#706052] dark:text-[#ada393] max-w-md mx-auto">
        L’organisation <strong>{erpState?.name}</strong> ({erpState?.structureType}) n’a pas activé ce module
        lors de la configuration de son menu.
      </p>
      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => onChangeSection('dashboard')}
          className="inline-flex items-center gap-2 rounded-lg border border-[#e9e2d4] dark:border-white/15 px-4 py-2 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
        >
          Retour au tableau de bord
        </button>
        {can('permissions_admin', 'update') && (
          <button
            type="button"
            onClick={() => onChangeSection('permissions')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            Activer un module
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#fffcf1] dark:bg-[#140e0a] text-[#24180f] dark:text-[#f6f2e7]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-68 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full">{renderSidebarContent()}</div>
          <div
            className="flex-1 bg-black/50"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-16 border-b border-[#e9e2d4] dark:border-white/10 bg-[#fffcf1]/90 dark:bg-[#140e0a]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#e9e2d4] dark:border-white/15"
              aria-label="Ouvrir le menu ERP"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm font-medium truncate">
              <span className="text-[#706052] dark:text-[#ada393]">{erpState?.name || 'MisainaHUB'}</span>
              <span className="mx-2 text-[#706052]" aria-hidden="true">/</span>
              <span className="font-semibold">
                {NAV_ITEMS.find((n) => n.id === activeSection)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 text-xs font-medium hover:border-[#c2400c] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Synchroniser
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Changer de thème"
              className="p-2 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] hover:border-[#c2400c] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {error && (
            <div className="rounded-lg border border-[#c6001e]/40 bg-[#c6001e]/10 px-4 py-3 text-sm text-[#c6001e] flex items-center justify-between gap-4">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void onRefresh()}
                className="underline font-semibold cursor-pointer"
              >
                Actualiser
              </button>
            </div>
          )}

          {!erpState && loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((s) => (
                <div
                  key={s}
                  className="h-28 rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] animate-pulse"
                />
              ))}
            </div>
          ) : erpState ? (
            <>
              {/* 1. DASHBOARD */}
              {activeSection === 'dashboard' && (
                <div className="space-y-6">
                  {/* Organization Banner */}
                  <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-xs text-[#706052] dark:text-[#ada393]">
                        Espace entreprise isolé · {erpState.structureType} · {erpState.city} · {enabledModules.length} modules actifs
                      </div>
                      <div className="font-display text-lg font-bold">{erpState.name}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-mono text-[#706052] dark:text-[#ada393]">
                        Connecté : <strong className="text-[#24180f] dark:text-[#f6f2e7]">{activeMember?.fullName}</strong> ({activeRole?.name})
                      </span>
                      <button
                        type="button"
                        onClick={() => onChangeSection('permissions')}
                        className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 font-semibold hover:border-[#c2400c] cursor-pointer"
                      >
                        Modules &amp; Permissions
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    {(hasModule('sales') || hasModule('finance') || hasModule('entraide')) && (
                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                        <div className="text-xs text-[#706052] dark:text-[#ada393]">
                          {hasModule('sales') ? 'CA Encaissé (TTC)' : 'Recettes Finance (Ariary)'}
                        </div>
                        <div className="mt-2 font-mono text-2xl font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                          {formatCompactMga(metrics.paidRevenue)}
                        </div>
                        <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                          En attente : {formatCompactMga(metrics.pendingRevenue)}
                        </div>
                      </div>
                    )}

                    {hasModule('hr') && (
                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                        <div className="text-xs text-[#706052] dark:text-[#ada393]">Masse salariale nette</div>
                        <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
                          {formatCompactMga(metrics.netPayrollTotal)}
                        </div>
                        <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                          {erpState.employees.length} collaborateur(s) · {erpState.members.length} accès ERP
                        </div>
                      </div>
                    )}

                    {hasModule('inventory') && (
                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                        <div className="text-xs text-[#706052] dark:text-[#ada393]">Valorisation Stock</div>
                        <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
                          {formatCompactMga(metrics.stockValue)}
                        </div>
                        <div className="mt-1 text-xs text-[#c2400c] dark:text-[#ef6c22]">
                          {metrics.lowStockCount} article(s) sous seuil critique
                        </div>
                      </div>
                    )}

                    {hasModule('projects') && (
                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                        <div className="text-xs text-[#706052] dark:text-[#ada393]">Projets &amp; Missions</div>
                        <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
                          {(erpState.mealIndicators || []).length} indicateur(s)
                        </div>
                        <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                          {(erpState.mealIndicators || []).length > 0
                            ? `${Math.round(
                                (erpState.mealIndicators || []).reduce(
                                  (acc, item) => acc + computeIndicatorProgress(item),
                                  0
                                ) / (erpState.mealIndicators || []).length
                              )}% cible MEAL · ${erpState.tasks.length} activités`
                            : `${erpState.tasks.length} activité(s) · ${(erpState.mealLogs || []).length} retour(s) MEAL`}
                        </div>
                      </div>
                    )}

                    {hasModule('documents') && (
                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                        <div className="text-xs text-[#706052] dark:text-[#ada393]">Documents &amp; Visas</div>
                        <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
                          {(erpState.documents || []).filter((d) => d.status === 'Signé & Tamponné').length}/{(erpState.documents || []).length} signés
                        </div>
                        <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                          Signature auto &amp; tampon en ligne
                        </div>
                      </div>
                    )}

                    {hasModule('entraide') && (
                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                        <div className="text-xs text-[#706052] dark:text-[#ada393]">Entraide &amp; Formations</div>
                        <div className="mt-2 font-mono text-2xl font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                          {(erpState.trainings || []).length} sessions
                        </div>
                        <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                          {(erpState.distributions || []).length} distribution(s) suivie(s)
                        </div>
                      </div>
                    )}

                    {hasModule('bigdata') && erpState.bigData && (
                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                        <div className="text-xs text-[#706052] dark:text-[#ada393]">Big Data (Flux 24h)</div>
                        <div className="mt-2 font-mono text-2xl font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
                          {erpState.bigData.eventsProcessed24h.toLocaleString('fr-FR')} évts
                        </div>
                        <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                          Prév. 90j : {formatCompactMga(erpState.bigData.projectedCashflow90dMga)}
                        </div>
                      </div>
                    )}

                    <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                      <div className="text-xs text-[#706052] dark:text-[#ada393]">Rôles &amp; Sécurité RBAC</div>
                      <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
                        {erpState.roles.length} rôles
                      </div>
                      <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                        {erpState.auditLogs.length} événements audités
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Recent Mobile Money Invoices (only if sales module enabled) */}
                    {hasModule('sales') && (
                      <div className="lg:col-span-7 rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
                        <div className="flex items-center justify-between">
                          <h2 className="font-display text-base font-bold flex items-center gap-2">
                            <BarChart3 className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                            Facturation Ariary &amp; Mobile Money
                          </h2>
                          <button
                            type="button"
                            onClick={() => onChangeSection('sales')}
                            className="text-xs font-semibold text-[#c2400c] dark:text-[#ef6c22] hover:underline cursor-pointer"
                          >
                            Ouvrir Ventes →
                          </button>
                        </div>
                        {erpState.invoices.length === 0 ? (
                          <div className="py-8 text-center text-xs text-[#706052] dark:text-[#ada393] space-y-2">
                            <p>Aucune facture émise dans cet espace entreprise pour le moment.</p>
                            <button
                              type="button"
                              onClick={() => onChangeSection('sales')}
                              className="font-semibold text-[#c2400c] underline cursor-pointer"
                            >
                              Émettre la première facture Ariary
                            </button>
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                              <thead>
                                <tr className="border-b border-[#e9e2d4] dark:border-white/10 text-[#706052] dark:text-[#ada393]">
                                  <th className="py-2 font-medium">Facture</th>
                                  <th className="py-2 font-medium">Client</th>
                                  <th className="py-2 font-medium">Canal</th>
                                  <th className="py-2 font-medium text-right">Montant TTC</th>
                                  <th className="py-2 font-medium text-right">État</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                                {erpState.invoices.slice(0, 5).map((inv) => (
                                  <tr key={inv.id}>
                                    <td className="py-2.5 font-mono font-medium">{inv.invoiceNumber}</td>
                                    <td className="py-2.5">{inv.clientName}</td>
                                    <td className="py-2.5 text-[#706052] dark:text-[#ada393]">{inv.paymentMethod}</td>
                                    <td className="py-2.5 text-right font-mono tabular-nums">
                                      {formatMga(inv.totalTtcMga)}
                                    </td>
                                    <td className="py-2.5 text-right">
                                      {inv.status === 'paid' ? (
                                        <span className="inline-flex items-center gap-1 text-[#124c2a] dark:text-[#4da46b] font-medium">
                                          <CheckCircle2 className="w-3.5 h-3.5" /> Payée
                                        </span>
                                      ) : can('ventes_factures', 'approve') ? (
                                        <button
                                          type="button"
                                          disabled={busyAction === inv.id}
                                          onClick={() =>
                                            void runAction(
                                              inv.id,
                                              `/api/v1/sales/invoices/${inv.id}/pay`,
                                              'PATCH',
                                              { paymentMethod: inv.paymentMethod }
                                            )
                                          }
                                          className="font-semibold text-[#c2400c] dark:text-[#ef6c22] hover:underline cursor-pointer"
                                        >
                                          Encaisser
                                        </button>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 text-[#706052]">
                                          <Lock className="w-3 h-3" /> En attente
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Pending Leave Approvals (only if hr module enabled) */}
                    {hasModule('hr') && (
                      <div className={`${hasModule('sales') ? 'lg:col-span-5' : 'lg:col-span-6'} rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4`}>
                        <div className="flex items-center justify-between">
                          <h2 className="font-display text-base font-bold flex items-center gap-2">
                            <Briefcase className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
                            Validations Congés (RH)
                          </h2>
                          <button
                            type="button"
                            onClick={() => onChangeSection('hr')}
                            className="text-xs font-semibold text-[#c2400c] dark:text-[#ef6c22] hover:underline cursor-pointer"
                          >
                            Module RH →
                          </button>
                        </div>
                        {erpState.leaves.length === 0 ? (
                          <p className="py-8 text-center text-xs text-[#706052] dark:text-[#ada393]">
                            Aucune demande de congé en attente pour cette organisation.
                          </p>
                        ) : (
                          <div className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                            {erpState.leaves.map((lv) => (
                              <div key={lv.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                                <div>
                                  <div className="font-semibold">{lv.employeeName}</div>
                                  <div className="text-[#706052] dark:text-[#ada393]">
                                    {lv.leaveType} · {lv.daysCount}j ({lv.startDate})
                                  </div>
                                </div>
                                {lv.status === 'pending' ? (
                                  can('conges', 'approve') ? (
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        disabled={busyAction === lv.id}
                                        onClick={() =>
                                          void runAction(lv.id, `/api/v1/hr/leaves/${lv.id}`, 'PATCH', {
                                            status: 'approved',
                                          })
                                        }
                                        className="rounded-md bg-[#124c2a] text-white px-2.5 py-1 font-semibold hover:opacity-90 cursor-pointer"
                                      >
                                        Approuver
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busyAction === lv.id}
                                        onClick={() =>
                                          void runAction(lv.id, `/api/v1/hr/leaves/${lv.id}`, 'PATCH', {
                                            status: 'rejected',
                                          })
                                        }
                                        className="rounded-md border border-[#e9e2d4] dark:border-white/15 px-2 py-1 font-medium cursor-pointer"
                                      >
                                        Refuser
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[#706052]">
                                      <Lock className="w-3 h-3" /> Approb. RH requise
                                    </span>
                                  )
                                ) : (
                                  <span
                                    className={`font-medium ${
                                      lv.status === 'approved'
                                        ? 'text-[#124c2a] dark:text-[#4da46b]'
                                        : 'text-[#c6001e]'
                                    }`}
                                  >
                                    {lv.status === 'approved' ? 'Approuvé' : 'Refusé'}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Projects MEAL Summary Widget if projects enabled and sales disabled */}
                    {hasModule('projects') && !hasModule('sales') && (
                      <div className="lg:col-span-6 rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
                        <div className="flex items-center justify-between">
                          <h2 className="font-display text-base font-bold flex items-center gap-2">
                            <FolderKanban className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                            Missions &amp; Projets en cours
                          </h2>
                          <button
                            type="button"
                            onClick={() => onChangeSection('projects')}
                            className="text-xs font-semibold text-[#c2400c] dark:text-[#ef6c22] hover:underline cursor-pointer"
                          >
                            Ouvrir MEAL &amp; Kanban →
                          </button>
                        </div>
                        {(erpState.mealIndicators || []).length === 0 && erpState.tasks.length === 0 ? (
                          <p className="py-8 text-center text-xs text-[#706052] dark:text-[#ada393]">
                            Aucun indicateur MEAL ou activité enregistré dans cet espace.
                          </p>
                        ) : (erpState.mealIndicators || []).length > 0 ? (
                          <div className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                            {(erpState.mealIndicators || []).slice(0, 5).map((ind) => (
                              <div key={ind.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                                <div>
                                  <div className="font-semibold">
                                    <span className="font-mono text-[#c2400c] dark:text-[#ef6c22] mr-1.5">
                                      {ind.code}
                                    </span>
                                    {ind.title}
                                  </div>
                                  <div className="text-[#706052] dark:text-[#ada393]">
                                    Baseline {ind.baselineValue} → Réalisé {ind.actualValue} / Cible {ind.targetValue} {ind.unit}
                                  </div>
                                </div>
                                <span className="font-mono text-xs font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                                  {computeIndicatorProgress(ind)}%
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                            {erpState.tasks.slice(0, 5).map((task) => (
                              <div key={task.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                                <div>
                                  <div className="font-semibold">{task.title}</div>
                                  <div className="text-[#706052] dark:text-[#ada393]">
                                    {task.projectName} · {task.assignee}
                                  </div>
                                </div>
                                <span className="font-mono text-[11px] font-semibold text-[#706052] dark:text-[#ada393]">
                                  {task.columnStatus}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 2. HR & MADAGASCAR PAYROLL */}
              {activeSection === 'hr' &&
                (!hasModule('hr') ? (
                  renderModuleDisabled('RH & Paie IRSA')
                ) : !can('rh_paie', 'read') ? (
                  renderPermissionRestricted('RH & Paie IRSA')
                ) : (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h2 className="font-display text-xl font-bold">
                          Ressources humaines &amp; Paie Malgache
                        </h2>
                        <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
                          Calcul automatique CNaPS (1%/13%), OSTIE (1%/5%), FMFP (1%) et barème IRSA.
                        </p>
                      </div>
                      {can('rh_paie', 'create') ? (
                        <button
                          type="button"
                          onClick={() => setShowEmpForm((v) => !v)}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          Ajouter un employé
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs text-[#706052]">
                          <Lock className="w-3.5 h-3.5" /> Lecture seule (rôle {activeRole?.name})
                        </span>
                      )}
                    </div>

                    {showEmpForm && can('rh_paie', 'create') && (
                      <form
                        onSubmit={handleCreateEmployee}
                        className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                      >
                        <div>
                          <label className="block text-xs font-medium mb-1">Nom complet</label>
                          <input
                            required
                            value={empName}
                            onChange={(e) => setEmpName(e.target.value)}
                            placeholder="ex: Rindra Rasoanaivo"
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Département</label>
                          <input
                            required
                            value={empDept}
                            onChange={(e) => setEmpDept(e.target.value)}
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Poste</label>
                          <input
                            required
                            value={empTitle}
                            onChange={(e) => setEmpTitle(e.target.value)}
                            placeholder="ex: Développeur Full-Stack"
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Brut (Ar) &amp; Charge</label>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              min={250000}
                              value={empGross}
                              onChange={(e) => setEmpGross(e.target.value)}
                              className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 py-2 text-sm font-mono"
                            />
                            <input
                              type="number"
                              min={0}
                              max={10}
                              value={empDeps}
                              onChange={(e) => setEmpDeps(e.target.value)}
                              className="w-16 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2 py-2 text-sm font-mono"
                              title="Personnes à charge"
                            />
                          </div>
                        </div>
                        <button
                          type="submit"
                          disabled={busyAction === 'add-emp'}
                          className="rounded-lg bg-[#124c2a] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
                        >
                          Enregistrer
                        </button>
                      </form>
                    )}

                    <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] overflow-x-auto">
                      <table className="w-full text-xs sm:text-sm text-left">
                        <thead>
                          <tr className="border-b border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] text-[#706052] dark:text-[#ada393]">
                            <th className="px-4 py-3 font-medium">Matricule</th>
                            <th className="px-4 py-3 font-medium">Collaborateur</th>
                            <th className="px-4 py-3 font-medium">Département · Poste</th>
                            <th className="px-4 py-3 font-medium text-right">Brut MGA</th>
                            <th className="px-4 py-3 font-medium text-right">IRSA</th>
                            <th className="px-4 py-3 font-medium text-right">Net à payer</th>
                            <th className="px-4 py-3 font-medium text-right">Bulletin</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                          {erpState.employees.map((emp) => {
                            const pay = erpState.payrollByEmployee.find(
                              (p) => p.employeeId === emp.id
                            );
                            return (
                              <tr key={emp.id} className="hover:bg-[#fcf7e8]/50 dark:hover:bg-white/[0.02]">
                                <td className="px-4 py-3 font-mono font-semibold">{emp.matricule}</td>
                                <td className="px-4 py-3 font-medium">{emp.fullName}</td>
                                <td className="px-4 py-3 text-[#706052] dark:text-[#ada393]">
                                  {emp.department} · {emp.jobTitle}
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums">
                                  {formatMga(emp.grossSalaryMga)}
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums text-[#c2400c] dark:text-[#ef6c22]">
                                  {pay ? formatMga(pay.breakdown.irsaNetMga) : '—'}
                                </td>
                                <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#124c2a] dark:text-[#4da46b]">
                                  {pay ? formatMga(pay.breakdown.netPayableMga) : '—'}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  {pay && (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedPayslip(pay)}
                                      className="inline-flex items-center gap-1 font-semibold text-xs text-[#24180f] dark:text-[#f6f2e7] underline underline-offset-4 cursor-pointer"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      Bulletin
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}

              {/* 3. SALES, CRM & MOBILE MONEY */}
              {activeSection === 'sales' &&
                (!hasModule('sales') ? (
                  renderModuleDisabled('Ventes & Facturation Ariary')
                ) : !can('ventes_factures', 'read') ? (
                  renderPermissionRestricted('Ventes & Facturation Ariary')
                ) : (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h2 className="font-display text-xl font-bold">
                          Ventes, Facturation Ariary &amp; CRM
                        </h2>
                        <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
                          Facturation avec TVA 20% automatique et rapprochement MVola, Orange Money &amp; Airtel Money.
                        </p>
                      </div>
                      {can('ventes_factures', 'create') && (
                        <button
                          type="button"
                          onClick={() => setShowInvForm((v) => !v)}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          Nouvelle facture Ariary
                        </button>
                      )}
                    </div>

                    {showInvForm && can('ventes_factures', 'create') && (
                      <form
                        onSubmit={handleCreateInvoice}
                        className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                      >
                        <div>
                          <label className="block text-xs font-medium mb-1">Client</label>
                          <input
                            required
                            value={invClient}
                            onChange={(e) => setInvClient(e.target.value)}
                            placeholder="ex: Telma Entreprise"
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">NIF Client</label>
                          <input
                            value={invNif}
                            onChange={(e) => setInvNif(e.target.value)}
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Montant HT (MGA)</label>
                          <input
                            type="number"
                            min={10000}
                            value={invAmountHt}
                            onChange={(e) => setInvAmountHt(e.target.value)}
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Mode prévu</label>
                          <select
                            value={invMethod}
                            onChange={(e) => setInvMethod(e.target.value as typeof invMethod)}
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                          >
                            <option value="MVola">MVola</option>
                            <option value="Orange Money">Orange Money</option>
                            <option value="Airtel Money">Airtel Money</option>
                            <option value="Virement">Virement bancaire</option>
                          </select>
                        </div>
                        <button
                          type="submit"
                          disabled={busyAction === 'add-inv'}
                          className="rounded-lg bg-[#124c2a] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
                        >
                          Émettre (+20% TVA)
                        </button>
                      </form>
                    )}

                    {erpState.invoices.length === 0 ? (
                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center text-sm text-[#706052] dark:text-[#ada393]">
                        Aucune facture dans l’espace {erpState.name}. Cliquez sur « Nouvelle facture Ariary » pour commencer.
                      </div>
                    ) : (
                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] overflow-x-auto">
                        <table className="w-full text-xs sm:text-sm text-left">
                          <thead>
                            <tr className="border-b border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] text-[#706052] dark:text-[#ada393]">
                              <th className="px-4 py-3 font-medium">N° Facture</th>
                              <th className="px-4 py-3 font-medium">Client · NIF</th>
                              <th className="px-4 py-3 font-medium text-right">HT</th>
                              <th className="px-4 py-3 font-medium text-right">TVA 20%</th>
                              <th className="px-4 py-3 font-medium text-right">Total TTC</th>
                              <th className="px-4 py-3 font-medium">Référence</th>
                              <th className="px-4 py-3 font-medium text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                            {erpState.invoices.map((inv) => (
                              <tr key={inv.id}>
                                <td className="px-4 py-3 font-mono font-semibold">{inv.invoiceNumber}</td>
                                <td className="px-4 py-3">
                                  <div className="font-medium">{inv.clientName}</div>
                                  <div className="text-xs font-mono text-[#706052] dark:text-[#ada393]">
                                    NIF {inv.clientNif}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums">
                                  {formatMga(inv.subtotalHtMga)}
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums text-[#706052]">
                                  {formatMga(inv.tvaMga)}
                                </td>
                                <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                                  {formatMga(inv.totalTtcMga)}
                                </td>
                                <td className="px-4 py-3 font-mono text-xs">
                                  {inv.paymentMethod} · {inv.paymentReference}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  {inv.status === 'paid' ? (
                                    <span className="inline-flex items-center gap-1 text-[#124c2a] dark:text-[#4da46b] font-semibold text-xs">
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Réglée
                                    </span>
                                  ) : can('ventes_factures', 'approve') ? (
                                    <div className="inline-flex items-center gap-1.5">
                                      {(['MVola', 'Orange Money'] as const).map((m) => (
                                        <button
                                          key={m}
                                          type="button"
                                          onClick={() =>
                                            void runAction(
                                              inv.id,
                                              `/api/v1/sales/invoices/${inv.id}/pay`,
                                              'PATCH',
                                              { paymentMethod: m }
                                            )
                                          }
                                          className="rounded border border-[#e9e2d4] dark:border-white/15 px-2 py-1 text-[11px] font-semibold hover:border-[#c2400c] cursor-pointer whitespace-nowrap"
                                        >
                                          {m}
                                        </button>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-xs text-[#706052]">
                                      <Lock className="w-3 h-3" /> Validation requise
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* CRM Leads */}
                    <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
                      <h3 className="font-display text-base font-bold">Pipeline Commercial (CRM)</h3>
                      {erpState.leads.length === 0 ? (
                        <p className="text-xs text-[#706052] dark:text-[#ada393]">
                          Aucun prospect enregistré pour le moment dans cet espace.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          {erpState.leads.map((lead) => (
                            <div
                              key={lead.id}
                              className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fffcf1] dark:bg-[#140e0a] p-4 space-y-3"
                            >
                              <div>
                                <div className="font-semibold text-sm">{lead.companyName}</div>
                                <div className="text-xs text-[#706052] dark:text-[#ada393]">
                                  {lead.contactName} · {lead.city} · {lead.phone}
                                </div>
                              </div>
                              <div className="font-mono text-sm font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
                                {formatMga(lead.estimatedValueMga)}
                              </div>
                              <select
                                disabled={!can('crm', 'update')}
                                value={lead.stage}
                                onChange={(e) =>
                                  void runAction(
                                    lead.id,
                                    `/api/v1/sales/leads/${lead.id}`,
                                    'PATCH',
                                    { stage: e.target.value }
                                  )
                                }
                                className="w-full rounded-md border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-1.5 text-xs font-medium disabled:opacity-60"
                              >
                                {['Prospection', 'Qualification', 'Devis envoyé', 'Négociation', 'Gagné'].map(
                                  (st) => (
                                    <option key={st} value={st}>
                                      Étape : {st}
                                    </option>
                                  )
                                )}
                              </select>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}

              {/* 4. INVENTORY & PURCHASING */}
              {activeSection === 'inventory' &&
                (!hasModule('inventory') ? (
                  renderModuleDisabled('Achats & Stocks')
                ) : !can('achats_stocks', 'read') ? (
                  renderPermissionRestricted('Achats & Stocks')
                ) : (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h2 className="font-display text-xl font-bold">Achats &amp; Stocks Multi-Entrepôts</h2>
                        <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
                          Suivi des dépôts Antananarivo, Tamatave et Antsirabe avec alertes de réapprovisionnement.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={warehouseFilter}
                          onChange={(e) => setWarehouseFilter(e.target.value)}
                          className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-xs font-medium"
                        >
                          <option value="ALL">Tous les entrepôts</option>
                          <option value="Antananarivo - Analakely">Antananarivo - Analakely</option>
                          <option value="Tamatave - Port">Tamatave - Port</option>
                          <option value="Antsirabe - Zone Ind.">Antsirabe - Zone Ind.</option>
                        </select>
                        {can('achats_stocks', 'create') && (
                          <button
                            type="button"
                            onClick={() => setShowSkuForm((v) => !v)}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                            Nouvel article SKU
                          </button>
                        )}
                      </div>
                    </div>

                    {showSkuForm && can('achats_stocks', 'create') && (
                      <form
                        onSubmit={handleCreateSku}
                        className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                      >
                        <div>
                          <label className="block text-xs font-medium mb-1">Code SKU</label>
                          <input
                            required
                            value={skuCode}
                            onChange={(e) => setSkuCode(e.target.value)}
                            placeholder="ex: IMP-LASER-04"
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                          />
                        </div>
                        <div className="lg:col-span-2">
                          <label className="block text-xs font-medium mb-1">Désignation</label>
                          <input
                            required
                            value={skuName}
                            onChange={(e) => setSkuName(e.target.value)}
                            placeholder="ex: Imprimante tickets thermique"
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Qté &amp; Prix MGA</label>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              value={skuQty}
                              onChange={(e) => setSkuQty(e.target.value)}
                              className="w-20 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2 py-2 text-sm font-mono"
                            />
                            <input
                              type="number"
                              value={skuPrice}
                              onChange={(e) => setSkuPrice(e.target.value)}
                              className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2 py-2 text-sm font-mono"
                            />
                          </div>
                        </div>
                        <button
                          type="submit"
                          className="rounded-lg bg-[#124c2a] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
                        >
                          Ajouter au stock
                        </button>
                      </form>
                    )}

                    {erpState.inventory.length === 0 ? (
                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center text-sm text-[#706052] dark:text-[#ada393]">
                        Aucun article en stock pour {erpState.name}.
                      </div>
                    ) : (
                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] overflow-x-auto">
                        <table className="w-full text-xs sm:text-sm text-left">
                          <thead>
                            <tr className="border-b border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] text-[#706052] dark:text-[#ada393]">
                              <th className="px-4 py-3 font-medium">SKU</th>
                              <th className="px-4 py-3 font-medium">Article · Fournisseur</th>
                              <th className="px-4 py-3 font-medium">Entrepôt</th>
                              <th className="px-4 py-3 font-medium text-right">Stock</th>
                              <th className="px-4 py-3 font-medium text-right">Prix unitaire</th>
                              <th className="px-4 py-3 font-medium text-right">Réappro</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                            {erpState.inventory
                              .filter((i) => warehouseFilter === 'ALL' || i.warehouse === warehouseFilter)
                              .map((item) => {
                                const isLow = item.quantityOnHand <= item.reorderThreshold;
                                return (
                                  <tr key={item.id}>
                                    <td className="px-4 py-3 font-mono font-semibold">{item.sku}</td>
                                    <td className="px-4 py-3">
                                      <div className="font-medium">{item.name}</div>
                                      <div className="text-xs text-[#706052] dark:text-[#ada393]">
                                        {item.category} · {item.supplierName}
                                      </div>
                                    </td>
                                    <td className="px-4 py-3 text-xs">{item.warehouse}</td>
                                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                                      <span
                                        className={`inline-flex items-center gap-1 font-bold ${
                                          isLow ? 'text-[#c6001e]' : 'text-[#124c2a] dark:text-[#4da46b]'
                                        }`}
                                      >
                                        {isLow && <AlertTriangle className="w-3.5 h-3.5" />}
                                        {item.quantityOnHand} {isLow ? '(Stock bas)' : ''}
                                      </span>
                                    </td>
                                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                                      {formatMga(item.unitPriceMga)}
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                      {can('achats_stocks', 'update') ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void runAction(
                                              item.id,
                                              `/api/v1/inventory/items/${item.id}/restock`,
                                              'PATCH',
                                              { quantity: 10 }
                                            )
                                          }
                                          className="rounded border border-[#e9e2d4] dark:border-white/15 px-2.5 py-1 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
                                        >
                                          +10 unités
                                        </button>
                                      ) : (
                                        <span className="text-xs text-[#706052]">Lecture seule</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ))}

              {/* 5. PROJECTS & KANBAN (oriented MEAL: Monitoring, Evaluation, Accountability & Learning) */}
              {activeSection === 'projects' &&
                (!hasModule('projects') ? (
                  renderModuleDisabled('Projets & Kanban')
                ) : !can('projets_kanban', 'read') ? (
                  renderPermissionRestricted('Projets & Kanban')
                ) : (
                  <ProjectsMealModule
                    erpState={erpState}
                    activeMemberName={activeMember?.fullName || 'Équipe'}
                    canCreate={can('projets_kanban', 'create')}
                    canUpdate={can('projets_kanban', 'update')}
                    busyAction={busyAction}
                    onRunAction={runAction}
                  />
                ))}

              {/* 6. FINANCE, LEGAL & AUDIT TRAIL */}
              {activeSection === 'finance' &&
                (!hasModule('finance') ? (
                  renderModuleDisabled('Finance & Juridique')
                ) : !can('finance_juridique', 'read') ? (
                  renderPermissionRestricted('Finance & Juridique')
                ) : (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-xl font-bold">
                      Finance PCG 2005, Juridique &amp; Journal d’audit
                    </h2>
                    <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
                      Traçabilité immuable des recettes (Ventes &amp; Formations Entraide payantes) et contrats pour l’espace {erpState.name}.
                    </p>
                  </div>

                  {/* Finance Ledger / Receipts linked to Sales & Entraide Paid Trainings */}
                  <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-base font-bold flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
                        Journal des Recettes Ariary (PCG 2005 · Ventes &amp; Entraide)
                      </h3>
                      <span className="font-mono text-sm font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                        Total encaissé : {formatMga(metrics.paidRevenue)}
                      </span>
                    </div>
                    {erpState.invoices.length === 0 ? (
                      <p className="text-xs text-[#706052] dark:text-[#ada393]">
                        Aucune écriture financière enregistrée pour le moment.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs sm:text-sm text-left">
                          <thead>
                            <tr className="border-b border-[#e9e2d4] dark:border-white/10 text-[#706052] dark:text-[#ada393]">
                              <th className="py-2 font-medium">Pièce</th>
                              <th className="py-2 font-medium">Libellé / Source</th>
                              <th className="py-2 font-medium">Canal</th>
                              <th className="py-2 font-medium text-right">Montant TTC</th>
                              <th className="py-2 font-medium text-right">État</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                            {erpState.invoices.slice(0, 8).map((inv) => (
                              <tr key={inv.id}>
                                <td className="py-2.5 font-mono font-semibold">{inv.invoiceNumber}</td>
                                <td className="py-2.5">
                                  <div>{inv.clientName}</div>
                                  <div className="text-[11px] font-mono text-[#706052] dark:text-[#ada393]">
                                    {inv.clientNif === 'ENTRAIDE' ? 'Compte 706 · Formation Entraide' : `Compte 701 · NIF ${inv.clientNif}`}
                                  </div>
                                </td>
                                <td className="py-2.5 font-mono text-xs">{inv.paymentMethod} · {inv.paymentReference}</td>
                                <td className="py-2.5 text-right font-mono font-semibold tabular-nums">
                                  {formatMga(inv.totalTtcMga)}
                                </td>
                                <td className="py-2.5 text-right">
                                  <span
                                    className={`text-xs font-semibold ${
                                      inv.status === 'paid'
                                        ? 'text-[#124c2a] dark:text-[#4da46b]'
                                        : 'text-[#c2400c] dark:text-[#ef6c22]'
                                    }`}
                                  >
                                    {inv.status === 'paid' ? 'Encaissée' : 'En attente'}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
                      <h3 className="font-display text-base font-bold flex items-center gap-2">
                        <Scale className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                        Registre Juridique &amp; Conformité
                      </h3>
                      {erpState.contracts.length === 0 ? (
                        <p className="text-xs text-[#706052] dark:text-[#ada393]">
                          Aucun contrat juridique archivé dans cet espace.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#e9e2d4] dark:divide-white/10 text-xs sm:text-sm">
                          {erpState.contracts.map((c) => (
                            <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                              <div>
                                <div className="font-semibold">{c.title}</div>
                                <div className="text-xs text-[#706052] dark:text-[#ada393]">
                                  {c.counterparty} · {c.category} · Échéance {c.expiresAt}
                                </div>
                              </div>
                              <span
                                className={`text-xs font-semibold shrink-0 ${
                                  c.status === 'Conforme'
                                    ? 'text-[#124c2a] dark:text-[#4da46b]'
                                    : 'text-[#c2400c] dark:text-[#ef6c22]'
                                }`}
                              >
                                {c.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
                      <h3 className="font-display text-base font-bold flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
                        Journal d’audit de l’organisation
                      </h3>
                      <div className="divide-y divide-[#e9e2d4] dark:divide-white/10 text-xs">
                        {erpState.auditLogs.slice(0, 10).map((log) => (
                          <div key={log.id} className="py-2.5 flex items-start justify-between gap-3">
                            <div>
                              <div className="font-semibold">
                                {log.action} · <span className="font-mono">{log.resourceRef}</span>
                              </div>
                              <div className="text-[#706052] dark:text-[#ada393]">
                                {log.actorName} ({log.actorRole}) · {log.serviceName}
                              </div>
                            </div>
                            <span className="font-mono text-[11px] text-[#706052] shrink-0">
                              {log.createdAt}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {/* 6B. BIG DATA & PREDICTIVE ANALYTICS */}
              {activeSection === 'bigdata' &&
                (!hasModule('bigdata') ? (
                  renderModuleDisabled('Big Data & Prévisions BI')
                ) : !can('bigdata_bi', 'read') ? (
                  renderPermissionRestricted('Big Data & Prévisions BI')
                ) : (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h2 className="font-display text-xl font-bold">
                          Big Data, Pipelines CDC &amp; Prévisions BI
                        </h2>
                        <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
                          Agrégation multi-schémas PostgreSQL (<code>bigdata_svc</code>), détection d’anomalies et prévisions à 90 jours pour {erpState.name}.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busyAction === 'bigdata-agg'}
                        onClick={() =>
                          void runAction('bigdata-agg', '/api/v1/bigdata/aggregate', 'POST', {})
                        }
                        className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${busyAction === 'bigdata-agg' ? 'animate-spin' : ''}`}
                        />
                        Lancer agrégation Big Data
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                        <div className="text-xs text-[#706052] dark:text-[#ada393]">
                          Événements traités (24h)
                        </div>
                        <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
                          {erpState.bigData.eventsProcessed24h.toLocaleString('fr-FR')}
                        </div>
                        <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                          Dernier job : {erpState.bigData.lastAggregatedAt}
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                        <div className="text-xs text-[#706052] dark:text-[#ada393]">
                          Volume Lakehouse
                        </div>
                        <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
                          {erpState.bigData.dataVolumeMb.toFixed(1)} Mo
                        </div>
                        <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                          {erpState.bigData.pipelines.length} flux CDC actifs
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                        <div className="text-xs text-[#706052] dark:text-[#ada393]">
                          Prévision Trésorerie (90j)
                        </div>
                        <div className="mt-2 font-mono text-2xl font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                          {formatCompactMga(erpState.bigData.projectedCashflow90dMga)}
                        </div>
                        <div className="mt-1 text-xs text-[#124c2a] dark:text-[#4da46b] inline-flex items-center gap-1">
                          <TrendingUp className="w-3.5 h-3.5" /> Projection encaissements
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                        <div className="text-xs text-[#706052] dark:text-[#ada393]">
                          Prévision Paie &amp; Charges (90j)
                        </div>
                        <div className="mt-2 font-mono text-2xl font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
                          {formatCompactMga(erpState.bigData.projectedPayroll90dMga)}
                        </div>
                        <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                          Brut + CNaPS/OSTIE/FMFP inclus
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                      {/* Pipelines CDC */}
                      <div className="lg:col-span-7 rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-base font-bold flex items-center gap-2">
                            <Database className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                            Pipelines d’ingestion CDC (bigdata_svc)
                          </h3>
                          <span className="font-mono text-xs text-[#706052] dark:text-[#ada393]">
                            Port :4006
                          </span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs sm:text-sm text-left">
                            <thead>
                              <tr className="border-b border-[#e9e2d4] dark:border-white/10 text-[#706052] dark:text-[#ada393]">
                                <th className="py-2.5 font-medium">Pipeline</th>
                                <th className="py-2.5 font-medium">Schéma source</th>
                                <th className="py-2.5 font-medium text-right">Enreg.</th>
                                <th className="py-2.5 font-medium text-right">Latence</th>
                                <th className="py-2.5 font-medium text-right">État</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                              {erpState.bigData.pipelines.map((pipe) => (
                                <tr key={pipe.id}>
                                  <td className="py-3 font-medium">{pipe.name}</td>
                                  <td className="py-3 font-mono text-xs text-[#706052] dark:text-[#ada393]">
                                    {pipe.sourceSchema}
                                  </td>
                                  <td className="py-3 text-right font-mono tabular-nums">
                                    {pipe.recordsIngested.toLocaleString('fr-FR')}
                                  </td>
                                  <td className="py-3 text-right font-mono tabular-nums text-[#706052] dark:text-[#ada393]">
                                    {pipe.latencyMs} ms
                                  </td>
                                  <td className="py-3 text-right">
                                    <span
                                      className={`inline-flex items-center gap-1 text-xs font-semibold ${
                                        pipe.status === 'Actif'
                                          ? 'text-[#124c2a] dark:text-[#4da46b]'
                                          : 'text-[#706052] dark:text-[#ada393]'
                                      }`}
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      {pipe.status}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Alerts & Channel Distribution */}
                      <div className="lg:col-span-5 space-y-6">
                        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
                          <h3 className="font-display text-base font-bold flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                            Détection d’anomalies &amp; Signaux
                          </h3>
                          <div className="divide-y divide-[#e9e2d4] dark:divide-white/10 text-xs">
                            {erpState.bigData.anomalyAlerts.map((alert, idx) => (
                              <div key={`${alert.domain}-${idx}`} className="py-3 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold">{alert.domain}</span>
                                  <span
                                    className={`inline-flex items-center gap-1 font-semibold ${
                                      alert.severity === 'critical'
                                        ? 'text-[#c6001e]'
                                        : alert.severity === 'warning'
                                          ? 'text-[#c2400c] dark:text-[#ef6c22]'
                                          : 'text-[#124c2a] dark:text-[#4da46b]'
                                    }`}
                                  >
                                    {alert.severity === 'critical' ? (
                                      <>
                                        <AlertTriangle className="w-3.5 h-3.5" /> Critique
                                      </>
                                    ) : alert.severity === 'warning' ? (
                                      <>
                                        <AlertTriangle className="w-3.5 h-3.5" /> Vigilance
                                      </>
                                    ) : (
                                      <>
                                        <CheckCircle2 className="w-3.5 h-3.5" /> Nominal
                                      </>
                                    )}
                                  </span>
                                </div>
                                <p className="text-[#706052] dark:text-[#ada393] leading-relaxed">
                                  {alert.message}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
                          <h3 className="font-display text-base font-bold flex items-center gap-2">
                            <BarChart3 className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
                            Distribution des flux financiers
                          </h3>
                          <div className="space-y-3">
                            {erpState.bigData.channelDistribution.map((ch) => (
                              <div key={ch.channel} className="space-y-1 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-medium">{ch.channel}</span>
                                  <span className="font-mono tabular-nums text-[#706052] dark:text-[#ada393]">
                                    {formatCompactMga(ch.totalMga)} · {ch.sharePercent}%
                                  </span>
                                </div>
                                <div className="h-2 w-full rounded-full bg-[#f6f2e7] dark:bg-[#140e0a] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[#c2400c] dark:bg-[#ef6c22]"
                                    style={{ width: `${Math.max(4, Math.min(100, ch.sharePercent))}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}

              {/* 6C. DOCUMENTS EXCHANGE, SIGNATURE & ONLINE STAMP */}
              {activeSection === 'documents' &&
                (!hasModule('documents') ? (
                  renderModuleDisabled('Documents, Signature & Tampon')
                ) : !can('documents_sign', 'read') ? (
                  renderPermissionRestricted('Documents, Signature & Tampon')
                ) : (
                  <DocumentsSignatureModule
                    erpState={erpState}
                    activeMemberName={activeMember?.fullName || 'Signataire'}
                    canCreate={can('documents_sign', 'create')}
                    canUpdate={can('documents_sign', 'update')}
                    canApprove={can('documents_sign', 'approve')}
                    busyAction={busyAction}
                    onRunAction={runAction}
                  />
                ))}

              {/* 6D. ENTRAIDE (TRAININGS LINKED TO FINANCE & DISTRIBUTIONS) */}
              {activeSection === 'entraide' &&
                (!hasModule('entraide') ? (
                  renderModuleDisabled('Entraide & Formations')
                ) : !can('entraide_social', 'read') ? (
                  renderPermissionRestricted('Entraide & Formations')
                ) : (
                  <EntraideModule
                    erpState={erpState}
                    canCreate={can('entraide_social', 'create')}
                    canUpdate={can('entraide_social', 'update')}
                    canApprove={can('entraide_social', 'approve')}
                    busyAction={busyAction}
                    onRunAction={runAction}
                  />
                ))}

              {/* 7. GRANULAR PERMISSIONS & TEAM MANAGEMENT (RBAC) */}
              {activeSection === 'permissions' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-xl font-bold">
                        Gestion des Rôles &amp; Permissions — {erpState.name}
                      </h2>
                      <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
                        Chaque collaborateur n’accède qu’aux modules et actions autorisés par son rôle
                        (Lecture, Création, Modification, Suppression, Approbation).
                      </p>
                    </div>
                    {!can('permissions_admin', 'update') && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#c2400c] dark:text-[#ef6c22]">
                        <Lock className="w-3.5 h-3.5" /> Mode lecture seule (connectez-vous en Admin pour éditer)
                      </span>
                    )}
                  </div>

                  {/* Active Modules Configuration for this Organization */}
                  <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base font-bold">
                          Modules activés dans le menu — {erpState.name} ({erpState.structureType})
                        </h3>
                        <p className="text-xs text-[#706052] dark:text-[#ada393]">
                          Seuls les modules cochés ci-dessous apparaissent dans le menu latéral et sont autorisés par l’API Gateway.
                        </p>
                      </div>
                      <span className="font-mono text-xs text-[#706052] dark:text-[#ada393]">
                        {enabledModules.length} / {SELECTABLE_ERP_MODULES.length} actifs
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {SELECTABLE_ERP_MODULES.map((mod) => {
                        const checked = hasModule(mod.key);
                        const editable = can('permissions_admin', 'update');
                        return (
                          <label
                            key={mod.key}
                            className={`flex items-start gap-3 rounded-lg border p-3.5 transition-colors ${
                              editable ? 'cursor-pointer' : 'opacity-75 cursor-not-allowed'
                            } ${
                              checked
                                ? 'border-[#c2400c] dark:border-[#ef6c22] bg-[#fffcf1] dark:bg-[#140e0a]'
                                : 'border-[#e9e2d4] dark:border-white/10'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!editable || busyAction === `toggle-mod-${mod.key}`}
                              onChange={() => void toggleWorkspaceModule(mod.key)}
                              className="mt-0.5 h-4 w-4 accent-[#c2400c] cursor-pointer disabled:cursor-not-allowed"
                            />
                            <div className="min-w-0 space-y-1">
                              <div className="text-xs font-bold leading-snug">{mod.label}</div>
                              <div className="text-[11px] text-[#706052] dark:text-[#ada393] leading-snug">
                                {mod.description}
                              </div>
                              <div className="font-mono text-[10px] text-[#706052] dark:text-[#ada393]">
                                {mod.microservice}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Role Selector + Interactive Permission Matrix */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-4 space-y-4">
                      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
                        <h3 className="font-display text-base font-bold">Rôles de l’entreprise</h3>
                        <div className="space-y-2">
                          {erpState.roles.map((r) => {
                            const selected = r.id === inspectedRole?.id;
                            return (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => setSelectedRoleId(r.id)}
                                className={`w-full text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                                  selected
                                    ? 'border-[#c2400c] dark:border-[#ef6c22] bg-[#fffcf1] dark:bg-[#140e0a]'
                                    : 'border-[#e9e2d4] dark:border-white/10 hover:border-[#c2400c]/40'
                                }`}
                              >
                                <div className="text-sm font-semibold flex items-center justify-between">
                                  <span>{r.name}</span>
                                  <span className="font-mono text-[10px] text-[#706052]">
                                    {erpState.members.filter((m) => m.roleId === r.id).length} membre(s)
                                  </span>
                                </div>
                                <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                                  {r.description}
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {can('permissions_admin', 'create') && (
                          <form onSubmit={handleCreateRole} className="pt-3 border-t border-[#e9e2d4] dark:border-white/10 space-y-2">
                            <div className="text-xs font-semibold">Créer un rôle personnalisé</div>
                            <input
                              required
                              value={newRoleName}
                              onChange={(e) => setNewRoleName(e.target.value)}
                              placeholder="ex: Auditeur Externe"
                              className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-1.5 text-xs"
                            />
                            <input
                              value={newRoleDesc}
                              onChange={(e) => setNewRoleDesc(e.target.value)}
                              placeholder="Description courte..."
                              className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-1.5 text-xs"
                            />
                            <button
                              type="submit"
                              className="w-full rounded-lg bg-[#24180f] dark:bg-[#f6f2e7] text-[#fffcf1] dark:text-[#140e0a] py-1.5 text-xs font-semibold cursor-pointer"
                            >
                              Ajouter ce rôle
                            </button>
                          </form>
                        )}
                      </div>
                    </div>

                    {/* Permission Matrix Table */}
                    <div className="lg:col-span-8 rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-base font-bold">
                            Matrice des droits : {inspectedRole?.name}
                          </h3>
                          <p className="text-xs text-[#706052] dark:text-[#ada393]">
                            Cochez ou décochez chaque action pour appliquer les restrictions instantanément.
                          </p>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-xs sm:text-sm text-left">
                          <thead>
                            <tr className="border-b border-[#e9e2d4] dark:border-white/10 text-[#706052] dark:text-[#ada393]">
                              <th className="py-2.5 pr-4 font-medium">Module / Ressource</th>
                              {ACTION_LABELS.map((act) => (
                                <th key={act.id} className="py-2.5 px-2 text-center font-medium">
                                  {act.label}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                            {RESOURCE_LABELS.map((res) => {
                              const moduleEnabled = !res.moduleKey || hasModule(res.moduleKey);
                              return (
                                <tr key={res.id} className={moduleEnabled ? '' : 'opacity-60'}>
                                  <td className="py-3 pr-4 font-medium">
                                    <span>{res.label}</span>
                                    {!moduleEnabled && (
                                      <span className="ml-2 text-[11px] font-normal text-[#706052] dark:text-[#ada393]">
                                        (désactivé)
                                      </span>
                                    )}
                                  </td>
                                  {ACTION_LABELS.map((act) => {
                                  const checked = Boolean(inspectedRole?.permissions?.[res.id]?.[act.id]);
                                  const isProtectedOwner =
                                    inspectedRole?.id === 'role-owner' && res.id === 'permissions_admin';
                                  const editable = can('permissions_admin', 'update') && !isProtectedOwner;
                                  return (
                                    <td key={act.id} className="py-3 px-2 text-center">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={!editable}
                                        onChange={(e) =>
                                          inspectedRole &&
                                          void runAction(
                                            `${inspectedRole.id}-${res.id}-${act.id}`,
                                            '/api/v1/rbac/permissions',
                                            'PATCH',
                                            {
                                              roleId: inspectedRole.id,
                                              resource: res.id,
                                              action: act.id,
                                              enabled: e.target.checked,
                                            }
                                          )
                                        }
                                        aria-label={`${res.label} - ${act.label}`}
                                        className="h-4 w-4 accent-[#c2400c] cursor-pointer disabled:opacity-50"
                                      />
                                    </td>
                                  );
                                })}
                              </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>

                  {/* Organization Members & Invitations */}
                  <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h3 className="font-display text-base font-bold">
                          Collaborateurs &amp; Attribution des rôles ({erpState.members.length})
                        </h3>
                        <p className="text-xs text-[#706052] dark:text-[#ada393]">
                          Invitez vos collaborateurs et basculez vers n’importe lequel dans le menu gauche pour vérifier ses accès.
                        </p>
                      </div>
                    </div>

                    {can('permissions_admin', 'create') && (
                      <form
                        onSubmit={handleInviteMember}
                        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end rounded-lg bg-[#fffcf1] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/10 p-4"
                      >
                        <div>
                          <label className="block text-xs font-medium mb-1">Nom complet</label>
                          <input
                            required
                            value={inviteName}
                            onChange={(e) => setInviteName(e.target.value)}
                            placeholder="ex: Koloina R."
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">E-mail</label>
                          <input
                            required
                            type="email"
                            value={inviteEmail}
                            onChange={(e) => setInviteEmail(e.target.value)}
                            placeholder="koloina@entreprise.mg"
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Mot de passe (min 6)</label>
                          <input
                            required
                            minLength={6}
                            type="password"
                            value={invitePassword}
                            onChange={(e) => setInvitePassword(e.target.value)}
                            placeholder="••••••"
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Service</label>
                          <input
                            value={inviteDept}
                            onChange={(e) => setInviteDept(e.target.value)}
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Rôle attribué</label>
                          <select
                            value={inviteRoleId}
                            onChange={(e) => setInviteRoleId(e.target.value)}
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-2 text-xs"
                          >
                            {erpState.roles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <button
                          type="submit"
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-4 py-2 text-xs font-semibold cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" /> Créer accès
                        </button>
                      </form>
                    )}

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs sm:text-sm text-left">
                        <thead>
                          <tr className="border-b border-[#e9e2d4] dark:border-white/10 text-[#706052] dark:text-[#ada393]">
                            <th className="py-2.5 font-medium">Collaborateur</th>
                            <th className="py-2.5 font-medium">Service</th>
                            <th className="py-2.5 font-medium">Rôle RBAC</th>
                            <th className="py-2.5 font-medium text-right">Statut / Test</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                          {erpState.members.map((m) => (
                            <tr key={m.id}>
                              <td className="py-3">
                                <div className="font-semibold">{m.fullName}</div>
                                <div className="text-xs font-mono text-[#706052] dark:text-[#ada393]">
                                  {m.email}
                                </div>
                              </td>
                              <td className="py-3 text-xs">{m.department}</td>
                              <td className="py-3">
                                <select
                                  disabled={!can('permissions_admin', 'update') || m.id === erpState.members[0]?.id}
                                  value={m.roleId}
                                  onChange={(e) =>
                                    void runAction(
                                      `mem-role-${m.id}`,
                                      `/api/v1/rbac/members/${m.id}`,
                                      'PATCH',
                                      { roleId: e.target.value }
                                    )
                                  }
                                  className="rounded-md border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 py-1 text-xs disabled:opacity-60"
                                >
                                  {erpState.roles.map((r) => (
                                    <option key={r.id} value={r.id}>
                                      {r.name}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-3 text-right">
                                {canImpersonate ? (
                                  <button
                                    type="button"
                                    onClick={() => onChangeMemberId(m.id)}
                                    className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                                      activeMember?.id === m.id
                                        ? 'bg-[#124c2a] text-white'
                                        : 'border border-[#e9e2d4] dark:border-white/15 hover:border-[#c2400c]'
                                    }`}
                                  >
                                    {activeMember?.id === m.id ? 'Session active' : 'Tester cet accès'}
                                  </button>
                                ) : (
                                  <span className="text-xs text-[#706052] dark:text-[#ada393]">
                                    {m.status === 'active' ? 'Actif' : m.status}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 8. DOCKER & MICROSERVICES TOPOLOGY */}
              {activeSection === 'architecture' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-xl font-bold">
                      Architecture Microservices Docker &amp; PostgreSQL 16
                    </h2>
                    <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
                      Chaque domaine métier est isolé dans son propre microservice Docker et schéma PostgreSQL multi-tenant.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {(healthState?.services || []).map((svc) => (
                      <div
                        key={svc.id}
                        className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-sm font-bold flex items-center gap-2">
                            <Server className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                            {svc.id}
                          </span>
                          <span className="text-xs font-semibold text-[#124c2a] dark:text-[#4da46b]">
                            {svc.status === 'healthy' ? 'Opérationnel' : svc.status}
                          </span>
                        </div>
                        <p className="text-xs text-[#706052] dark:text-[#ada393]">
                          {svc.responsibilities}
                        </p>
                        <div className="pt-2 border-t border-[#e9e2d4] dark:border-white/10 flex items-center justify-between font-mono text-[11px]">
                          <span>Port :{svc.port}</span>
                          <span className="inline-flex items-center gap-1">
                            <Database className="w-3 h-3" /> {svc.schema}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-[#140e0a] text-[#f6f2e7] p-5 space-y-3">
                    <div className="flex items-center justify-between text-xs font-mono text-[#ada393]">
                      <span>docker-compose.yml · Déploiement complet</span>
                      <span>MisainaHUB</span>
                    </div>
                    <pre className="text-xs font-mono overflow-x-auto leading-relaxed">
{`# Lancer toute la stack PostgreSQL 16 + Redis + 8 Microservices + API Gateway + Nginx
docker compose up --build -d

# Isolation multi-entreprises, modules actifs, Signature & Entraide :
# - auth_svc.organizations (enabled_modules) / roles / role_permissions / users
# - bigdata_svc.ingestion_pipelines / predictive_snapshots
# - docs_svc.documents | entraide_svc.trainings & distributions
# - Authorization: Bearer <token> vérifié sur chaque route API`}
                    </pre>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </main>
      </div>

      {/* Payslip Detail Modal */}
      {selectedPayslip && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#e9e2d4] dark:border-white/10 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold">Bulletin de paie — Madagascar</h3>
                <p className="text-xs text-[#706052] dark:text-[#ada393]">
                  {selectedPayslip.matricule} · {selectedPayslip.fullName} · {selectedPayslip.department}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPayslip(null)}
                className="p-1.5 rounded-md hover:bg-[#f6f2e7] dark:hover:bg-[#2a221d] cursor-pointer"
                aria-label="Fermer le bulletin"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs sm:text-sm font-mono">
              <div className="flex justify-between">
                <span>Salaire Brut Mensuel</span>
                <span className="font-semibold tabular-nums">
                  {formatMga(selectedPayslip.breakdown.grossSalaryMga)}
                </span>
              </div>
              <div className="flex justify-between text-[#706052] dark:text-[#ada393]">
                <span>CNaPS Salarié (1% plafonné)</span>
                <span className="tabular-nums">
                  - {formatMga(selectedPayslip.breakdown.cnapsEmployeeMga)}
                </span>
              </div>
              <div className="flex justify-between text-[#706052] dark:text-[#ada393]">
                <span>OSTIE Salarié (1%)</span>
                <span className="tabular-nums">
                  - {formatMga(selectedPayslip.breakdown.ostieEmployeeMga)}
                </span>
              </div>
              <div className="flex justify-between text-[#706052] dark:text-[#ada393]">
                <span>Base imposable IRSA</span>
                <span className="tabular-nums">
                  {formatMga(selectedPayslip.breakdown.taxableBaseMga)}
                </span>
              </div>
              <div className="flex justify-between text-[#c2400c] dark:text-[#ef6c22]">
                <span>IRSA Net retenu</span>
                <span className="tabular-nums">
                  - {formatMga(selectedPayslip.breakdown.irsaNetMga)}
                </span>
              </div>
              <div className="flex justify-between pt-3 border-t border-[#e9e2d4] dark:border-white/10 text-base font-bold text-[#124c2a] dark:text-[#4da46b]">
                <span>Salaire Net à Payer</span>
                <span className="tabular-nums">
                  {formatMga(selectedPayslip.breakdown.netPayableMga)}
                </span>
              </div>
              <div className="pt-2 text-[11px] text-[#706052] dark:text-[#ada393] flex justify-between">
                <span>Charges patronales (CNaPS 13% + OSTIE 5% + FMFP 1%)</span>
                <span className="tabular-nums">
                  {formatMga(
                    selectedPayslip.breakdown.cnapsEmployerMga +
                      selectedPayslip.breakdown.ostieEmployerMga +
                      selectedPayslip.breakdown.fmfpEmployerMga
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

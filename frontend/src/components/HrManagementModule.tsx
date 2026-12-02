import React, { useMemo, useState } from 'react';
import { PaginatedTableBody } from './PaginatedTableBody';
import {
  AlertTriangle,
  ArrowLeftRight,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  FileText,
  History,
  Laptop,
  Lock,
  LogIn,
  LogOut,
  PackageCheck,
  PenTool,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  DocumentExchangeItem,
  EmployeePayrollEntry,
  ErpStatePayload,
  HrContract,
  HrContractType,
  ServiceAsset,
} from '../types/erp';
import { formatMga } from '../utils/madagascarTax';

export type HrSubTab = 'payroll' | 'attendance' | 'contracts' | 'assets';

interface HrManagementModuleProps {
  erpState: ErpStatePayload;
  activeRoleName: string;
  hasInventoryModule: boolean;
  hasDocumentsModule?: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  busyAction: string | null;
  onRunAction: (
    key: string,
    url: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>
  ) => Promise<void>;
  onSelectPayslip: (entry: EmployeePayrollEntry) => void;
  onNavigateSection?: (section: 'documents') => void;
}

const CONTRACT_TYPES: HrContractType[] = [
  'CDI',
  'CDD',
  'Stagiaire',
  'Fonctionnaire',
  'Agent public (ECD/EFA)',
  'Consultant',
];

const ASSET_CATEGORIES: ServiceAsset['category'][] = [
  'Ordinateur / IT',
  'Moto / Véhicule',
  'Smartphone / Téléphonie',
  'Badge / Clés',
  'Accessoire / Équipement',
];

const ASSET_CONDITIONS: ServiceAsset['condition'][] = ['Neuf', 'Bon', 'Usagé', 'À réparer'];

function formatMinutesAsHours(mins: number): string {
  if (!mins || mins <= 0) return '0h 00';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}`;
}

export const HrManagementModule: React.FC<HrManagementModuleProps> = ({
  erpState,
  activeRoleName,
  hasInventoryModule,
  hasDocumentsModule = false,
  canCreate,
  canUpdate,
  busyAction,
  onRunAction,
  onSelectPayslip,
  onNavigateSection,
}) => {
  const [activeTab, setActiveTab] = useState<HrSubTab>('payroll');

  // --- TAB 1: EMPLOYEES & PAYROLL ---
  const [showEmpForm, setShowEmpForm] = useState(false);
  const [empName, setEmpName] = useState('');
  const [empDept, setEmpDept] = useState('Opérations');
  const [empTitle, setEmpTitle] = useState('');
  const [empContract, setEmpContract] = useState<HrContractType>('CDI');
  const [empPublicGrade, setEmpPublicGrade] = useState('');
  const [empStartDate, setEmpStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [empEndDate, setEmpEndDate] = useState('');
  const [empTrialDays, setEmpTrialDays] = useState('90');
  const [empGross, setEmpGross] = useState('1400000');
  const [empDeps, setEmpDeps] = useState('1');

  // --- TAB 2: POINTAGE (ATTENDANCE) ---
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [attDate, setAttDate] = useState(todayIso);
  const [attTime, setAttTime] = useState(() => new Date().toTimeString().slice(0, 5));
  const [badgeInput, setBadgeInput] = useState('');
  const [selectedEmpForScan, setSelectedEmpForScan] = useState('');
  const [showRulePanel, setShowRulePanel] = useState(false);

  const rule = erpState.attendanceRule || {
    scheduleStart: '08:00',
    scheduleEnd: '17:00',
    toleranceMinutes: 15,
  };
  const [ruleStart, setRuleStart] = useState(rule.scheduleStart);
  const [ruleEnd, setRuleEnd] = useState(rule.scheduleEnd);
  const [ruleTol, setRuleTol] = useState(String(rule.toleranceMinutes));

  // --- TAB 3: CONTRACTS & TERMINATION ---
  const [showContractForm, setShowContractForm] = useState(false);
  const [ctrEmpId, setCtrEmpId] = useState('');
  const [ctrType, setCtrType] = useState<HrContractType>('CDI');
  const [ctrPublicGrade, setCtrPublicGrade] = useState('');
  const [ctrStartDate, setCtrStartDate] = useState(todayIso);
  const [ctrEndDate, setCtrEndDate] = useState('');
  const [ctrTrialDays, setCtrTrialDays] = useState('90');
  const [ctrNotes, setCtrNotes] = useState('');

  const [editingContractId, setEditingContractId] = useState<string | null>(null);
  const [contractActionMode, setContractActionMode] = useState<'renew' | 'terminate'>('terminate');
  const [renewEndDate, setRenewEndDate] = useState('');
  const [termStatus, setTermStatus] = useState<'En passation' | 'Rupture / Clôturé'>('En passation');
  const [termReason, setTermReason] = useState('Fin de contrat / CDD');
  const [termDate, setTermDate] = useState(todayIso);
  const [termHandoverEmpId, setTermHandoverEmpId] = useState('');

  // --- TAB 4: SERVICE ASSETS & HANDOVER ---
  const [showAssetForm, setShowAssetForm] = useState(false);
  const [assetFilterEmployeeId, setAssetFilterEmployeeId] = useState<string>('ALL');
  const [assetFilterPolicy, setAssetFilterPolicy] = useState<string>('ALL');
  const [assetName, setAssetName] = useState('');
  const [assetCategory, setAssetCategory] = useState<ServiceAsset['category']>('Ordinateur / IT');
  const [assetSerial, setAssetSerial] = useState('');
  const [assetCondition, setAssetCondition] = useState<ServiceAsset['condition']>('Bon');
  const [assetPolicy, setAssetPolicy] = useState<ServiceAsset['returnPolicy']>('À rendre');
  const [assetAssignEmpId, setAssetAssignEmpId] = useState('');
  const [assetLinkedSku, setAssetLinkedSku] = useState('');
  const [assetDecrementStock, setAssetDecrementStock] = useState(false);
  const [assetNotes, setAssetNotes] = useState('');

  const [activeAssetModal, setActiveAssetModal] = useState<{
    id: string;
    mode: 'assign' | 'handover' | 'return';
  } | null>(null);
  const [modalTargetEmpId, setModalTargetEmpId] = useState('');
  const [modalCondition, setModalCondition] = useState<ServiceAsset['condition']>('Bon');
  const [modalNote, setModalNote] = useState('');
  const [modalRestockInv, setModalRestockInv] = useState(false);
  const [expandedAssetHistoryId, setExpandedAssetHistoryId] = useState<string | null>(null);

  const attendanceEvents = erpState.attendanceEvents || [];
  const attendanceRecords = erpState.attendanceRecords || [];
  const hrContracts = erpState.hrContracts || [];
  const serviceAssets = erpState.serviceAssets || [];

  const dateEvents = useMemo(
    () => attendanceEvents.filter((e) => e.date === attDate),
    [attendanceEvents, attDate]
  );

  const dateRecords = useMemo(
    () => attendanceRecords.filter((r) => r.date === attDate),
    [attendanceRecords, attDate]
  );

  const attendanceSummary = useMemo(() => {
    const present = dateRecords.filter((r) => r.status === 'present').length;
    const late = dateRecords.filter((r) => r.status === 'late').length;
    const incomplete = dateRecords.filter((r) => r.status === 'incomplete').length;
    const absent = dateRecords.filter((r) => r.status === 'absent').length;
    const entries = dateEvents.filter((e) => e.eventType === 'entry').length;
    const exits = dateEvents.filter((e) => e.eventType === 'exit').length;
    return { present, late, incomplete, absent, entries, exits };
  }, [dateRecords, dateEvents]);

  const assetsByEmployee = useMemo(() => {
    const map = new Map<string, ServiceAsset[]>();
    for (const ast of serviceAssets) {
      if (ast.assignedEmployeeId && ast.status === 'Attribué') {
        const list = map.get(ast.assignedEmployeeId) || [];
        list.push(ast);
        map.set(ast.assignedEmployeeId, list);
      }
    }
    return map;
  }, [serviceAssets]);

  const documentsById = useMemo(() => {
    const map = new Map<string, DocumentExchangeItem>();
    for (const doc of erpState.documents || []) {
      map.set(doc.id, doc);
    }
    return map;
  }, [erpState.documents]);

  const docsByEmployee = useMemo(() => {
    const map = new Map<string, DocumentExchangeItem[]>();
    for (const doc of erpState.documents || []) {
      if (doc.employeeId) {
        const list = map.get(doc.employeeId) || [];
        list.push(doc);
        map.set(doc.employeeId, list);
      }
    }
    return map;
  }, [erpState.documents]);

  const assetStats = useMemo(() => {
    const total = serviceAssets.length;
    const assignedReturnable = serviceAssets.filter(
      (a) => a.status === 'Attribué' && a.returnPolicy === 'À rendre'
    ).length;
    const available = serviceAssets.filter((a) => a.status === 'Disponible').length;
    const nonReturnable = serviceAssets.filter((a) => a.returnPolicy === 'Non restituable').length;
    return { total, assignedReturnable, available, nonReturnable };
  }, [serviceAssets]);

  const filteredAssets = useMemo(() => {
    return serviceAssets.filter((a) => {
      if (assetFilterEmployeeId !== 'ALL') {
        if (assetFilterEmployeeId === 'UNASSIGNED') {
          if (a.assignedEmployeeId) return false;
        } else if (a.assignedEmployeeId !== assetFilterEmployeeId) {
          return false;
        }
      }
      if (assetFilterPolicy === 'RETURNABLE' && a.returnPolicy !== 'À rendre') return false;
      if (assetFilterPolicy === 'NON_RETURNABLE' && a.returnPolicy !== 'Non restituable') return false;
      return true;
    });
  }, [serviceAssets, assetFilterEmployeeId, assetFilterPolicy]);

  const contractStats = useMemo(() => {
    const activeCount = hrContracts.filter(
      (c) => c.status === 'Actif' || c.status === 'Période d’essai'
    ).length;
    const publicCount = hrContracts.filter(
      (c) => c.contractType === 'Fonctionnaire' || c.contractType === 'Agent public (ECD/EFA)'
    ).length;
    const fixedTermCount = hrContracts.filter(
      (c) => c.contractType === 'CDD' || c.contractType === 'Stagiaire' || c.contractType === 'Stage'
    ).length;
    const pendingClearanceCount = hrContracts.filter((c) => {
      if (c.status !== 'En passation' && c.status !== 'Rupture / Clôturé') return false;
      const held = assetsByEmployee.get(c.employeeId) || [];
      return held.some((a) => a.returnPolicy === 'À rendre');
    }).length;
    return { activeCount, publicCount, fixedTermCount, pendingClearanceCount };
  }, [hrContracts, assetsByEmployee]);

  // --- HANDLERS ---
  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empName.trim() || !empTitle.trim()) return;
    await onRunAction('add-emp', '/api/v1/hr/employees', 'POST', {
      fullName: empName.trim(),
      department: empDept.trim(),
      jobTitle: empTitle.trim(),
      contractType: empContract,
      publicEquivalentGrade: empPublicGrade.trim() || undefined,
      startDate: empStartDate,
      endDate: empEndDate || undefined,
      trialPeriodDays: Number(empTrialDays || 0),
      grossSalaryMga: Number(empGross),
      dependents: Number(empDeps),
    });
    setEmpName('');
    setEmpTitle('');
    setEmpPublicGrade('');
    setEmpEndDate('');
    setShowEmpForm(false);
  };

  const handleScanAttendance = async (mode: 'auto' | 'entry' | 'exit') => {
    const empId = selectedEmpForScan || undefined;
    const needle = badgeInput.trim() || undefined;
    if (!empId && !needle) return;
    await onRunAction(`scan-${mode}`, '/api/v1/hr/attendance/scan', 'POST', {
      employeeId: empId,
      badgeOrMatricule: needle,
      eventType: mode === 'auto' ? undefined : mode,
      date: attDate,
      time: attTime,
      source: needle ? 'Badge / Matricule' : 'Manuel',
    });
    setBadgeInput('');
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    await onRunAction('save-att-rule', '/api/v1/hr/attendance/rule', 'PATCH', {
      scheduleStart: ruleStart,
      scheduleEnd: ruleEnd,
      toleranceMinutes: Number(ruleTol || 0),
      date: attDate,
    });
    setShowRulePanel(false);
  };

  const handleExportAttendanceCsv = () => {
    const header = [
      'Date',
      'Matricule',
      'Collaborateur',
      'Entrée',
      'Sortie',
      'Temps travaillé (min)',
      'Retard (min)',
      'Heures sup (min)',
      'Statut',
    ];
    const lines = [header.join(';')];
    for (const r of dateRecords) {
      lines.push(
        [
          r.date,
          r.employeeMatricule,
          `"${r.employeeName.replace(/"/g, '""')}"`,
          r.firstEntry || '',
          r.lastExit || '',
          String(r.workedMinutes),
          String(r.lateMinutes),
          String(r.overtimeMinutes),
          `"${r.statusLabel.replace(/"/g, '""')}"`,
        ].join(';')
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pointage-${attDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCreateContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ctrEmpId) return;
    await onRunAction('add-contract', '/api/v1/hr/contracts', 'POST', {
      employeeId: ctrEmpId,
      contractType: ctrType,
      publicEquivalentGrade: ctrPublicGrade.trim() || undefined,
      startDate: ctrStartDate,
      endDate: ctrEndDate || undefined,
      trialPeriodDays: Number(ctrTrialDays || 0),
      status: Number(ctrTrialDays || 0) > 0 && ctrType !== 'Fonctionnaire' ? 'Période d’essai' : 'Actif',
      notes: ctrNotes.trim() || undefined,
    });
    setCtrPublicGrade('');
    setCtrEndDate('');
    setCtrNotes('');
    setShowContractForm(false);
  };

  const handleSubmitContractUpdate = async (e: React.FormEvent, ctr: HrContract) => {
    e.preventDefault();
    if (contractActionMode === 'renew') {
      await onRunAction(`ctr-renew-${ctr.id}`, `/api/v1/hr/contracts/${ctr.id}`, 'PATCH', {
        action: 'renew',
        endDate: renewEndDate || undefined,
      });
    } else {
      await onRunAction(`ctr-term-${ctr.id}`, `/api/v1/hr/contracts/${ctr.id}`, 'PATCH', {
        status: termStatus,
        terminationReason: termReason.trim(),
        terminationDate: termDate,
        handoverToEmployeeId: termHandoverEmpId || undefined,
      });
    }
    setEditingContractId(null);
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetName.trim()) return;
    await onRunAction('add-asset', '/api/v1/hr/assets', 'POST', {
      name: assetName.trim(),
      category: assetCategory,
      serialOrPlate: assetSerial.trim() || undefined,
      condition: assetCondition,
      returnPolicy: assetPolicy,
      assignedEmployeeId: assetAssignEmpId || undefined,
      linkedInventorySku: hasInventoryModule && assetLinkedSku ? assetLinkedSku : undefined,
      decrementInventory: hasInventoryModule && assetLinkedSku ? assetDecrementStock : false,
      notes: assetNotes.trim() || undefined,
    });
    setAssetName('');
    setAssetSerial('');
    setAssetNotes('');
    setAssetLinkedSku('');
    setAssetDecrementStock(false);
    setShowAssetForm(false);
  };

  const handleSubmitAssetModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAssetModal) return;
    if (activeAssetModal.mode === 'return') {
      await onRunAction(`ast-ret-${activeAssetModal.id}`, `/api/v1/hr/assets/${activeAssetModal.id}/return`, 'PATCH', {
        condition: modalCondition,
        note: modalNote.trim() || undefined,
        restockInventory: modalRestockInv,
      });
    } else {
      if (!modalTargetEmpId) return;
      await onRunAction(`ast-asg-${activeAssetModal.id}`, `/api/v1/hr/assets/${activeAssetModal.id}/assign`, 'PATCH', {
        employeeId: modalTargetEmpId,
        isHandover: activeAssetModal.mode === 'handover',
        condition: modalCondition,
        note: modalNote.trim() || undefined,
      });
    }
    setActiveAssetModal(null);
    setModalNote('');
    setModalTargetEmpId('');
    setModalRestockInv(false);
  };

  const openAssetsForEmployee = (employeeId: string) => {
    setAssetFilterEmployeeId(employeeId);
    setAssetFilterPolicy('RETURNABLE');
    setActiveTab('assets');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">
            Ressources humaines &amp; Paie Malgache
          </h2>
          <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
            Paie CNaPS/OSTIE/IRSA, pointage des présences, contrats public/privé et matériel de service.
          </p>
        </div>

        {activeTab === 'payroll' &&
          (canCreate ? (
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
              <Lock className="w-3.5 h-3.5" /> Lecture seule (rôle {activeRoleName})
            </span>
          ))}

        {activeTab === 'contracts' && canCreate && (
          <button
            type="button"
            onClick={() => {
              setCtrEmpId(erpState.employees[0]?.id || '');
              setShowContractForm((v) => !v);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nouveau contrat RH
          </button>
        )}

        {activeTab === 'assets' && canCreate && (
          <button
            type="button"
            onClick={() => setShowAssetForm((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Enregistrer un matériel de service
          </button>
        )}
      </div>

      {/* Sub-navigation Tabs inside RH */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#e9e2d4] dark:border-white/10 pb-3">
        {(
          [
            {
              id: 'payroll',
              label: `Effectifs & Paie (${erpState.employees.length})`,
              icon: Users,
            },
            {
              id: 'attendance',
              label: `Pointage (${dateEvents.length})`,
              icon: Clock,
            },
            {
              id: 'contracts',
              label: `Contrats & Ruptures (${hrContracts.length})`,
              icon: Briefcase,
            },
            {
              id: 'assets',
              label: `Matériel de service & Passation (${serviceAssets.length})`,
              icon: Laptop,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#24180f] text-[#fefcf4] dark:bg-[#ef6c22] dark:text-[#1a0b05]'
                  : 'bg-[#fcf7e8] dark:bg-[#1e1712] text-[#706052] dark:text-[#ada393] hover:text-[#24180f] dark:hover:text-[#f6f2e7] border border-[#e9e2d4] dark:border-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: EFFECTIFS & PAIE                                             */}
      {/* =================================================================== */}
      {activeTab === 'payroll' && (
        <div className="space-y-6">
          {showEmpForm && canCreate && (
            <form
              onSubmit={handleCreateEmployee}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
            >
              <div className="text-sm font-bold">
                Nouveau dossier collaborateur &amp; contrat initial
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
                  <label className="block text-xs font-medium mb-1">Département / Service</label>
                  <input
                    required
                    value={empDept}
                    onChange={(e) => setEmpDept(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Poste / Fonction</label>
                  <input
                    required
                    value={empTitle}
                    onChange={(e) => setEmpTitle(e.target.value)}
                    placeholder="ex: Technicien terrain"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Type de contrat</label>
                  <select
                    value={empContract}
                    onChange={(e) => {
                      const next = e.target.value as HrContractType;
                      setEmpContract(next);
                      if (next === 'Stagiaire' || next === 'Fonctionnaire') {
                        setEmpTrialDays('0');
                      }
                    }}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  >
                    {CONTRACT_TYPES.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </select>
                </div>

                {(empContract === 'Fonctionnaire' || empContract === 'Agent public (ECD/EFA)') && (
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Corps / Grade / Indice (Public)
                    </label>
                    <input
                      value={empPublicGrade}
                      onChange={(e) => setEmpPublicGrade(e.target.value)}
                      placeholder="ex: Catégorie III · EFA"
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium mb-1">Date de prise de poste</label>
                  <input
                    type="date"
                    value={empStartDate}
                    onChange={(e) => setEmpStartDate(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>

                {(empContract === 'CDD' ||
                  empContract === 'Stagiaire' ||
                  empContract === 'Consultant' ||
                  empContract === 'Agent public (ECD/EFA)') && (
                  <div>
                    <label className="block text-xs font-medium mb-1">Date de fin prévue</label>
                    <input
                      type="date"
                      value={empEndDate}
                      onChange={(e) => setEmpEndDate(e.target.value)}
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium mb-1">
                    Salaire Brut (Ar) &amp; Pers. à charge
                  </label>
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

                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={busyAction === 'add-emp'}
                    className="w-full rounded-lg bg-[#c2400c] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
                  >
                    Enregistrer le dossier
                  </button>
                </div>
              </div>
            </form>
          )}

          {erpState.employees.length === 0 ? (
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center text-sm text-[#706052] dark:text-[#ada393]">
              Aucun employé ou agent enregistré dans {erpState.name}. Ajoutez un premier collaborateur ci-dessus.
            </div>
          ) : (
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-left">
                <thead>
                  <tr className="border-b border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] text-[#706052] dark:text-[#ada393]">
                    <th className="px-4 py-3 font-medium">Matricule</th>
                    <th className="px-4 py-3 font-medium">Collaborateur</th>
                    <th className="px-4 py-3 font-medium">Contrat &amp; Statut</th>
                    <th className="px-4 py-3 font-medium text-right">Brut MGA</th>
                    <th className="px-4 py-3 font-medium text-right">IRSA</th>
                    <th className="px-4 py-3 font-medium text-right">Net à payer</th>
                    <th className="px-4 py-3 font-medium text-right">Bulletin</th>
                  </tr>
                </thead>
                <PaginatedTableBody columnCount={7} resetKey={erpState.employees.length}>
                  {erpState.employees.map((emp) => {
                    const pay = erpState.payrollByEmployee.find((p) => p.employeeId === emp.id);
                    const heldAssets = (assetsByEmployee.get(emp.id) || []).length;
                    const empDocs = docsByEmployee.get(emp.id) || [];
                    return (
                      <tr key={emp.id} className="hover:bg-[#fcf7e8]/50 dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-3 font-mono font-semibold">{emp.matricule}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium">{emp.fullName}</div>
                          <div className="text-xs text-[#706052] dark:text-[#ada393] flex flex-wrap items-center gap-2">
                            <span>
                              {emp.department} · {emp.jobTitle}
                              {heldAssets > 0 ? ` · ${heldAssets} matériel(s)` : ''}
                            </span>
                            {hasDocumentsModule && empDocs.length > 0 && (
                              <button
                                type="button"
                                onClick={() => onNavigateSection?.('documents')}
                                className="inline-flex items-center gap-1 rounded bg-[#c2400c]/10 dark:bg-[#ef6c22]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#124c2a] dark:text-[#4da46b] hover:underline cursor-pointer"
                              >
                                <FileCheck2 className="w-3 h-3" />
                                {empDocs.length} doc(s) RH
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center rounded-md border border-[#e9e2d4] dark:border-white/15 bg-[#fcf7e8] dark:bg-[#140e0a] px-2 py-0.5 text-[11px] font-semibold">
                              {emp.contractType}
                            </span>
                            {emp.status === 'inactive' && (
                              <span className="text-[11px] font-semibold text-[#c6001e]">
                                Clôturé
                              </span>
                            )}
                          </div>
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
                              onClick={() => onSelectPayslip(pay)}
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
                </PaginatedTableBody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: POINTAGE (inspired by Misaina23/pointage)                    */}
      {/* =================================================================== */}
      {activeTab === 'attendance' && (
        <div className="space-y-6">
          {/* KPIs du jour */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="flex items-center justify-between text-xs text-[#706052] dark:text-[#ada393]">
                <span>Présents (à l’heure)</span>
                <UserCheck className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                {attendanceSummary.present}
              </div>
              <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                {attendanceSummary.absent} absent(s) · {attendanceSummary.incomplete} incomplet(s)
              </div>
            </div>

            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="flex items-center justify-between text-xs text-[#706052] dark:text-[#ada393]">
                <span>Retards (&gt; {rule.toleranceMinutes} min)</span>
                <Clock className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
                {attendanceSummary.late}
              </div>
              <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                Horaire réf. {rule.scheduleStart}–{rule.scheduleEnd}
              </div>
            </div>

            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="flex items-center justify-between text-xs text-[#706052] dark:text-[#ada393]">
                <span>Entrées enregistrées</span>
                <LogIn className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
                {attendanceSummary.entries}
              </div>
              <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">Date : {attDate}</div>
            </div>

            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="flex items-center justify-between text-xs text-[#706052] dark:text-[#ada393]">
                <span>Sorties enregistrées</span>
                <LogOut className="w-4 h-4 text-[#706052] dark:text-[#ada393]" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
                {attendanceSummary.exits}
              </div>
              <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                {dateEvents.length} événement(s) au journal
              </div>
            </div>
          </div>

          {/* Barre de pointage rapide + règle horaire */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold">
                    Enregistrement de pointage (Badge / Matricule ou Collaborateur)
                  </h3>
                  <p className="text-xs text-[#706052] dark:text-[#ada393]">
                    En mode automatique, le 1er scan enregistre une Entrée et le suivant une Sortie.
                  </p>
                </div>
                {canUpdate && (
                  <button
                    type="button"
                    onClick={() => {
                      setRuleStart(rule.scheduleStart);
                      setRuleEnd(rule.scheduleEnd);
                      setRuleTol(String(rule.toleranceMinutes));
                      setShowRulePanel((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 px-3 py-1.5 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Règle horaire ({rule.scheduleStart} · ±{rule.toleranceMinutes}m)
                  </button>
                )}
              </div>

              {showRulePanel && canUpdate && (
                <form
                  onSubmit={handleSaveRule}
                  className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#140e0a] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs font-medium mb-1">Heure d’arrivée réf.</label>
                    <input
                      type="time"
                      value={ruleStart}
                      onChange={(e) => setRuleStart(e.target.value)}
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Heure de départ réf.</label>
                    <input
                      type="time"
                      value={ruleEnd}
                      onChange={(e) => setRuleEnd(e.target.value)}
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Tolérance retard (min)</label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={ruleTol}
                      onChange={(e) => setRuleTol(e.target.value)}
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 text-sm font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyAction === 'save-att-rule'}
                    className="rounded-lg bg-[#c2400c] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Appliquer la règle
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium mb-1">
                    N° Matricule ou Nom (scan badge)
                  </label>
                  <input
                    value={badgeInput}
                    onChange={(e) => setBadgeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && canCreate) {
                        e.preventDefault();
                        void handleScanAttendance('auto');
                      }
                    }}
                    placeholder="ex: MH-001"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium mb-1">Ou sélectionner un agent</label>
                  <select
                    value={selectedEmpForScan}
                    onChange={(e) => setSelectedEmpForScan(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  >
                    <option value="">-- Choisir un collaborateur --</option>
                    {erpState.employees
                      .filter((e) => e.status !== 'inactive')
                      .map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.matricule} · {emp.fullName}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Date</label>
                  <input
                    type="date"
                    value={attDate}
                    onChange={(e) => setAttDate(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 py-2 text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Heure</label>
                  <input
                    type="time"
                    value={attTime}
                    onChange={(e) => setAttTime(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              {canCreate && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={(!badgeInput.trim() && !selectedEmpForScan) || busyAction?.startsWith('scan-')}
                    onClick={() => void handleScanAttendance('auto')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] disabled:opacity-50 cursor-pointer"
                  >
                    <BadgeCheck className="w-4 h-4" />
                    Pointer (Auto)
                  </button>
                  <button
                    type="button"
                    disabled={(!badgeInput.trim() && !selectedEmpForScan) || busyAction?.startsWith('scan-')}
                    onClick={() => void handleScanAttendance('entry')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2400c] text-white px-3.5 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Entrée
                  </button>
                  <button
                    type="button"
                    disabled={(!badgeInput.trim() && !selectedEmpForScan) || busyAction?.startsWith('scan-')}
                    onClick={() => void handleScanAttendance('exit')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fcf7e8] dark:bg-[#140e0a] px-3.5 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sortie
                  </button>
                </div>
              )}
            </div>

            {/* Journal des événements du jour */}
            <div className="lg:col-span-4 rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold">Journal des scans ({attDate})</h3>
                <span className="font-mono text-xs text-[#706052] dark:text-[#ada393]">
                  {dateEvents.length} évts
                </span>
              </div>
              {dateEvents.length === 0 ? (
                <p className="text-xs text-[#706052] dark:text-[#ada393] py-6 text-center">
                  Aucun pointage enregistré pour le {attDate}.
                </p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {dateEvents.slice(0, 15).map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">
                          {ev.employeeMatricule} · {ev.employeeName}
                        </div>
                        <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                          {ev.source} · par {ev.recordedBy}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            ev.eventType === 'entry'
                              ? 'bg-[#124c2a]/15 text-[#124c2a] dark:text-[#4da46b]'
                              : 'bg-[#c2400c]/15 text-[#c2400c] dark:text-[#ef6c22]'
                          }`}
                        >
                          {ev.eventType === 'entry' ? 'Entrée' : 'Sortie'}
                        </span>
                        <div className="font-mono font-semibold mt-0.5">{ev.time}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Tableau récapitulatif des présences */}
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e]">
              <div>
                <h3 className="font-display text-sm font-bold">
                  Historique des présences — {attDate}
                </h3>
                <p className="text-[11px] text-[#706052] dark:text-[#ada393]">
                  Calcul automatique des retards, durées travaillées et heures supplémentaires.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canUpdate && (
                  <button
                    type="button"
                    onClick={() =>
                      void onRunAction('recompute-att', '/api/v1/hr/attendance/recompute', 'POST', {
                        date: attDate,
                      })
                    }
                    disabled={busyAction === 'recompute-att'}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Recalculer la journée
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportAttendanceCsv}
                  disabled={dateRecords.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exporter CSV
                </button>
              </div>
            </div>

            {dateRecords.length === 0 ? (
              <div className="p-8 text-center text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
                Aucune fiche calculée pour cette date. Enregistrez un pointage ou cliquez sur « Recalculer la journée ».
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm text-left">
                  <thead>
                    <tr className="border-b border-[#e9e2d4] dark:border-white/10 text-[#706052] dark:text-[#ada393]">
                      <th className="px-4 py-3 font-medium">Employé</th>
                      <th className="px-4 py-3 font-medium">Entrée</th>
                      <th className="px-4 py-3 font-medium">Sortie</th>
                      <th className="px-4 py-3 font-medium text-right">Travaillé</th>
                      <th className="px-4 py-3 font-medium text-right">Retard / H. Sup</th>
                      <th className="px-4 py-3 font-medium text-right">Statut</th>
                    </tr>
                  </thead>
                  <PaginatedTableBody columnCount={6} resetKey={attDate}>
                    {dateRecords.map((rec) => {
                      const badgeClass =
                        rec.status === 'present'
                          ? 'bg-[#124c2a]/15 text-[#124c2a] dark:text-[#4da46b]'
                          : rec.status === 'late' || rec.status === 'absent'
                            ? 'bg-[#c6001e]/15 text-[#c6001e]'
                            : rec.status === 'incomplete'
                              ? 'bg-[#c2400c]/15 text-[#c2400c] dark:text-[#ef6c22]'
                              : 'bg-[#f6f2e7] dark:bg-[#2a221d] text-[#706052] dark:text-[#ada393]';
                      return (
                        <tr key={rec.id}>
                          <td className="px-4 py-3">
                            <div className="font-medium">{rec.employeeName}</div>
                            <div className="font-mono text-[11px] text-[#706052] dark:text-[#ada393]">
                              {rec.employeeMatricule}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono">
                            <div>{rec.firstEntry || '—'}</div>
                            {rec.entryRecordedBy && (
                              <div className="font-sans text-[11px] text-[#706052] dark:text-[#ada393]">
                                {rec.entryRecordedBy}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono">
                            <div>{rec.lastExit || '—'}</div>
                            {rec.exitRecordedBy && (
                              <div className="font-sans text-[11px] text-[#706052] dark:text-[#ada393]">
                                {rec.exitRecordedBy}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {formatMinutesAsHours(rec.workedMinutes)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                            {rec.lateMinutes > 0 ? (
                              <span className="text-[#c6001e]">-{rec.lateMinutes}m</span>
                            ) : (
                              <span className="text-[#706052]">0m</span>
                            )}
                            {' · '}
                            {rec.overtimeMinutes > 0 ? (
                              <span className="text-[#124c2a] dark:text-[#4da46b]">
                                +{rec.overtimeMinutes}m
                              </span>
                            ) : (
                              <span className="text-[#706052]">0m</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span
                              className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}
                            >
                              {rec.statusLabel}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </PaginatedTableBody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: CONTRATS RH (PRIVÉ & PUBLIC) & RUPTURES / PASSATION          */}
      {/* =================================================================== */}
      {activeTab === 'contracts' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="text-xs text-[#706052] dark:text-[#ada393]">Contrats actifs / essai</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                {contractStats.activeCount}
              </div>
            </div>
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="text-xs text-[#706052] dark:text-[#ada393]">CDD &amp; Stagiaires</div>
              <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
                {contractStats.fixedTermCount}
              </div>
            </div>
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="text-xs text-[#706052] dark:text-[#ada393]">Fonction publique / État</div>
              <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
                {contractStats.publicCount}
              </div>
            </div>
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="text-xs text-[#706052] dark:text-[#ada393]">Quitus matériel requis</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
                {contractStats.pendingClearanceCount}
              </div>
            </div>
          </div>

          {showContractForm && canCreate && (
            <form
              onSubmit={handleCreateContract}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
            >
              <div className="text-sm font-bold">
                Établir un contrat ou un acte d’engagement RH
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Collaborateur / Agent</label>
                  <select
                    required
                    value={ctrEmpId}
                    onChange={(e) => setCtrEmpId(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  >
                    <option value="">-- Sélectionner --</option>
                    {erpState.employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.matricule} · {emp.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Type de contrat</label>
                  <select
                    value={ctrType}
                    onChange={(e) => setCtrType(e.target.value as HrContractType)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  >
                    {CONTRACT_TYPES.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Équivalent public / Grade (optionnel)
                  </label>
                  <input
                    value={ctrPublicGrade}
                    onChange={(e) => setCtrPublicGrade(e.target.value)}
                    placeholder="ex: Titulaire Cat. IV / EFA"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Période d’essai (jours)</label>
                  <input
                    type="number"
                    min={0}
                    value={ctrTrialDays}
                    onChange={(e) => setCtrTrialDays(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Date de début</label>
                  <input
                    type="date"
                    required
                    value={ctrStartDate}
                    onChange={(e) => setCtrStartDate(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Date de fin (CDD / Stage)</label>
                  <input
                    type="date"
                    value={ctrEndDate}
                    onChange={(e) => setCtrEndDate(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Observation</label>
                  <input
                    value={ctrNotes}
                    onChange={(e) => setCtrNotes(e.target.value)}
                    placeholder="Référence arrêté / convention"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={busyAction === 'add-contract' || !ctrEmpId}
                    className="w-full rounded-lg bg-[#c2400c] text-white px-4 py-2 text-sm font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    Créer le contrat
                  </button>
                </div>
              </div>
            </form>
          )}

          {hrContracts.length === 0 ? (
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center text-sm text-[#706052] dark:text-[#ada393]">
              Aucun contrat RH enregistré. Créez un collaborateur ou cliquez sur « Nouveau contrat RH ».
            </div>
          ) : (
            <div className="space-y-4">
              {hrContracts.map((ctr) => {
                const heldAssets = assetsByEmployee.get(ctr.employeeId) || [];
                const returnableHeld = heldAssets.filter((a) => a.returnPolicy === 'À rendre');
                const needsClearance =
                  (ctr.status === 'En passation' || ctr.status === 'Rupture / Clôturé') &&
                  returnableHeld.length > 0;
                const isEditing = editingContractId === ctr.id;
                const linkedDoc = ctr.linkedDocumentId ? documentsById.get(ctr.linkedDocumentId) : undefined;

                return (
                  <div
                    key={ctr.id}
                    className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#c2400c] dark:text-[#ef6c22]">
                            {ctr.reference}
                          </span>
                          <span className="font-display text-base font-bold">
                            {ctr.employeeName}
                          </span>
                          <span className="font-mono text-xs text-[#706052] dark:text-[#ada393]">
                            ({ctr.employeeMatricule})
                          </span>
                          <span className="rounded-md border border-[#e9e2d4] dark:border-white/15 bg-[#fcf7e8] dark:bg-[#140e0a] px-2 py-0.5 text-[11px] font-semibold">
                            {ctr.contractType}
                            {ctr.publicEquivalentGrade ? ` · ${ctr.publicEquivalentGrade}` : ''}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              ctr.status === 'Actif'
                                ? 'bg-[#124c2a]/15 text-[#124c2a] dark:text-[#4da46b]'
                                : ctr.status === 'Rupture / Clôturé'
                                  ? 'bg-[#c6001e]/15 text-[#c6001e]'
                                  : 'bg-[#c2400c]/15 text-[#c2400c] dark:text-[#ef6c22]'
                            }`}
                          >
                            {ctr.status}
                          </span>
                          {hasDocumentsModule && (ctr.linkedDocumentRef || linkedDoc) && (
                            <button
                              type="button"
                              onClick={() => onNavigateSection?.('documents')}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold cursor-pointer ${
                                linkedDoc?.status === 'Signé & Tamponné'
                                  ? 'bg-[#c2400c]/15 text-[#124c2a] dark:text-[#4da46b]'
                                  : 'bg-[#c2400c]/15 text-[#c2400c] dark:text-[#ef6c22]'
                              }`}
                            >
                              <FileCheck2 className="w-3 h-3" />
                              {ctr.linkedDocumentRef || linkedDoc?.reference} · {linkedDoc?.status || 'Lié'}
                            </button>
                          )}
                        </div>

                        <div className="text-xs text-[#706052] dark:text-[#ada393] flex flex-wrap gap-x-4 gap-y-1">
                          <span>
                            Début : <strong className="font-mono">{ctr.startDate}</strong>
                          </span>
                          <span>
                            Fin : <strong className="font-mono">{ctr.endDate || 'Indéterminée'}</strong>
                          </span>
                          <span>Essai : {ctr.trialPeriodDays} j</span>
                          {ctr.renewalCount > 0 && <span>Renouvellements : {ctr.renewalCount}</span>}
                          {ctr.terminationReason && (
                            <span className="text-[#c6001e]">
                              Motif : {ctr.terminationReason}
                              {ctr.terminationDate ? ` (${ctr.terminationDate})` : ''}
                            </span>
                          )}
                          {ctr.handoverToEmployeeName && (
                            <span>Passation vers : {ctr.handoverToEmployeeName}</span>
                          )}
                        </div>
                      </div>

                      {canUpdate && (
                        <div className="flex flex-wrap items-center gap-2">
                          {!ctr.linkedDocumentId && hasDocumentsModule && (
                            <button
                              type="button"
                              disabled={busyAction === `ctr-sign-${ctr.id}`}
                              onClick={() =>
                                void onRunAction(
                                  `ctr-sign-${ctr.id}`,
                                  `/api/v1/hr/contracts/${ctr.id}/send-to-sign`,
                                  'POST',
                                  {}
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#c2400c] text-white px-3 py-1.5 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                            >
                              <PenTool className="w-3.5 h-3.5" />
                              DocuSign / Faire signer
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingContractId(isEditing && contractActionMode === 'renew' ? null : ctr.id);
                              setContractActionMode('renew');
                              setRenewEndDate(ctr.endDate || '');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#e9e2d4] dark:border-white/15 px-3 py-1.5 text-xs font-semibold hover:border-[#124c2a] cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Renouveler
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingContractId(
                                isEditing && contractActionMode === 'terminate' ? null : ctr.id
                              );
                              setContractActionMode('terminate');
                              setTermStatus(
                                ctr.status === 'Rupture / Clôturé' ? 'Rupture / Clôturé' : 'En passation'
                              );
                              setTermReason(ctr.terminationReason || 'Fin de CDD / Stage');
                              setTermDate(ctr.terminationDate || todayIso);
                              setTermHandoverEmpId(ctr.handoverToEmployeeId || '');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#c2400c]/40 px-3 py-1.5 text-xs font-semibold text-[#c2400c] dark:text-[#ef6c22] hover:bg-[#c2400c]/10 cursor-pointer"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            Passation / Rupture
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Alerte Quitus matériel liée au contrat */}
                    {heldAssets.length > 0 && (
                      <div
                        className={`rounded-lg border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
                          needsClearance
                            ? 'border-[#c6001e]/40 bg-[#c6001e]/10 text-[#c6001e]'
                            : 'border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#140e0a]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {needsClearance ? (
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                          ) : (
                            <Laptop className="w-4 h-4 shrink-0 text-[#706052]" />
                          )}
                          <span>
                            {needsClearance
                              ? `Quitus matériel incomplet : ${returnableHeld.length} matériel(s) de service « À rendre » encore détenu(s) (${returnableHeld.map((a) => a.name).join(', ')}).`
                              : `${heldAssets.length} matériel(s) de service actuellement attribué(s) (${returnableHeld.length} à rendre en fin de mission).`}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openAssetsForEmployee(ctr.employeeId)}
                          className="font-semibold underline underline-offset-4 cursor-pointer shrink-0"
                        >
                          Gérer restitution / passation
                        </button>
                      </div>
                    )}

                    {/* Inline form Renouvellement ou Rupture / Passation */}
                    {isEditing && (
                      <form
                        onSubmit={(e) => void handleSubmitContractUpdate(e, ctr)}
                        className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#140e0a] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
                      >
                        {contractActionMode === 'renew' ? (
                          <>
                            <div className="sm:col-span-2">
                              <label className="block text-xs font-medium mb-1">
                                Nouvelle date de fin (laisser vide si CDI / Titulaire)
                              </label>
                              <input
                                type="date"
                                value={renewEndDate}
                                onChange={(e) => setRenewEndDate(e.target.value)}
                                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm font-mono"
                              />
                            </div>
                            <button
                              type="submit"
                              className="rounded-lg bg-[#c2400c] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                            >
                              Confirmer le renouvellement
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingContractId(null)}
                              className="rounded-lg border border-[#e9e2d4] dark:border-white/15 px-4 py-2 text-xs font-semibold cursor-pointer"
                            >
                              Annuler
                            </button>
                          </>
                        ) : (
                          <>
                            <div>
                              <label className="block text-xs font-medium mb-1">Statut</label>
                              <select
                                value={termStatus}
                                onChange={(e) =>
                                  setTermStatus(
                                    e.target.value as 'En passation' | 'Rupture / Clôturé'
                                  )
                                }
                                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                              >
                                <option value="En passation">En passation</option>
                                <option value="Rupture / Clôturé">Rupture / Clôturé</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-medium mb-1">Motif</label>
                              <input
                                required
                                value={termReason}
                                onChange={(e) => setTermReason(e.target.value)}
                                placeholder="Fin de CDD, Démission, Mutation..."
                                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium mb-1">
                                Remplaçant (passation)
                              </label>
                              <select
                                value={termHandoverEmpId}
                                onChange={(e) => setTermHandoverEmpId(e.target.value)}
                                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                              >
                                <option value="">Aucun / Restitution au parc</option>
                                {erpState.employees
                                  .filter((e) => e.id !== ctr.employeeId && e.status !== 'inactive')
                                  .map((e) => (
                                    <option key={e.id} value={e.id}>
                                      {e.matricule} · {e.fullName}
                                    </option>
                                  ))}
                              </select>
                            </div>
                            <div className="flex gap-2">
                              <button
                                type="submit"
                                className="flex-1 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-3 py-2 text-xs font-semibold cursor-pointer"
                              >
                                Enregistrer
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingContractId(null)}
                                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 px-3 py-2 text-xs font-semibold cursor-pointer"
                              >
                                Fermer
                              </button>
                            </div>
                          </>
                        )}
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: MATÉRIEL DE SERVICE & PASSATION (AUTONOME DANS RH)          */}
      {/* =================================================================== */}
      {activeTab === 'assets' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="text-xs text-[#706052] dark:text-[#ada393]">Parc de service RH</div>
              <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
                {assetStats.total}
              </div>
              <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                Autonome (sans module Achats requis)
              </div>
            </div>
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="text-xs text-[#706052] dark:text-[#ada393]">Attribués (À rendre)</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
                {assetStats.assignedReturnable}
              </div>
            </div>
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="text-xs text-[#706052] dark:text-[#ada393]">Disponibles au parc RH</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                {assetStats.available}
              </div>
            </div>
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="text-xs text-[#706052] dark:text-[#ada393]">Non restituables</div>
              <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
                {assetStats.nonReturnable}
              </div>
            </div>
          </div>

          {/* Filtres rapides */}
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={assetFilterEmployeeId}
              onChange={(e) => setAssetFilterEmployeeId(e.target.value)}
              className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-xs font-medium"
            >
              <option value="ALL">Tous les détenteurs</option>
              <option value="UNASSIGNED">Parc RH (Non attribué / Clôturé)</option>
              {erpState.employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.matricule} · {e.fullName}
                </option>
              ))}
            </select>
            <select
              value={assetFilterPolicy}
              onChange={(e) => setAssetFilterPolicy(e.target.value)}
              className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-xs font-medium"
            >
              <option value="ALL">Toutes règles (À rendre &amp; Non restituable)</option>
              <option value="RETURNABLE">Uniquement « À rendre »</option>
              <option value="NON_RETURNABLE">Uniquement « Non restituable »</option>
            </select>
          </div>

          {showAssetForm && canCreate && (
            <form
              onSubmit={handleCreateAsset}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
            >
              <div className="text-sm font-bold">
                Nouvelle dotation / matériel utilisé en service
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Désignation</label>
                  <input
                    required
                    value={assetName}
                    onChange={(e) => setAssetName(e.target.value)}
                    placeholder="ex: PC Portable Dell / Moto service"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Catégorie</label>
                  <select
                    value={assetCategory}
                    onChange={(e) => setAssetCategory(e.target.value as ServiceAsset['category'])}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  >
                    {ASSET_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    N° Série / Immat. / Patrimoine
                  </label>
                  <input
                    value={assetSerial}
                    onChange={(e) => setAssetSerial(e.target.value)}
                    placeholder="ex: SN-88412 / 4421-TAN"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Règle en fin de contrat</label>
                  <select
                    value={assetPolicy}
                    onChange={(e) => setAssetPolicy(e.target.value as ServiceAsset['returnPolicy'])}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  >
                    <option value="À rendre">À rendre (restitution / passation)</option>
                    <option value="Non restituable">Non restituable (accessoire acquis)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">État initial</label>
                  <select
                    value={assetCondition}
                    onChange={(e) => setAssetCondition(e.target.value as ServiceAsset['condition'])}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  >
                    {ASSET_CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Attribuer à (optionnel)</label>
                  <select
                    value={assetAssignEmpId}
                    onChange={(e) => setAssetAssignEmpId(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  >
                    <option value="">Laisser disponible au parc RH</option>
                    {erpState.employees
                      .filter((e) => e.status !== 'inactive')
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.matricule} · {e.fullName}
                        </option>
                      ))}
                  </select>
                </div>

                {/* Pont optionnel vers Achats & Stocks uniquement si le module est activé */}
                {hasInventoryModule && erpState.inventory.length > 0 && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium mb-1">
                      Lien optionnel Achats &amp; Stocks (si issu du magasin)
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <select
                        value={assetLinkedSku}
                        onChange={(e) => setAssetLinkedSku(e.target.value)}
                        className="flex-1 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                      >
                        <option value="">Aucun (patrimoine autonome RH)</option>
                        {erpState.inventory.map((item) => (
                          <option key={item.id} value={item.sku}>
                            {item.sku} · {item.name} (Stock: {item.quantityOnHand})
                          </option>
                        ))}
                      </select>
                      {assetLinkedSku && (
                        <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={assetDecrementStock}
                            onChange={(e) => setAssetDecrementStock(e.target.checked)}
                          />
                          Sortie stock (-1)
                        </label>
                      )}
                    </div>
                  </div>
                )}

                <div className="sm:col-span-2 flex items-end gap-2">
                  <input
                    value={assetNotes}
                    onChange={(e) => setAssetNotes(e.target.value)}
                    placeholder="Accessoires fournis (chargeur, casque moto, housse...)"
                    className="flex-1 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busyAction === 'add-asset'}
                    className="rounded-lg bg-[#c2400c] text-white px-4 py-2 text-sm font-semibold cursor-pointer shrink-0"
                  >
                    Enregistrer
                  </button>
                </div>
              </div>
            </form>
          )}

          {filteredAssets.length === 0 ? (
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center text-sm text-[#706052] dark:text-[#ada393]">
              Aucun matériel de service enregistré selon ce filtre.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAssets.map((ast) => {
                const isModalOpen = activeAssetModal?.id === ast.id;
                const isHistoryOpen = expandedAssetHistoryId === ast.id;
                const linkedDoc = ast.linkedDocumentId ? documentsById.get(ast.linkedDocumentId) : undefined;

                return (
                  <div
                    key={ast.id}
                    className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#c2400c] dark:text-[#ef6c22]">
                            {ast.assetCode}
                          </span>
                          <span className="font-display text-sm sm:text-base font-bold">
                            {ast.name}
                          </span>
                          <span className="rounded-md border border-[#e9e2d4] dark:border-white/15 bg-[#fcf7e8] dark:bg-[#140e0a] px-2 py-0.5 text-[11px] font-medium">
                            {ast.category}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              ast.returnPolicy === 'À rendre'
                                ? 'bg-[#c2400c]/15 text-[#c2400c] dark:text-[#ef6c22]'
                                : 'bg-[#f6f2e7] dark:bg-[#2a221d] text-[#706052] dark:text-[#ada393]'
                            }`}
                          >
                            {ast.returnPolicy}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              ast.status === 'Disponible'
                                ? 'bg-[#124c2a]/15 text-[#124c2a] dark:text-[#4da46b]'
                                : ast.status === 'Attribué'
                                  ? 'bg-[#24180f] text-[#fefcf4] dark:bg-[#ef6c22] dark:text-[#1a0b05]'
                                  : 'bg-[#f6f2e7] dark:bg-[#2a221d] text-[#706052]'
                            }`}
                          >
                            {ast.status}
                          </span>
                          {hasDocumentsModule && (ast.linkedDocumentRef || linkedDoc) && (
                            <button
                              type="button"
                              onClick={() => onNavigateSection?.('documents')}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold cursor-pointer ${
                                linkedDoc?.status === 'Signé & Tamponné'
                                  ? 'bg-[#c2400c]/15 text-[#124c2a] dark:text-[#4da46b]'
                                  : 'bg-[#c2400c]/15 text-[#c2400c] dark:text-[#ef6c22]'
                              }`}
                            >
                              <FileCheck2 className="w-3 h-3" />
                              PV {ast.linkedDocumentRef || linkedDoc?.reference} · {linkedDoc?.status || 'Lié'}
                            </button>
                          )}
                        </div>

                        <div className="text-xs text-[#706052] dark:text-[#ada393] flex flex-wrap gap-x-4 gap-y-1">
                          {ast.serialOrPlate && (
                            <span className="font-mono">Réf/Série : {ast.serialOrPlate}</span>
                          )}
                          <span>État : {ast.condition}</span>
                          {ast.assignedEmployeeName ? (
                            <span>
                              Détenteur :{' '}
                              <strong className="text-[#24180f] dark:text-[#f6f2e7]">
                                {ast.assignedEmployeeMatricule} · {ast.assignedEmployeeName}
                              </strong>
                              {ast.assignedAt ? ` (depuis ${ast.assignedAt})` : ''}
                            </span>
                          ) : (
                            <span>En réserve au parc de service RH</span>
                          )}
                          {ast.linkedInventorySku && (
                            <span className="font-mono">Stock lié : {ast.linkedInventorySku}</span>
                          )}
                          {ast.notes && <span>Note : {ast.notes}</span>}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!ast.linkedDocumentId && hasDocumentsModule && canUpdate && ast.status === 'Attribué' && (
                          <button
                            type="button"
                            disabled={busyAction === `ast-sign-${ast.id}`}
                            onClick={() =>
                              void onRunAction(
                                `ast-sign-${ast.id}`,
                                `/api/v1/hr/assets/${ast.id}/send-to-sign`,
                                'POST',
                                {}
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#24180f] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-3 py-1.5 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                          >
                            <PenTool className="w-3.5 h-3.5" />
                            PV à signer
                          </button>
                        )}
                        {canUpdate && ast.status !== 'Attribué' && ast.status !== 'Clôturé (non restituable)' && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveAssetModal({ id: ast.id, mode: 'assign' });
                              setModalCondition(ast.condition);
                              setModalTargetEmpId(erpState.employees.find((e) => e.status !== 'inactive')?.id || '');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#c2400c] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Attribuer
                          </button>
                        )}
                        {canUpdate && ast.status === 'Attribué' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveAssetModal({ id: ast.id, mode: 'handover' });
                                setModalCondition(ast.condition);
                                setModalTargetEmpId(
                                  erpState.employees.find(
                                    (e) => e.id !== ast.assignedEmployeeId && e.status !== 'inactive'
                                  )?.id || ''
                                );
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#e9e2d4] dark:border-white/15 px-3 py-1.5 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                              Passation
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveAssetModal({ id: ast.id, mode: 'return' });
                                setModalCondition(ast.condition);
                                setModalRestockInv(Boolean(ast.linkedInventorySku && hasInventoryModule));
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                            >
                              {ast.returnPolicy === 'À rendre' ? (
                                <>
                                  <PackageCheck className="w-3.5 h-3.5" />
                                  Marquer rendu
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Clôturer dotation
                                </>
                              )}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedAssetHistoryId(isHistoryOpen ? null : ast.id)
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#e9e2d4] dark:border-white/15 px-2.5 py-1.5 text-xs text-[#706052] dark:text-[#ada393] cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          {ast.history.length}
                        </button>
                      </div>
                    </div>

                    {/* Formulaire inline Attribution / Passation / Restitution */}
                    {isModalOpen && (
                      <form
                        onSubmit={handleSubmitAssetModal}
                        className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#140e0a] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
                      >
                        {activeAssetModal.mode !== 'return' && (
                          <div>
                            <label className="block text-xs font-medium mb-1">
                              {activeAssetModal.mode === 'handover'
                                ? 'Nouveau détenteur (Passation)'
                                : 'Collaborateur destinataire'}
                            </label>
                            <select
                              required
                              value={modalTargetEmpId}
                              onChange={(e) => setModalTargetEmpId(e.target.value)}
                              className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                            >
                              <option value="">-- Choisir --</option>
                              {erpState.employees
                                .filter((e) => e.id !== ast.assignedEmployeeId && e.status !== 'inactive')
                                .map((e) => (
                                  <option key={e.id} value={e.id}>
                                    {e.matricule} · {e.fullName}
                                  </option>
                                ))}
                            </select>
                          </div>
                        )}
                        <div>
                          <label className="block text-xs font-medium mb-1">État constaté</label>
                          <select
                            value={modalCondition}
                            onChange={(e) => setModalCondition(e.target.value as ServiceAsset['condition'])}
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                          >
                            {ASSET_CONDITIONS.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Commentaire</label>
                          <input
                            value={modalNote}
                            onChange={(e) => setModalNote(e.target.value)}
                            placeholder="RAS, complet avec chargeur..."
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {activeAssetModal.mode === 'return' &&
                            ast.returnPolicy === 'À rendre' &&
                            ast.linkedInventorySku &&
                            hasInventoryModule && (
                              <label className="w-full inline-flex items-center gap-1.5 text-xs cursor-pointer mb-1">
                                <input
                                  type="checkbox"
                                  checked={modalRestockInv}
                                  onChange={(e) => setModalRestockInv(e.target.checked)}
                                />
                                Réintégrer au stock ({ast.linkedInventorySku})
                              </label>
                            )}
                          <button
                            type="submit"
                            className="flex-1 rounded-lg bg-[#c2400c] text-white px-3 py-2 text-xs font-semibold cursor-pointer"
                          >
                            Valider
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveAssetModal(null)}
                            className="rounded-lg border border-[#e9e2d4] dark:border-white/15 px-3 py-2 text-xs font-semibold cursor-pointer"
                          >
                            Annuler
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Historique des mouvements */}
                    {isHistoryOpen && (
                      <div className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fffcf1] dark:bg-[#140e0a] p-3 space-y-1.5 text-xs">
                        <div className="font-semibold text-[#706052] dark:text-[#ada393]">
                          Traçabilité du matériel ({ast.assetCode})
                        </div>
                        {ast.history.map((h, idx) => (
                          <div key={idx} className="flex flex-wrap justify-between gap-2">
                            <span>
                              <strong className="font-mono">{h.date}</strong> — {h.action}
                              {h.note ? ` (${h.note})` : ''}
                            </span>
                            <span className="text-[#706052] dark:text-[#ada393]">par {h.actor}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

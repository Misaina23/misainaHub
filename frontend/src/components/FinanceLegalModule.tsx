import React, { useMemo, useState } from 'react';
import { PaginatedTableBody } from './PaginatedTableBody';
import {
  ArrowDownRight,
  ArrowUpRight,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  FileSignature,
  Landmark,
  Plus,
  Receipt,
  Scale,
  ShieldCheck,
  Target,
  Wallet,
} from 'lucide-react';
import type {
  ErpStatePayload,
  ExpenseCategory,
  FundingSource,
  FundingType,
  LegalContract,
  LegalContractKind,
} from '../types/erp';
import { formatMga } from '../utils/madagascarTax';
import { buildFinanceCsv } from '../utils/financeCsv';
import { computeIndicatorProgress } from './ProjectsMealModule';

interface FinanceLegalModuleProps {
  erpState: ErpStatePayload;
  hasProjectsModule: boolean;
  hasDocumentsModule: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  busyAction: string | null;
  onRunAction: (
    key: string,
    url: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>
  ) => Promise<void>;
  onNavigateSection: (section: 'projects' | 'documents') => void;
}

type FinanceTab = 'fundings' | 'expenses' | 'legal' | 'compliance' | 'audit';

const FUNDING_TYPES: FundingType[] = [
  'Bailleur ONG',
  'Don privé',
  'Subvention publique',
  'Dotation budgétaire',
  'Cotisation / Fonds propres',
  'Autre revenu',
];

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Prestataire local',
  'Activité terrain / MEAL',
  'Achat / Logistique',
  'Personnel / Indemnité',
  'Fonctionnement',
  'Fiscalité / Redevance',
];

const CONTRACT_KINDS: LegalContractKind[] = [
  'Prestataire local',
  'Offre / Appel d’offres',
  'Convention Partenaire',
  'Convention Bailleur / Subvention',
  'Bail / Autre',
];

export const FinanceLegalModule: React.FC<FinanceLegalModuleProps> = ({
  erpState,
  hasProjectsModule,
  hasDocumentsModule,
  canCreate,
  canUpdate,
  busyAction,
  onRunAction,
  onNavigateSection,
}) => {
  const [activeTab, setActiveTab] = useState<FinanceTab>('fundings');
  const [nifExpiresAt, setNifExpiresAt] = useState(erpState.nifExpiresAt || '');
  const [statExpiresAt, setStatExpiresAt] = useState(erpState.statExpiresAt || '');

  const defaultFundingType: FundingType =
    erpState.structureType === 'ONG' || erpState.structureType === 'Association'
      ? 'Bailleur ONG'
      : erpState.structureType === 'Établissement public'
        ? 'Dotation budgétaire'
        : 'Subvention publique';

  // Funding form state
  const [showFundingForm, setShowFundingForm] = useState(false);
  const [fundTitle, setFundTitle] = useState('');
  const [fundType, setFundType] = useState<FundingType>(defaultFundingType);
  const [fundDonor, setFundDonor] = useState('');
  const [fundProject, setFundProject] = useState('');
  const [fundPledged, setFundPledged] = useState('25000000');
  const [fundReceived, setFundReceived] = useState('10000000');
  const [fundChannel, setFundChannel] = useState<FundingSource['channel']>('Virement');
  const [fundPaymentRef, setFundPaymentRef] = useState('');
  const [fundEndDate, setFundEndDate] = useState('');
  const [fundNotes, setFundNotes] = useState('');

  // Inline tranche receipt editor
  const [trancheFundingId, setTrancheFundingId] = useState<string | null>(null);
  const [trancheAmount, setTrancheAmount] = useState('');
  const [trancheRef, setTrancheRef] = useState('');

  // Expense form state
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [expLabel, setExpLabel] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Prestataire local');
  const [expBeneficiary, setExpBeneficiary] = useState('');
  const [expAmount, setExpAmount] = useState('1500000');
  const [expMethod, setExpMethod] = useState<'Virement' | 'MVola' | 'Orange Money' | 'Airtel Money' | 'Espèces'>('MVola');
  const [expPaymentRef, setExpPaymentRef] = useState('');
  const [expFundingId, setExpFundingId] = useState('');
  const [expProject, setExpProject] = useState('');
  const [expContractId, setExpContractId] = useState('');
  const [expStatus, setExpStatus] = useState<'Engagée' | 'Payée'>('Payée');
  const [payExpRefById, setPayExpRefById] = useState<Record<string, string>>({});

  // Legal contract form state
  const [legalFilter, setLegalFilter] = useState<'ALL' | 'provider' | 'offer' | 'partner'>('ALL');
  const [showContractForm, setShowContractForm] = useState(false);
  const [contractKind, setContractKind] = useState<LegalContractKind>('Prestataire local');
  const [contractTitle, setContractTitle] = useState('');
  const [contractCounterparty, setContractCounterparty] = useState('');
  const [contractAmount, setContractAmount] = useState('');
  const [contractExpiresAt, setContractExpiresAt] = useState(
    new Date(Date.now() + 180 * 86400_000).toISOString().slice(0, 10)
  );
  const [contractProject, setContractProject] = useState('');
  const [contractFundingId, setContractFundingId] = useState('');
  const [contractNotes, setContractNotes] = useState('');
  const [contractSendToDocs, setContractSendToDocs] = useState<boolean>(hasDocumentsModule);

  const fundings = erpState.fundingSources || [];
  const expenses = erpState.financeExpenses || [];
  const contracts = erpState.contracts || [];
  const mealIndicators = erpState.mealIndicators || [];

  const knownProjects = useMemo(() => {
    const set = new Set<string>();
    mealIndicators.forEach((m) => set.add(m.projectName));
    erpState.tasks.forEach((t) => set.add(t.projectName));
    fundings.forEach((f) => {
      if (f.projectName) set.add(f.projectName);
    });
    expenses.forEach((e) => {
      if (e.projectName) set.add(e.projectName);
    });
    contracts.forEach((c) => {
      if (c.projectName) set.add(c.projectName);
    });
    erpState.invoices.forEach((i) => {
      if (i.projectName) set.add(i.projectName);
    });
    (erpState.trainings || []).forEach((t) => {
      if (t.projectName) set.add(t.projectName);
    });
    (erpState.distributions || []).forEach((d) => {
      if (d.projectName) set.add(d.projectName);
    });
    return Array.from(set);
  }, [
    mealIndicators,
    erpState.tasks,
    fundings,
    expenses,
    contracts,
    erpState.invoices,
    erpState.trainings,
    erpState.distributions,
  ]);

  const financeMetrics = useMemo(() => {
    const paidInvoices = erpState.invoices
      .filter((i) => i.status === 'paid')
      .reduce((acc, i) => acc + i.totalTtcMga, 0);
    const totalPledgedFundings = fundings.reduce((acc, f) => acc + f.pledgedAmountMga, 0);
    const totalReceivedFundings = fundings.reduce((acc, f) => acc + f.receivedAmountMga, 0);
    const totalPaidExpenses = expenses
      .filter((e) => e.status === 'Payée')
      .reduce((acc, e) => acc + e.amountMga, 0);
    const totalEngagedExpenses = expenses
      .filter((e) => e.status === 'Engagée')
      .reduce((acc, e) => acc + e.amountMga, 0);
    const netTreasury = paidInvoices + totalReceivedFundings - totalPaidExpenses;
    const renewingContracts = contracts.filter(
      (c) => c.status === 'À renouveler' || c.status === 'En révision'
    ).length;

    return {
      paidInvoices,
      totalPledgedFundings,
      totalReceivedFundings,
      totalPaidExpenses,
      totalEngagedExpenses,
      netTreasury,
      renewingContracts,
    };
  }, [erpState.invoices, fundings, expenses, contracts]);

  // Budget vs Execution aggregated per Funding Source and MEAL project
  const fundingExecutionRows = useMemo(() => {
    return fundings.map((f) => {
      const linkedExpenses = expenses.filter((e) => e.fundingSourceId === f.id);
      const spentPaid = linkedExpenses
        .filter((e) => e.status === 'Payée')
        .reduce((s, e) => s + e.amountMga, 0);
      const spentEngaged = linkedExpenses
        .filter((e) => e.status === 'Engagée')
        .reduce((s, e) => s + e.amountMga, 0);
      const totalCommitted = spentPaid + spentEngaged;
      const availableBalance = f.receivedAmountMga - totalCommitted;
      const executionPct =
        f.pledgedAmountMga > 0 ? Math.min(100, Math.round((totalCommitted / f.pledgedAmountMga) * 100)) : 0;

      const projectIndicators = f.projectName
        ? mealIndicators.filter((m) => m.projectName === f.projectName)
        : [];
      const mealProgressPct =
        projectIndicators.length > 0
          ? Math.round(
              projectIndicators.reduce((acc, ind) => acc + computeIndicatorProgress(ind), 0) /
                projectIndicators.length
            )
          : null;

      return {
        funding: f,
        spentPaid,
        spentEngaged,
        totalCommitted,
        availableBalance,
        executionPct,
        mealProgressPct,
        indicatorCount: projectIndicators.length,
      };
    });
  }, [fundings, expenses, mealIndicators]);

  const filteredContracts = useMemo(() => {
    if (legalFilter === 'ALL') return contracts;
    if (legalFilter === 'provider') {
      return contracts.filter(
        (c) => (c.contractKind || c.category) === 'Prestataire local'
      );
    }
    if (legalFilter === 'offer') {
      return contracts.filter(
        (c) => (c.contractKind || c.category) === 'Offre / Appel d’offres'
      );
    }
    return contracts.filter((c) => {
      const k = c.contractKind || c.category;
      return k === 'Convention Partenaire' || k === 'Convention Bailleur / Subvention';
    });
  }, [contracts, legalFilter]);

  const handleCreateFunding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fundTitle.trim() || !fundDonor.trim()) return;
    await onRunAction('add-funding', '/api/v1/finance/fundings', 'POST', {
      title: fundTitle.trim(),
      fundingType: fundType,
      donorOrSource: fundDonor.trim(),
      projectName: fundProject.trim() || undefined,
      pledgedAmountMga: Number(fundPledged || 0),
      receivedAmountMga: Number(fundReceived || 0),
      channel: fundChannel,
      paymentReference: fundPaymentRef.trim() || undefined,
      endDate: fundEndDate || undefined,
      notes: fundNotes.trim() || undefined,
    });
    setFundTitle('');
    setFundDonor('');
    setFundPaymentRef('');
    setFundNotes('');
    setShowFundingForm(false);
  };

  const handleAddTranche = async (e: React.FormEvent, fundingId: string) => {
    e.preventDefault();
    const amt = Number(trancheAmount || 0);
    if (!Number.isFinite(amt) || amt <= 0) return;
    await onRunAction(`tranche-${fundingId}`, `/api/v1/finance/fundings/${fundingId}`, 'PATCH', {
      addReceivedMga: amt,
      paymentReference: trancheRef.trim() || undefined,
    });
    setTrancheAmount('');
    setTrancheRef('');
    setTrancheFundingId(null);
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expLabel.trim() || !expBeneficiary.trim()) return;
    await onRunAction('add-expense', '/api/v1/finance/expenses', 'POST', {
      label: expLabel.trim(),
      category: expCategory,
      beneficiary: expBeneficiary.trim(),
      amountMga: Number(expAmount || 0),
      paymentMethod: expMethod,
      paymentReference: expPaymentRef.trim() || undefined,
      fundingSourceId: expFundingId || undefined,
      projectName: expProject.trim() || undefined,
      legalContractId: expContractId || undefined,
      status: expStatus,
    });
    setExpLabel('');
    setExpBeneficiary('');
    setExpPaymentRef('');
    setShowExpenseForm(false);
  };

  const handleCreateContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contractTitle.trim() || !contractCounterparty.trim() || !contractExpiresAt) return;
    await onRunAction('add-contract', '/api/v1/finance/contracts', 'POST', {
      contractKind,
      title: contractTitle.trim(),
      counterparty: contractCounterparty.trim(),
      category: contractKind,
      amountMga: contractAmount ? Number(contractAmount) : undefined,
      expiresAt: contractExpiresAt,
      projectName: contractProject.trim() || undefined,
      fundingSourceId: contractFundingId || undefined,
      notes: contractNotes.trim() || undefined,
      sendToDocuments: hasDocumentsModule ? contractSendToDocs : false,
    });
    setContractTitle('');
    setContractCounterparty('');
    setContractAmount('');
    setContractNotes('');
    setShowContractForm(false);
  };

  const saveComplianceDates = async (event: React.FormEvent) => {
    event.preventDefault();
    await onRunAction('save-compliance-dates', '/api/v1/organization/compliance', 'PATCH', {
      nifExpiresAt,
      statExpiresAt,
    });
  };

  const exportFinanceCsv = () => {
    const rows: Array<Array<string | number | null | undefined>> = [
      [
        'Type',
        'Référence',
        'Date',
        'Libellé',
        'Tiers',
        'Catégorie',
        'Compte indicatif',
        'Montant prévu / engagé (MGA)',
        'Montant reçu / payé (MGA)',
        'Statut',
        'Projet',
        'Référence liée',
      ],
      ...fundings.map((funding) => [
        'Financement',
        funding.reference,
        funding.endDate,
        funding.title,
        funding.donorOrSource,
        funding.fundingType,
        '',
        funding.pledgedAmountMga,
        funding.receivedAmountMga,
        funding.receivedAmountMga >= funding.pledgedAmountMga ? 'Reçu' : 'Partiellement reçu',
        funding.projectName,
        funding.paymentReference,
      ]),
      ...expenses.map((expense) => [
        'Dépense',
        expense.reference,
        expense.expenseDate,
        expense.label,
        expense.beneficiary,
        expense.category,
        expense.pcgAccount,
        expense.status === 'Engagée' ? expense.amountMga : '',
        expense.status === 'Payée' ? expense.amountMga : '',
        expense.status,
        expense.projectName,
        expense.purchaseOrderId
          ? (erpState.purchaseOrders || []).find((order) => order.id === expense.purchaseOrderId)?.reference
          : expense.legalContractRef || expense.paymentReference,
      ]),
    ];
    const blob = new Blob([`\uFEFF${buildFinanceCsv(rows)}`], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `misainahub-finance-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const complianceStatus = (date: string) => {
    if (!date) return { label: 'Date non renseignée', tone: 'neutral' as const };
    const [year, month, day] = date.split('-').map(Number);
    const expiry = Date.UTC(year, month - 1, day);
    const todayDate = new Date();
    const today = Date.UTC(
      todayDate.getFullYear(),
      todayDate.getMonth(),
      todayDate.getDate()
    );
    const daysRemaining = Math.ceil((expiry - today) / 86_400_000);
    if (daysRemaining < 0) {
      return { label: `Expiré depuis ${Math.abs(daysRemaining)} jour(s)`, tone: 'critical' as const };
    }
    if (daysRemaining <= 90) {
      return { label: daysRemaining === 0 ? 'Expire aujourd’hui' : `Expire dans ${daysRemaining} jour(s)`, tone: 'warning' as const };
    }
    return { label: `Échéance le ${date}`, tone: 'valid' as const };
  };

  return (
    <div className="space-y-6">
      <datalist id="misainahub-meal-projects">
        {knownProjects.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      {/* Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">
            Finance, Subventions, Juridique &amp; Audit
          </h2>
          <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
            Suivi des financements et dépenses en Ariary, budgets bailleurs/projets, contrats, échéances administratives et audit pour {erpState.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(activeTab === 'fundings' || activeTab === 'expenses') && (
            <button
              type="button"
              onClick={exportFinanceCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              Exporter les données financières (CSV)
            </button>
          )}
          {canCreate && activeTab === 'fundings' && (
            <button
              type="button"
              onClick={() => setShowFundingForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#140e0a] px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Financement / Subvention
            </button>
          )}
          {canCreate && activeTab === 'expenses' && (
            <button
              type="button"
              onClick={() => setShowExpenseForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Dépense / Décaissement
            </button>
          )}
          {canCreate && activeTab === 'legal' && (
            <button
              type="button"
              onClick={() => setShowContractForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Contrat / Offre / Partenariat
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip (Ariary) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
          <div className="text-xs text-[#706052] dark:text-[#ada393] flex items-center justify-between">
            <span>Financements &amp; Subventions reçus</span>
            <Landmark className="w-3.5 h-3.5 text-[#124c2a] dark:text-[#4da46b]" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
            {formatMga(financeMetrics.totalReceivedFundings)}
          </div>
          <div className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393] tabular-nums">
            Sur {formatMga(financeMetrics.totalPledgedFundings)} conventionnés ({fundings.length} source(s))
          </div>
        </div>

        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
          <div className="text-xs text-[#706052] dark:text-[#ada393] flex items-center justify-between">
            <span>Recettes Ventes &amp; Entraide</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#124c2a] dark:text-[#4da46b]" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold tabular-nums">
            {formatMga(financeMetrics.paidInvoices)}
          </div>
          <div className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
            {erpState.invoices.filter((i) => i.status === 'paid').length} pièce(s) encaissée(s)
          </div>
        </div>

        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
          <div className="text-xs text-[#706052] dark:text-[#ada393] flex items-center justify-between">
            <span>Décaissements &amp; Prestataires</span>
            <ArrowDownRight className="w-3.5 h-3.5 text-[#c2400c] dark:text-[#ef6c22]" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
            {formatMga(financeMetrics.totalPaidExpenses)}
          </div>
          <div className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393] tabular-nums">
            Engagé en attente : {formatMga(financeMetrics.totalEngagedExpenses)}
          </div>
        </div>

        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
          <div className="text-xs text-[#706052] dark:text-[#ada393] flex items-center justify-between">
            <span>Solde Trésorerie &amp; Juridique</span>
            <Wallet className="w-3.5 h-3.5 text-[#24180f] dark:text-[#f6f2e7]" />
          </div>
          <div
            className={`mt-1.5 font-mono text-xl font-bold tabular-nums ${
              financeMetrics.netTreasury >= 0
                ? 'text-[#124c2a] dark:text-[#4da46b]'
                : 'text-[#c6001e]'
            }`}
          >
            {formatMga(financeMetrics.netTreasury)}
          </div>
          <div className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
            {contracts.length} contrat(s) · {financeMetrics.renewingContracts} à suivre
          </div>
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-[#e9e2d4] dark:border-white/10 pb-3">
        {(
          [
            { id: 'fundings', label: 'Financements, Dons & Recettes', icon: Landmark },
            { id: 'expenses', label: 'Dépenses & Suivi Bailleur / MEAL', icon: Receipt },
            { id: 'legal', label: 'Juridique (Prestataires & Partenaires)', icon: Scale },
            { id: 'compliance', label: 'Conformité NIF / STAT', icon: CalendarDays },
            { id: 'audit', label: 'Journal d’audit', icon: ShieldCheck },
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
                  ? 'bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05]'
                  : 'border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] text-[#706052] dark:text-[#ada393] hover:text-[#24180f] dark:hover:text-[#f6f2e7]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: FUNDINGS, DONATIONS, SUBSIDIES & REVENUE LEDGER */}
      {activeTab === 'fundings' && (
        <div className="space-y-6">
          {showFundingForm && canCreate && (
            <form
              onSubmit={handleCreateFunding}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <div className="sm:col-span-2 lg:col-span-4 text-xs font-semibold">
                Enregistrer un financement bailleur ONG, don, subvention publique ou source de revenu (en Ariary)
              </div>
              <select
                value={fundType}
                onChange={(e) => setFundType(e.target.value as FundingType)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                {FUNDING_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Intitulé (ex: Programme Eau & Résilience)"
                value={fundTitle}
                onChange={(e) => setFundTitle(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Bailleur / Ministère / Donateur"
                value={fundDonor}
                onChange={(e) => setFundDonor(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <input
                type="text"
                list="misainahub-meal-projects"
                placeholder="Projet MEAL rattaché (optionnel)"
                value={fundProject}
                onChange={(e) => setFundProject(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <input
                type="number"
                required
                min={1000}
                placeholder="Budget conventionné (Ar)"
                value={fundPledged}
                onChange={(e) => setFundPledged(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
              />
              <input
                type="number"
                min={0}
                placeholder="Déjà encaissé (Ar)"
                value={fundReceived}
                onChange={(e) => setFundReceived(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
              />
              <select
                value={fundChannel}
                onChange={(e) => setFundChannel(e.target.value as FundingSource['channel'])}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                <option value="Virement">Virement bancaire</option>
                <option value="Trésor Public">Trésor Public</option>
                <option value="MVola">MVola</option>
                <option value="Orange Money">Orange Money</option>
                <option value="Airtel Money">Airtel Money</option>
                <option value="Espèces">Espèces</option>
              </select>
              <input
                type="date"
                title="Date de clôture prévisionnelle"
                value={fundEndDate}
                onChange={(e) => setFundEndDate(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <input
                type="text"
                maxLength={64}
                placeholder="Réf. bordereau / SMS (optionnel)"
                value={fundPaymentRef}
                onChange={(e) => setFundPaymentRef(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
              />
              <input
                type="text"
                placeholder="Conditions / Référence convention (optionnel)"
                value={fundNotes}
                onChange={(e) => setFundNotes(e.target.value)}
                className="sm:col-span-2 lg:col-span-2 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={busyAction === 'add-funding'}
                className="rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#140e0a] px-4 py-2 text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                Enregistrer le financement
              </button>
            </form>
          )}

          {/* Funding Sources List */}
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <Landmark className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
                Financements Bailleurs, Dons &amp; Subventions (Ariary)
              </h3>
              {hasProjectsModule && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('projects')}
                  className="text-xs font-semibold text-[#c2400c] dark:text-[#ef6c22] hover:underline cursor-pointer"
                >
                  Ouvrir Projets &amp; MEAL →
                </button>
              )}
            </div>

            {fundings.length === 0 ? (
              <p className="text-xs text-[#706052] dark:text-[#ada393]">
                Aucun financement bailleur, don ou subvention enregistré pour le moment. Utilisez le bouton « + Financement / Subvention » pour créer votre premier fonds affecté.
              </p>
            ) : (
              <div className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                {fundings.map((f) => {
                  const pct =
                    f.pledgedAmountMga > 0
                      ? Math.min(100, Math.round((f.receivedAmountMga / f.pledgedAmountMga) * 100))
                      : 0;
                  return (
                    <div key={f.id} className="py-3.5 space-y-2">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-[#706052] dark:text-[#ada393]">
                              {f.reference}
                            </span>
                            <span className="font-semibold text-sm">{f.title}</span>
                            <span className="rounded border border-[#e9e2d4] dark:border-white/15 px-2 py-0.5 text-[11px] font-medium">
                              {f.fundingType}
                            </span>
                            {f.projectName && (
                              <span className="inline-flex items-center gap-1 rounded bg-[#124c2a]/10 dark:bg-[#4da46b]/15 text-[#124c2a] dark:text-[#4da46b] px-2 py-0.5 text-[11px] font-semibold">
                                <Target className="w-3 h-3" />
                                MEAL : {f.projectName}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#706052] dark:text-[#ada393]">
                            Source : <strong className="text-[#24180f] dark:text-[#f6f2e7]">{f.donorOrSource}</strong> · Canal {f.channel}
                            {f.paymentReference ? ` · Réf. ${f.paymentReference}` : ''}
                            {f.endDate ? ` · Échéance ${f.endDate}` : ''}
                            {f.notes ? ` · ${f.notes}` : ''}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <div className="text-right">
                            <div className="font-mono text-sm font-bold tabular-nums">
                              {formatMga(f.receivedAmountMga)}{' '}
                              <span className="text-xs font-normal text-[#706052] dark:text-[#ada393]">
                                / {formatMga(f.pledgedAmountMga)}
                              </span>
                            </div>
                            <div className="text-[11px] font-semibold text-[#124c2a] dark:text-[#4da46b]">
                              {f.status} ({pct}% encaissé)
                            </div>
                          </div>

                          {canUpdate && f.status !== 'Clôturé' && (
                            <button
                              type="button"
                              onClick={() => {
                                setTrancheFundingId(trancheFundingId === f.id ? null : f.id);
                                setTrancheAmount('');
                                setTrancheRef('');
                              }}
                              className="rounded-lg border border-[#e9e2d4] dark:border-white/15 px-2.5 py-1.5 text-xs font-semibold hover:border-[#124c2a] cursor-pointer"
                            >
                              + Encaisser tranche
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="h-1.5 rounded-full bg-[#f6f2e7] dark:bg-[#2a221d] overflow-hidden">
                        <div
                          className="h-full bg-[#124c2a] dark:bg-[#4da46b] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {trancheFundingId === f.id && (
                        <form
                          onSubmit={(e) => handleAddTranche(e, f.id)}
                          className="flex flex-wrap items-center gap-2 pt-1"
                        >
                          <input
                            type="number"
                            required
                            min={1000}
                            placeholder="Montant tranche reçue (Ar)"
                            value={trancheAmount}
                            onChange={(e) => setTrancheAmount(e.target.value)}
                            className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-1.5 text-xs font-mono"
                          />
                          <input
                            type="text"
                            maxLength={64}
                            placeholder="Réf. bordereau / SMS (optionnel)"
                            value={trancheRef}
                            onChange={(e) => setTrancheRef(e.target.value)}
                            className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-1.5 text-xs font-mono"
                          />
                          <button
                            type="submit"
                            disabled={busyAction === `tranche-${f.id}`}
                            className="rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#140e0a] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            Valider l’encaissement
                          </button>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Existing Sales & Entraide Receipts Ledger */}
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
                Factures encaissées (Ventes &amp; Entraide)
              </h3>
              <span className="font-mono text-sm font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                Total facturé encaissé : {formatMga(financeMetrics.paidInvoices)}
              </span>
            </div>
            {erpState.invoices.length === 0 ? (
              <p className="text-xs text-[#706052] dark:text-[#ada393]">
                Aucune écriture commerciale enregistrée pour le moment.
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
                  <PaginatedTableBody columnCount={5} resetKey={erpState.invoices.length}>
                    {erpState.invoices.slice(0, 10).map((inv) => (
                      <tr key={inv.id}>
                        <td className="py-2.5 font-mono font-semibold">{inv.invoiceNumber}</td>
                        <td className="py-2.5">
                          <div>{inv.clientName}</div>
                          <div className="text-[11px] font-mono text-[#706052] dark:text-[#ada393]">
                            {inv.clientNif === 'ENTRAIDE'
                              ? 'Compte 706 · Formation Entraide'
                              : `Compte 701 · NIF ${inv.clientNif}`}
                          </div>
                        </td>
                        <td className="py-2.5 font-mono text-xs">
                          {inv.paymentMethod} · {inv.paymentReference}
                        </td>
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
                  </PaginatedTableBody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: EXPENSES & BUDGETARY EXECUTION LINKED TO FUNDINGS / MEAL */}
      {activeTab === 'expenses' && (
        <div className="space-y-6">
          {showExpenseForm && canCreate && (
            <form
              onSubmit={handleCreateExpense}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <div className="sm:col-span-2 lg:col-span-4 text-xs font-semibold">
                Enregistrer un décaissement / dépense (imputable sur un financement bailleur, une subvention, un projet MEAL ou un contrat prestataire)
              </div>
              <input
                type="text"
                required
                placeholder="Objet (ex: Prestation forage village)"
                value={expLabel}
                onChange={(e) => setExpLabel(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Prestataire / Bénéficiaire"
                value={expBeneficiary}
                onChange={(e) => setExpBeneficiary(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <input
                type="number"
                required
                min={100}
                placeholder="Montant (Ar)"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
              />
              <select
                value={expFundingId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setExpFundingId(nextId);
                  const found = fundings.find((f) => f.id === nextId);
                  if (found?.projectName) {
                    setExpProject(found.projectName);
                  }
                }}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                <option value="">Fonds propres / Sans financement affecté</option>
                {fundings.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.reference} · {f.title} ({f.donorOrSource})
                  </option>
                ))}
              </select>
              <input
                type="text"
                list="misainahub-meal-projects"
                placeholder="Projet MEAL (optionnel)"
                value={expProject}
                onChange={(e) => setExpProject(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <select
                value={expContractId}
                onChange={(e) => setExpContractId(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                <option value="">Sans contrat juridique rattaché</option>
                {contracts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.reference || 'JUR'} · {c.title} ({c.counterparty})
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <select
                  value={expMethod}
                  onChange={(e) =>
                    setExpMethod(
                      e.target.value as 'Virement' | 'MVola' | 'Orange Money' | 'Airtel Money' | 'Espèces'
                    )
                  }
                  className="flex-1 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-2.5 py-2 text-xs"
                >
                  <option value="MVola">MVola</option>
                  <option value="Virement">Virement</option>
                  <option value="Orange Money">Orange Money</option>
                  <option value="Airtel Money">Airtel Money</option>
                  <option value="Espèces">Espèces</option>
                </select>
                <select
                  value={expStatus}
                  onChange={(e) => setExpStatus(e.target.value as 'Engagée' | 'Payée')}
                  className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-2.5 py-2 text-xs"
                >
                  <option value="Payée">Payée</option>
                  <option value="Engagée">Engagée</option>
                </select>
              </div>
              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3">
                <input
                  type="text"
                  maxLength={64}
                  placeholder="Réf. SMS / Bordereau / Reçu (optionnel)"
                  value={expPaymentRef}
                  onChange={(e) => setExpPaymentRef(e.target.value)}
                  className="flex-1 min-w-[240px] rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-xs font-mono"
                />
                <button
                  type="submit"
                  disabled={busyAction === 'add-expense'}
                  className="rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-5 py-2 text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  Valider le décaissement
                </button>
              </div>
            </form>
          )}

          {/* Budget Execution by Bailleur / Subvention / MEAL Project */}
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
            <h3 className="font-display text-base font-bold flex items-center gap-2">
              <Target className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
              Exécution budgétaire par Financement &amp; Programme MEAL
            </h3>
            {fundingExecutionRows.length === 0 ? (
              <p className="text-xs text-[#706052] dark:text-[#ada393]">
                Enregistrez d’abord un financement bailleur, don ou subvention dans l’onglet « Financements, Dons &amp; Recettes » pour suivre son taux de consommation financière et son lien MEAL.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm text-left">
                  <thead>
                    <tr className="border-b border-[#e9e2d4] dark:border-white/10 text-[#706052] dark:text-[#ada393]">
                      <th className="py-2 font-medium">Financement / Source</th>
                      <th className="py-2 font-medium">Projet MEAL</th>
                      <th className="py-2 font-medium text-right">Encaissé / Budget</th>
                      <th className="py-2 font-medium text-right">Dépensé + Engagé</th>
                      <th className="py-2 font-medium text-right">Solde dispo</th>
                      <th className="py-2 font-medium text-right">Exécution</th>
                    </tr>
                  </thead>
                  <PaginatedTableBody columnCount={6} resetKey={fundingExecutionRows.length}>
                    {fundingExecutionRows.map((row) => (
                      <tr key={row.funding.id}>
                        <td className="py-2.5">
                          <div className="font-semibold">{row.funding.title}</div>
                          <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                            {row.funding.reference} · {row.funding.donorOrSource} ({row.funding.fundingType})
                          </div>
                        </td>
                        <td className="py-2.5 text-xs">
                          {row.funding.projectName ? (
                            <div>
                              <span className="font-semibold">{row.funding.projectName}</span>
                              {row.mealProgressPct !== null && (
                                <div className="text-[11px] text-[#124c2a] dark:text-[#4da46b]">
                                  MEAL : {row.mealProgressPct}% ({row.indicatorCount} indic.)
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-[#706052] dark:text-[#ada393]">Non rattaché</span>
                          )}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          <div>{formatMga(row.funding.receivedAmountMga)}</div>
                          <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                            / {formatMga(row.funding.pledgedAmountMga)}
                          </div>
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {formatMga(row.totalCommitted)}
                        </td>
                        <td
                          className={`py-2.5 text-right font-mono font-semibold tabular-nums ${
                            row.availableBalance >= 0
                              ? 'text-[#124c2a] dark:text-[#4da46b]'
                              : 'text-[#c6001e]'
                          }`}
                        >
                          {formatMga(row.availableBalance)}
                        </td>
                        <td className="py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                          {row.executionPct}%
                        </td>
                      </tr>
                    ))}
                  </PaginatedTableBody>
                </table>
              </div>
            )}
          </div>

          {/* Expenses Ledger */}
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
            <h3 className="font-display text-base font-bold flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
              Suivi des dépenses &amp; paiements prestataires
            </h3>
            <p className="text-[11px] text-[#706052] dark:text-[#ada393]">
              Les codes de compte affichés sont indicatifs. Ce suivi et son export ne constituent ni un Grand Livre PCG complet ni une déclaration fiscale.
            </p>
            {expenses.length === 0 ? (
              <p className="text-xs text-[#706052] dark:text-[#ada393]">
                Aucune dépense ou paiement prestataire enregistré dans cet espace.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm text-left">
                  <thead>
                    <tr className="border-b border-[#e9e2d4] dark:border-white/10 text-[#706052] dark:text-[#ada393]">
                      <th className="py-2 font-medium">Pièce</th>
                      <th className="py-2 font-medium">Objet &amp; Imputation</th>
                      <th className="py-2 font-medium">Bénéficiaire / Canal</th>
                      <th className="py-2 font-medium text-right">Montant</th>
                      <th className="py-2 font-medium text-right">État</th>
                    </tr>
                  </thead>
                  <PaginatedTableBody columnCount={5} resetKey={expenses.length}>
                    {expenses.map((exp) => (
                      <tr key={exp.id}>
                        <td className="py-2.5 font-mono text-xs font-semibold">
                          <div>{exp.reference}</div>
                          <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                            Compte indicatif {exp.pcgAccount} · {exp.expenseDate}
                          </div>
                        </td>
                        <td className="py-2.5">
                          <div className="font-medium">{exp.label}</div>
                          <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                            {exp.category}
                            {exp.fundingSourceTitle ? ` · ${exp.fundingSourceTitle}` : ''}
                            {exp.projectName ? ` · MEAL: ${exp.projectName}` : ''}
                            {exp.legalContractRef ? ` · Contrat: ${exp.legalContractRef}` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 text-xs">
                          <div>{exp.beneficiary}</div>
                          <div className="text-[11px] font-mono text-[#706052] dark:text-[#ada393]">
                            {exp.paymentMethod}
                            {exp.paymentReference ? ` · ${exp.paymentReference}` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-[#c2400c] dark:text-[#ef6c22]">
                          −{formatMga(exp.amountMga)}
                        </td>
                        <td className="py-2.5 text-right">
                          {exp.status === 'Payée' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#124c2a] dark:text-[#4da46b]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Payée
                            </span>
                          ) : canUpdate ? (
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <input
                                type="text"
                                maxLength={64}
                                aria-label={`Référence paiement ${exp.reference}`}
                                placeholder="Réf. SMS / Reçu"
                                value={payExpRefById[exp.id] || ''}
                                onChange={(e) =>
                                  setPayExpRefById((prev) => ({
                                    ...prev,
                                    [exp.id]: e.target.value,
                                  }))
                                }
                                className="w-28 rounded border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-2 py-1 font-mono text-[11px]"
                              />
                              <button
                                type="button"
                                disabled={busyAction === `pay-exp-${exp.id}`}
                                onClick={() => {
                                  const customRef = (payExpRefById[exp.id] || '').trim();
                                  void onRunAction(
                                    `pay-exp-${exp.id}`,
                                    `/api/v1/finance/expenses/${exp.id}`,
                                    'PATCH',
                                    {
                                      status: 'Payée',
                                      paymentReference: customRef || undefined,
                                    }
                                  ).then(() => {
                                    setPayExpRefById((prev) => {
                                      const next = { ...prev };
                                      delete next[exp.id];
                                      return next;
                                    });
                                  });
                                }}
                                className="rounded-lg border border-[#c2400c]/40 px-2.5 py-1 text-xs font-semibold text-[#c2400c] dark:text-[#ef6c22] hover:bg-[#c2400c]/10 cursor-pointer"
                              >
                                Engagée → Marquer Payée
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs font-semibold text-[#c2400c] dark:text-[#ef6c22]">
                              Engagée
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </PaginatedTableBody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: JURIDIQUE — PRESTATAIRES LOCAUX, OFFRES & CONVENTIONS PARTENAIRES */}
      {activeTab === 'legal' && (
        <div className="space-y-6">
          {showContractForm && canCreate && (
            <form
              onSubmit={handleCreateContract}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <div className="sm:col-span-2 lg:col-span-4 text-xs font-semibold">
                Archiver un contrat prestataire local, une offre / appel d’offres ou une convention partenaire
              </div>
              <select
                value={contractKind}
                onChange={(e) => setContractKind(e.target.value as LegalContractKind)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                {CONTRACT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Objet (ex: Marché maintenance solaire)"
                value={contractTitle}
                onChange={(e) => setContractTitle(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Prestataire local / Partenaire / Bailleur"
                value={contractCounterparty}
                onChange={(e) => setContractCounterparty(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                placeholder="Montant marché / offre (Ar, optionnel)"
                value={contractAmount}
                onChange={(e) => setContractAmount(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
              />
              <input
                type="date"
                required
                title="Date d'échéance"
                value={contractExpiresAt}
                onChange={(e) => setContractExpiresAt(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <input
                type="text"
                list="misainahub-meal-projects"
                placeholder="Projet MEAL lié (optionnel)"
                value={contractProject}
                onChange={(e) => setContractProject(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <select
                value={contractFundingId}
                onChange={(e) => setContractFundingId(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                <option value="">Financement rattaché (optionnel)</option>
                {fundings.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.reference} · {f.title}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Clauses / Livrables clés (optionnel)"
                value={contractNotes}
                onChange={(e) => setContractNotes(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              {hasDocumentsModule && (
                <label className="sm:col-span-2 lg:col-span-3 inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contractSendToDocs}
                    onChange={(e) => setContractSendToDocs(e.target.checked)}
                    className="rounded border-[#e9e2d4]"
                  />
                  Créer aussi la pièce dans Documents &amp; Signature pour visa et tampon
                </label>
              )}
              <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                <button
                  type="submit"
                  disabled={busyAction === 'add-contract'}
                  className="rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-5 py-2 text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  Archiver l’acte juridique
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                Registre Juridique : Prestataires locaux, Offres &amp; Partenaires
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'ALL', label: `Tous (${contracts.length})` },
                    { id: 'provider', label: 'Prestataires locaux' },
                    { id: 'offer', label: 'Offres & Appels d’offres' },
                    { id: 'partner', label: 'Conventions Partenaires / Bailleurs' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setLegalFilter(f.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      legalFilter === f.id
                        ? 'bg-[#24180f] dark:bg-[#f6f2e7] text-white dark:text-[#140e0a]'
                        : 'border border-[#e9e2d4] dark:border-white/15 text-[#706052] dark:text-[#ada393]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredContracts.length === 0 ? (
              <p className="text-xs text-[#706052] dark:text-[#ada393]">
                Aucun contrat prestataire, offre ou convention partenaire archivé dans cette vue.
              </p>
            ) : (
              <div className="divide-y divide-[#e9e2d4] dark:divide-white/10 text-xs sm:text-sm">
                {filteredContracts.map((c) => (
                  <div
                    key={c.id}
                    className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {c.reference && (
                          <span className="font-mono text-xs text-[#706052] dark:text-[#ada393]">
                            {c.reference}
                          </span>
                        )}
                        <span className="font-semibold">{c.title}</span>
                        <span className="rounded border border-[#e9e2d4] dark:border-white/15 px-2 py-0.5 text-[11px]">
                          {c.contractKind || c.category}
                        </span>
                        {c.projectName && (
                          <span className="rounded bg-[#124c2a]/10 dark:bg-[#4da46b]/15 text-[#124c2a] dark:text-[#4da46b] px-2 py-0.5 text-[11px] font-semibold">
                            MEAL : {c.projectName}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#706052] dark:text-[#ada393]">
                        Contrepartie : <strong className="text-[#24180f] dark:text-[#f6f2e7]">{c.counterparty}</strong>
                        {c.amountMga ? ` · Montant ${formatMga(c.amountMga)}` : ''}
                        {` · Échéance ${c.expiresAt}`}
                        {c.notes ? ` · ${c.notes}` : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {hasDocumentsModule &&
                        (c.linkedDocumentRef ? (
                          <button
                            type="button"
                            onClick={() => onNavigateSection('documents')}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#124c2a]/30 px-2.5 py-1 text-xs font-mono font-semibold text-[#124c2a] dark:text-[#4da46b] hover:bg-[#c2400c]/10 cursor-pointer"
                          >
                            <FileSignature className="w-3.5 h-3.5" />
                            {c.linkedDocumentRef}
                          </button>
                        ) : (
                          canUpdate && (
                            <button
                              type="button"
                              disabled={busyAction === `doc-contract-${c.id}`}
                              onClick={() =>
                                void onRunAction(
                                  `doc-contract-${c.id}`,
                                  `/api/v1/finance/contracts/${c.id}`,
                                  'PATCH',
                                  { sendToDocuments: true }
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#e9e2d4] dark:border-white/15 px-2.5 py-1 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
                            >
                              <FileSignature className="w-3.5 h-3.5" />
                              Envoyer à signer
                            </button>
                          )
                        ))}

                      {canUpdate ? (
                        <select
                          aria-label={`Statut du contrat ${c.title}`}
                          value={c.status}
                          disabled={busyAction === `st-contract-${c.id}`}
                          onChange={(e) =>
                            void onRunAction(
                              `st-contract-${c.id}`,
                              `/api/v1/finance/contracts/${c.id}`,
                              'PATCH',
                              { status: e.target.value as LegalContract['status'] }
                            )
                          }
                          className={`rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-2.5 py-1 text-xs font-semibold ${
                            c.status === 'Conforme'
                              ? 'text-[#124c2a] dark:text-[#4da46b]'
                              : c.status === 'Clôturé'
                                ? 'text-[#706052] dark:text-[#ada393]'
                                : 'text-[#c2400c] dark:text-[#ef6c22]'
                          }`}
                        >
                          <option value="Conforme">Conforme</option>
                          <option value="En révision">En révision</option>
                          <option value="À renouveler">À renouveler</option>
                          <option value="Clôturé">Clôturé</option>
                        </select>
                      ) : (
                        <span
                          className={`text-xs font-semibold ${
                            c.status === 'Conforme'
                              ? 'text-[#124c2a] dark:text-[#4da46b]'
                              : 'text-[#c2400c] dark:text-[#ef6c22]'
                          }`}
                        >
                          {c.status}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'compliance' && (
        <div className="space-y-5">
          <section className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-[#c2400c] dark:text-[#ef6c22]" />
              <div>
                <h3 className="font-display text-base font-bold">Échéances administratives de l’organisation</h3>
                <p className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                  Enregistrez les dates d’expiration déclarées de votre NIF et de votre STAT. MisainaHUB signale ici les échéances dépassées ou proches (90 jours) ; ces rappels sont indicatifs et ne remplacent pas une vérification auprès des administrations.
                </p>
              </div>
            </div>

            <form onSubmit={saveComplianceDates} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {([
                  {
                    key: 'nif',
                    label: 'NIF',
                    identifier: erpState.nif,
                    value: nifExpiresAt,
                    setValue: setNifExpiresAt,
                  },
                  {
                    key: 'stat',
                    label: 'STAT',
                    identifier: erpState.stat,
                    value: statExpiresAt,
                    setValue: setStatExpiresAt,
                  },
                ] as const).map((document) => {
                  const status = complianceStatus(document.value);
                  return (
                    <label
                      key={document.key}
                      className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] p-4 text-xs"
                    >
                      <span className="font-bold">{document.label}</span>
                      <span className="ml-2 font-mono text-[#706052] dark:text-[#ada393]">
                        {document.identifier || 'Numéro non renseigné'}
                      </span>
                      <input
                        type="date"
                        value={document.value}
                        disabled={!canUpdate}
                        onChange={(event) => document.setValue(event.target.value)}
                        className="mt-2 block w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 disabled:opacity-60"
                      />
                      <span
                        className={`mt-2 inline-flex items-center gap-1 font-semibold ${
                          status.tone === 'critical'
                            ? 'text-[#c6001e]'
                            : status.tone === 'warning'
                              ? 'text-[#9a4f00] dark:text-[#ffb15c]'
                              : status.tone === 'valid'
                                ? 'text-[#124c2a] dark:text-[#4da46b]'
                                : 'text-[#706052] dark:text-[#ada393]'
                        }`}
                      >
                        {(status.tone === 'critical' || status.tone === 'warning') && (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        )}
                        {status.label}
                      </span>
                    </label>
                  );
                })}
              </div>
              {canUpdate && (
                <button
                  type="submit"
                  disabled={busyAction === 'save-compliance-dates'}
                  className="rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer disabled:opacity-50"
                >
                  {busyAction === 'save-compliance-dates' ? 'Enregistrement…' : 'Enregistrer les échéances'}
                </button>
              )}
            </form>
          </section>
        </div>
      )}

      {/* TAB 5: AUDIT TRAIL */}
      {activeTab === 'audit' && (
        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
          <h3 className="font-display text-base font-bold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
            Journal d’audit immuable de l’organisation
          </h3>
          <div className="divide-y divide-[#e9e2d4] dark:divide-white/10 text-xs">
            {erpState.auditLogs.slice(0, 25).map((log) => (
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
      )}
    </div>
  );
};

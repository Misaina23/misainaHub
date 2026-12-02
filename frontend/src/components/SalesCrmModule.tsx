import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FileSignature,
  FileText,
  Lock,
  Plus,
  RefreshCw,
  TrendingUp,
  UploadCloud,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { CrmLead, ErpStatePayload, Invoice, SalesQuote } from '../types/erp';
import { formatMga } from '../utils/madagascarTax';
import {
  parsePaymentStatementCsv,
  reconcilePaymentStatement,
  type ReconciliationRow,
  type StatementTransaction,
} from '../utils/paymentReconciliation';
import { PaginatedTableBody } from './PaginatedTableBody';

export interface SalesQuickPrefill {
  key: number;
  inventoryItemId?: string;
  clientName?: string;
  targetTab?: 'invoices' | 'quotes';
}

interface SalesCrmModuleProps {
  erpState: ErpStatePayload;
  hasInventoryModule: boolean;
  hasDocumentsModule: boolean;
  canInvoiceRead: boolean;
  canInvoiceCreate: boolean;
  canInvoiceUpdate: boolean;
  canInvoiceApprove: boolean;
  canCrmCreate: boolean;
  canCrmUpdate: boolean;
  busyAction: string | null;
  quickPrefill: SalesQuickPrefill | null;
  onRunAction: (
    key: string,
    url: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>
  ) => Promise<void>;
  onNavigateDocuments: () => void;
}

type SalesTab = 'invoices' | 'reconciliation' | 'quotes' | 'crm';
type PaymentMethod = Invoice['paymentMethod'];

const PAYMENT_METHODS: PaymentMethod[] = [
  'MVola',
  'Orange Money',
  'Airtel Money',
  'Virement',
  'Espèces',
];

const normalizeClientName = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

const LEAD_STAGES: CrmLead['stage'][] = [
  'Prospection',
  'Qualification',
  'Devis envoyé',
  'Négociation',
  'Gagné',
];

export const SalesCrmModule: React.FC<SalesCrmModuleProps> = ({
  erpState,
  hasInventoryModule,
  hasDocumentsModule,
  canInvoiceCreate,
  canInvoiceUpdate,
  canInvoiceApprove,
  canCrmCreate,
  canCrmUpdate,
  busyAction,
  quickPrefill,
  onRunAction,
  onNavigateDocuments,
}) => {
  const [activeTab, setActiveTab] = useState<SalesTab>('invoices');

  // Invoice form state
  const [invFilter, setInvFilter] = useState<'ALL' | 'paid' | 'pending' | 'cancelled'>('ALL');
  const [showInvForm, setShowInvForm] = useState(false);
  const [invClient, setInvClient] = useState('');
  const [invClientMemberId, setInvClientMemberId] = useState('');
  const [invNif, setInvNif] = useState('3000123456');
  const [invMethod, setInvMethod] = useState<PaymentMethod>('MVola');
  const [invAmountHt, setInvAmountHt] = useState('500000');
  const [invDiscount, setInvDiscount] = useState('0');
  const [invProject, setInvProject] = useState('');
  const [invNotes, setInvNotes] = useState('');
  const [invSendToDocs, setInvSendToDocs] = useState(false);
  const [invBillingMode, setInvBillingMode] = useState<'stock' | 'manual'>('manual');
  const [invDraftLines, setInvDraftLines] = useState<
    Array<{ inventoryItemId: string; quantity: number }>
  >([]);
  const [payMethodByInv, setPayMethodByInv] = useState<Record<string, PaymentMethod>>({});
  const [payRefByInv, setPayRefByInv] = useState<Record<string, string>>({});
  const [statementTransactions, setStatementTransactions] = useState<StatementTransaction[]>([]);
  const [statementFileName, setStatementFileName] = useState('');
  const [statementError, setStatementError] = useState('');

  // Quote form state
  const [showQuoteForm, setShowQuoteForm] = useState(false);
  const [quoteClient, setQuoteClient] = useState('');
  const [quoteNif, setQuoteNif] = useState('3000123456');
  const [quoteValidUntil, setQuoteValidUntil] = useState(
    new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10)
  );
  const [quoteDiscount, setQuoteDiscount] = useState('0');
  const [quoteManualHt, setQuoteManualHt] = useState('1200000');
  const [quoteMode, setQuoteMode] = useState<'stock' | 'manual'>('manual');
  const [quoteLines, setQuoteLines] = useState<Array<{ inventoryItemId: string; quantity: number }>>(
    []
  );
  const [quoteLinkedLeadId, setQuoteLinkedLeadId] = useState('');
  const [quoteProject, setQuoteProject] = useState('');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [quoteSendToDocs, setQuoteSendToDocs] = useState(false);

  // CRM Lead form state
  const [showLeadForm, setShowLeadForm] = useState(false);
  const [leadCompany, setLeadCompany] = useState('');
  const [leadContact, setLeadContact] = useState('');
  const [leadPhone, setLeadPhone] = useState('+261 34 ');
  const [leadCity, setLeadCity] = useState('Antananarivo');
  const [leadValue, setLeadValue] = useState('3500000');
  const [leadStage, setLeadStage] = useState<CrmLead['stage']>('Prospection');
  const [leadNotes, setLeadNotes] = useState('');

  const quotes = erpState.quotes || [];
  const leads = erpState.leads || [];
  const clientAccounts = erpState.members.filter(
    (member) => member.roleId === 'role-client' && member.status === 'active'
  );
  const hasStockCatalog = hasInventoryModule && erpState.inventory.length > 0;

  const knownProjects = useMemo(() => {
    const set = new Set<string>();
    (erpState.mealIndicators || []).forEach((m) => set.add(m.projectName));
    (erpState.tasks || []).forEach((t) => set.add(t.projectName));
    (erpState.fundingSources || []).forEach((f) => {
      if (f.projectName) set.add(f.projectName);
    });
    erpState.invoices.forEach((i) => {
      if (i.projectName) set.add(i.projectName);
    });
    quotes.forEach((q) => {
      if (q.projectName) set.add(q.projectName);
    });
    return Array.from(set);
  }, [erpState.mealIndicators, erpState.tasks, erpState.fundingSources, erpState.invoices, quotes]);

  // Handle quick-sell prefill from Inventory module
  useEffect(() => {
    if (!quickPrefill) return;
    if (quickPrefill.targetTab === 'quotes') {
      setActiveTab('quotes');
      setShowQuoteForm(true);
      if (quickPrefill.clientName) setQuoteClient(quickPrefill.clientName);
    } else {
      setActiveTab('invoices');
      setShowInvForm(true);
      if (quickPrefill.inventoryItemId) {
        setInvBillingMode('stock');
        setInvDraftLines([{ inventoryItemId: quickPrefill.inventoryItemId, quantity: 1 }]);
      }
      if (quickPrefill.clientName) setInvClient(quickPrefill.clientName);
    }
  }, [quickPrefill]);

  const invStockHtPreview = useMemo(() => {
    const gross = invDraftLines.reduce((sum, line) => {
      const item = erpState.inventory.find((i) => i.id === line.inventoryItemId);
      if (!item || line.quantity <= 0) return sum;
      return sum + item.unitPriceMga * line.quantity;
    }, 0);
    const disc = Math.max(0, Math.min(90, Number(invDiscount || 0)));
    return disc > 0 ? Math.round(gross * (1 - disc / 100)) : gross;
  }, [erpState.inventory, invDraftLines, invDiscount]);

  const quoteStockHtPreview = useMemo(() => {
    const gross = quoteLines.reduce((sum, line) => {
      const item = erpState.inventory.find((i) => i.id === line.inventoryItemId);
      if (!item || line.quantity <= 0) return sum;
      return sum + item.unitPriceMga * line.quantity;
    }, 0);
    const disc = Math.max(0, Math.min(90, Number(quoteDiscount || 0)));
    return disc > 0 ? Math.round(gross * (1 - disc / 100)) : gross;
  }, [erpState.inventory, quoteLines, quoteDiscount]);

  const salesMetrics = useMemo(() => {
    const paidTotal = erpState.invoices
      .filter((i) => i.status === 'paid')
      .reduce((acc, i) => acc + i.totalTtcMga, 0);
    const pendingTotal = erpState.invoices
      .filter((i) => i.status === 'pending' || i.status === 'overdue')
      .reduce((acc, i) => acc + i.totalTtcMga, 0);
    const openQuotesTotal = quotes
      .filter((q) => q.status === 'Brouillon' || q.status === 'Envoyé' || q.status === 'Accepté')
      .reduce((acc, q) => acc + q.totalTtcMga, 0);
    const openQuotesCount = quotes.filter(
      (q) => q.status === 'Brouillon' || q.status === 'Envoyé' || q.status === 'Accepté'
    ).length;
    const pipelineTotal = leads
      .filter((l) => l.stage !== 'Gagné')
      .reduce((acc, l) => acc + l.estimatedValueMga, 0);
    const wonLeadsCount = leads.filter((l) => l.stage === 'Gagné').length;

    return {
      paidTotal,
      pendingTotal,
      openQuotesTotal,
      openQuotesCount,
      pipelineTotal,
      wonLeadsCount,
    };
  }, [erpState.invoices, quotes, leads]);

  const reconciliationRows = useMemo(
    () =>
      reconcilePaymentStatement(
        statementTransactions,
        erpState.clientPaymentSubmissions || []
      ),
    [statementTransactions, erpState.clientPaymentSubmissions]
  );

  const importPaymentStatement = async (file?: File) => {
    if (!file) return;
    setStatementError('');
    if (file.size > 10 * 1024 * 1024) {
      setStatementError('Le relevé dépasse la taille maximale autorisée de 10 Mo.');
      return;
    }
    try {
      const transactions = parsePaymentStatementCsv(await file.text());
      setStatementTransactions(transactions);
      setStatementFileName(file.name);
    } catch (error) {
      setStatementTransactions([]);
      setStatementFileName('');
      setStatementError(
        error instanceof Error ? error.message : 'Impossible de lire ce relevé CSV.'
      );
    }
  };

  const reconcileSubmission = (row: ReconciliationRow) => {
    if (row.status !== 'matched' || !row.submission) return;
    return onRunAction(
      `reconcile-payment-${row.submission.id}`,
      `/api/v1/sales/client-payment-submissions/${row.submission.id}`,
      'PATCH',
      { status: 'accepted' }
    );
  };

  const filteredInvoices = useMemo(() => {
    if (invFilter === 'ALL') return erpState.invoices;
    if (invFilter === 'pending') {
      return erpState.invoices.filter((i) => i.status === 'pending' || i.status === 'overdue');
    }
    return erpState.invoices.filter((i) => i.status === invFilter);
  }, [erpState.invoices, invFilter]);

  const openNewInvoiceForm = () => {
    const firstAvailable = erpState.inventory.find((i) => i.quantityOnHand > 0);
    if (hasStockCatalog && firstAvailable && invDraftLines.length === 0) {
      setInvBillingMode('stock');
      setInvDraftLines([{ inventoryItemId: firstAvailable.id, quantity: 1 }]);
    }
    setShowInvForm((v) => !v);
  };

  const openNewQuoteForm = () => {
    const firstAvailable = erpState.inventory.find((i) => i.quantityOnHand > 0);
    if (hasStockCatalog && firstAvailable && quoteLines.length === 0) {
      setQuoteMode('stock');
      setQuoteLines([{ inventoryItemId: firstAvailable.id, quantity: 1 }]);
    }
    setShowQuoteForm((v) => !v);
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invClient.trim()) return;
    const useStock = invBillingMode === 'stock' && hasStockCatalog && invDraftLines.length > 0;
    if (useStock) {
      const validLines = invDraftLines.filter((l) => l.inventoryItemId && l.quantity > 0);
      if (validLines.length === 0) return;
      await onRunAction('add-inv', '/api/v1/sales/invoices', 'POST', {
        clientName: invClient.trim(),
        clientMemberId: invClientMemberId || undefined,
        clientNif: invNif.trim(),
        discountPercent: Number(invDiscount || 0),
        paymentMethod: invMethod,
        items: validLines,
        projectName: invProject.trim() || undefined,
        notes: invNotes.trim() || undefined,
        sendToDocuments: hasDocumentsModule ? invSendToDocs : false,
      });
    } else {
      await onRunAction('add-inv', '/api/v1/sales/invoices', 'POST', {
        clientName: invClient.trim(),
        clientMemberId: invClientMemberId || undefined,
        clientNif: invNif.trim(),
        subtotalHtMga: Number(invAmountHt),
        discountPercent: Number(invDiscount || 0),
        paymentMethod: invMethod,
        projectName: invProject.trim() || undefined,
        notes: invNotes.trim() || undefined,
        sendToDocuments: hasDocumentsModule ? invSendToDocs : false,
      });
    }
    setInvClient('');
    setInvClientMemberId('');
    setInvDiscount('0');
    setInvProject('');
    setInvNotes('');
    setInvDraftLines([]);
    setShowInvForm(false);
  };

  const handleCreateQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteClient.trim()) return;
    const useStock = quoteMode === 'stock' && hasStockCatalog && quoteLines.length > 0;
    if (useStock) {
      const validLines = quoteLines.filter((l) => l.inventoryItemId && l.quantity > 0);
      if (validLines.length === 0) return;
      await onRunAction('add-quote', '/api/v1/sales/quotes', 'POST', {
        clientName: quoteClient.trim(),
        clientNif: quoteNif.trim(),
        discountPercent: Number(quoteDiscount || 0),
        validUntil: quoteValidUntil,
        items: validLines,
        linkedLeadId: quoteLinkedLeadId || undefined,
        projectName: quoteProject.trim() || undefined,
        notes: quoteNotes.trim() || undefined,
        sendToDocuments: hasDocumentsModule ? quoteSendToDocs : false,
      });
    } else {
      await onRunAction('add-quote', '/api/v1/sales/quotes', 'POST', {
        clientName: quoteClient.trim(),
        clientNif: quoteNif.trim(),
        subtotalHtMga: Number(quoteManualHt),
        discountPercent: Number(quoteDiscount || 0),
        validUntil: quoteValidUntil,
        linkedLeadId: quoteLinkedLeadId || undefined,
        projectName: quoteProject.trim() || undefined,
        notes: quoteNotes.trim() || undefined,
        sendToDocuments: hasDocumentsModule ? quoteSendToDocs : false,
      });
    }
    setQuoteClient('');
    setQuoteDiscount('0');
    setQuoteProject('');
    setQuoteNotes('');
    setQuoteLinkedLeadId('');
    setQuoteLines([]);
    setShowQuoteForm(false);
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadCompany.trim() || !leadContact.trim()) return;
    await onRunAction('add-lead', '/api/v1/sales/leads', 'POST', {
      companyName: leadCompany.trim(),
      contactName: leadContact.trim(),
      phone: leadPhone.trim(),
      city: leadCity.trim(),
      estimatedValueMga: Number(leadValue || 0),
      stage: leadStage,
      notes: leadNotes.trim() || undefined,
    });
    setLeadCompany('');
    setLeadContact('');
    setLeadNotes('');
    setShowLeadForm(false);
  };

  const startQuoteFromLead = (lead: CrmLead) => {
    setActiveTab('quotes');
    setShowQuoteForm(true);
    setQuoteClient(lead.companyName);
    setQuoteLinkedLeadId(lead.id);
    if (lead.estimatedValueMga > 0) {
      setQuoteMode('manual');
      setQuoteManualHt(String(Math.round(lead.estimatedValueMga / 1.2)));
    }
  };

  const startInvoiceFromLead = (lead: CrmLead) => {
    setActiveTab('invoices');
    setShowInvForm(true);
    setInvClient(lead.companyName);
    if (lead.estimatedValueMga > 0 && !hasStockCatalog) {
      setInvBillingMode('manual');
      setInvAmountHt(String(Math.round(lead.estimatedValueMga / 1.2)));
    }
  };

  return (
    <div className="space-y-6">
      <datalist id="misainahub-crm-clients">
        {leads.map((l) => (
          <option key={l.id} value={l.companyName} />
        ))}
      </datalist>

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">
            Ventes, Facturation Ariary &amp; CRM
          </h2>
          <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
            Devis Proforma, facturation TVA 20% liée au stock, encaissements Mobile Money &amp; suivi prospects pour {erpState.name}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canInvoiceCreate && activeTab === 'invoices' && (
            <button
              type="button"
              onClick={openNewInvoiceForm}
              className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nouvelle facture Ariary
            </button>
          )}
          {canInvoiceCreate && activeTab === 'quotes' && (
            <button
              type="button"
              onClick={openNewQuoteForm}
              className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nouveau devis Proforma
            </button>
          )}
          {canCrmCreate && activeTab === 'crm' && (
            <button
              type="button"
              onClick={() => setShowLeadForm((v) => !v)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Nouveau prospect CRM
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
          <div className="text-xs text-[#706052] dark:text-[#ada393] flex items-center justify-between">
            <span>CA Encaissé (TTC)</span>
            <CreditCard className="w-3.5 h-3.5 text-[#124c2a] dark:text-[#4da46b]" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
            {formatMga(salesMetrics.paidTotal)}
          </div>
          <div className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
            {erpState.invoices.filter((i) => i.status === 'paid').length} facture(s) réglée(s)
          </div>
        </div>

        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
          <div className="text-xs text-[#706052] dark:text-[#ada393] flex items-center justify-between">
            <span>En attente d’encaissement</span>
            <ClipboardList className="w-3.5 h-3.5 text-[#c2400c] dark:text-[#ef6c22]" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
            {formatMga(salesMetrics.pendingTotal)}
          </div>
          <div className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
            {erpState.invoices.filter((i) => i.status === 'pending' || i.status === 'overdue').length} facture(s) ouverte(s)
          </div>
        </div>

        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
          <div className="text-xs text-[#706052] dark:text-[#ada393] flex items-center justify-between">
            <span>Devis Proforma en cours</span>
            <FileText className="w-3.5 h-3.5 text-[#24180f] dark:text-[#f6f2e7]" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold tabular-nums">
            {formatMga(salesMetrics.openQuotesTotal)}
          </div>
          <div className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
            {salesMetrics.openQuotesCount} devis ouvert(s) · {quotes.filter((q) => q.status === 'Converti en facture').length} converti(s)
          </div>
        </div>

        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
          <div className="text-xs text-[#706052] dark:text-[#ada393] flex items-center justify-between">
            <span>Pipeline CRM actif</span>
            <TrendingUp className="w-3.5 h-3.5 text-[#124c2a] dark:text-[#4da46b]" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold tabular-nums">
            {formatMga(salesMetrics.pipelineTotal)}
          </div>
          <div className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
            {leads.length} prospect(s) · {salesMetrics.wonLeadsCount} gagné(s)
          </div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#e9e2d4] dark:border-white/10 pb-3">
        {(
          [
            { id: 'invoices', label: `Factures & Encaissements (${erpState.invoices.length})`, icon: CreditCard },
            {
              id: 'reconciliation',
              label: `Rapprochement Mobile Money (${(erpState.clientPaymentSubmissions || []).filter((item) => item.status === 'pending').length})`,
              icon: RefreshCw,
            },
            { id: 'quotes', label: `Devis & Proforma (${quotes.length})`, icon: FileText },
            { id: 'crm', label: `Pipeline CRM & Prospects (${leads.length})`, icon: Users },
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

      {/* TAB 1: INVOICES */}
      {activeTab === 'invoices' && (
        <div className="space-y-5">
          {showInvForm && canInvoiceCreate && (
            <form
              onSubmit={handleCreateInvoice}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm font-bold">
                  Émettre une facture Ariary (+20% TVA)
                </div>
                {hasStockCatalog && (
                  <div className="inline-flex rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fcf7e8] dark:bg-[#140e0a] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setInvBillingMode('stock');
                        if (invDraftLines.length === 0) {
                          const first =
                            erpState.inventory.find((i) => i.quantityOnHand > 0) ||
                            erpState.inventory[0];
                          if (first) setInvDraftLines([{ inventoryItemId: first.id, quantity: 1 }]);
                        }
                      }}
                      className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                        invBillingMode === 'stock'
                          ? 'bg-[#24180f] text-[#fefcf4] dark:bg-[#ef6c22] dark:text-[#1a0b05]'
                          : 'text-[#706052] dark:text-[#ada393]'
                      }`}
                    >
                      Articles du stock (déduction auto)
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvBillingMode('manual')}
                      className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                        invBillingMode === 'manual'
                          ? 'bg-[#24180f] text-[#fefcf4] dark:bg-[#ef6c22] dark:text-[#1a0b05]'
                          : 'text-[#706052] dark:text-[#ada393]'
                      }`}
                    >
                      Prestation / Montant libre
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium mb-1">Client</label>
                  <input
                    required
                    list="misainahub-crm-clients"
                    value={invClient}
                    onChange={(e) => {
                      setInvClient(e.target.value);
                      const linkedAccount = clientAccounts.find(
                        (member) => member.id === invClientMemberId
                      );
                      if (linkedAccount && linkedAccount.fullName !== e.target.value) {
                        setInvClientMemberId('');
                      }
                    }}
                    placeholder="ex: Telma Entreprise"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                {clientAccounts.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium mb-1">Compte client pour le suivi mobile</label>
                    <select
                      value={invClientMemberId}
                      onChange={(event) => {
                        const client = clientAccounts.find((member) => member.id === event.target.value);
                        setInvClientMemberId(client?.id || '');
                        if (client) setInvClient(client.fullName);
                      }}
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                    >
                      <option value="">Aucun compte mobile lié</option>
                      {clientAccounts.map((client) => (
                        <option key={client.id} value={client.id}>
                          {client.fullName} · {client.email}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium mb-1">NIF Client</label>
                  <input
                    value={invNif}
                    onChange={(e) => setInvNif(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Mode prévu</label>
                  <select
                    value={invMethod}
                    onChange={(e) => setInvMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Remise (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={invDiscount}
                    onChange={(e) => setInvDiscount(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
                {invBillingMode === 'manual' || !hasStockCatalog ? (
                  <div>
                    <label className="block text-xs font-medium mb-1">Montant HT (MGA)</label>
                    <input
                      type="number"
                      min={1000}
                      value={invAmountHt}
                      onChange={(e) => setInvAmountHt(e.target.value)}
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                    />
                  </div>
                ) : (
                  <div className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#140e0a] px-3 py-2 text-xs">
                    <div className="text-[#706052] dark:text-[#ada393]">Total calculé TTC</div>
                    <div className="font-mono text-sm font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                      {formatMga(Math.round(invStockHtPreview * 1.2))}
                    </div>
                  </div>
                )}
              </div>

              {invBillingMode === 'stock' && hasStockCatalog && (
                <div className="space-y-2.5 rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#140e0a] p-3.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Lignes produits liées au stock</span>
                    <button
                      type="button"
                      onClick={() => {
                        const first =
                          erpState.inventory.find((i) => i.quantityOnHand > 0) ||
                          erpState.inventory[0];
                        if (first) {
                          setInvDraftLines((prev) => [
                            ...prev,
                            { inventoryItemId: first.id, quantity: 1 },
                          ]);
                        }
                      }}
                      className="inline-flex items-center gap-1 text-[#c2400c] dark:text-[#ef6c22] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Ajouter un article
                    </button>
                  </div>
                  {invDraftLines.map((line, idx) => {
                    const selectedItem = erpState.inventory.find(
                      (i) => i.id === line.inventoryItemId
                    );
                    const overStock = selectedItem
                      ? line.quantity > selectedItem.quantityOnHand
                      : false;
                    return (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <div className="sm:col-span-6">
                          <select
                            value={line.inventoryItemId}
                            onChange={(e) => {
                              const nextId = e.target.value;
                              setInvDraftLines((prev) =>
                                prev.map((l, i) => (i === idx ? { ...l, inventoryItemId: nextId } : l))
                              );
                            }}
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-1.5 text-xs"
                          >
                            {erpState.inventory.map((item) => (
                              <option
                                key={item.id}
                                value={item.id}
                                disabled={item.quantityOnHand <= 0}
                              >
                                {item.sku} · {item.name} — Dispo: {item.quantityOnHand} (
                                {formatMga(item.unitPriceMga)} HT)
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <input
                            type="number"
                            min={1}
                            max={selectedItem ? Math.max(1, selectedItem.quantityOnHand) : 9999}
                            value={line.quantity}
                            onChange={(e) => {
                              const q = Math.max(1, Number(e.target.value || 1));
                              setInvDraftLines((prev) =>
                                prev.map((l, i) => (i === idx ? { ...l, quantity: q } : l))
                              );
                            }}
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-1.5 text-xs font-mono"
                          />
                        </div>
                        <div className="sm:col-span-3 text-right font-mono text-xs tabular-nums">
                          {selectedItem
                            ? formatMga(selectedItem.unitPriceMga * line.quantity)
                            : '—'}
                          {overStock && (
                            <span className="block text-[10px] text-[#c6001e]">
                              Stock insuffisant
                            </span>
                          )}
                        </div>
                        <div className="sm:col-span-1 text-right">
                          {invDraftLines.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setInvDraftLines((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1 text-[#c6001e] cursor-pointer"
                              aria-label="Supprimer la ligne"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <div className="pt-2 border-t border-[#e9e2d4] dark:border-white/10 flex flex-wrap justify-between text-xs font-mono">
                    <span>HT net : {formatMga(invStockHtPreview)}</span>
                    <span>TVA 20% : {formatMga(Math.round(invStockHtPreview * 0.2))}</span>
                    <span className="font-bold">
                      TTC : {formatMga(Math.round(invStockHtPreview * 1.2))}
                    </span>
                  </div>
                </div>
              )}

              <datalist id="misainahub-sales-projects">
                {knownProjects.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 flex-1">
                  <input
                    type="text"
                    list="misainahub-sales-projects"
                    placeholder="Projet rattaché (optionnel)"
                    value={invProject}
                    onChange={(e) => setInvProject(e.target.value)}
                    className="w-52 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Conditions / Observations (optionnel)"
                    value={invNotes}
                    onChange={(e) => setInvNotes(e.target.value)}
                    className="flex-1 min-w-[200px] rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs"
                  />
                  {hasDocumentsModule && (
                    <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={invSendToDocs}
                        onChange={(e) => setInvSendToDocs(e.target.checked)}
                      />
                      Envoyer aussi pour signature / tampon
                    </label>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={
                    busyAction === 'add-inv' ||
                    (invBillingMode === 'stock' && hasStockCatalog && invStockHtPreview <= 0)
                  }
                  className="rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-5 py-2 text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {invBillingMode === 'stock' && hasStockCatalog
                    ? 'Émettre & déduire du stock'
                    : 'Émettre (+20% TVA)'}
                </button>
              </div>
            </form>
          )}

          {/* Filter pills */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'ALL', label: `Toutes (${erpState.invoices.length})` },
                {
                  id: 'paid',
                  label: `Réglées (${erpState.invoices.filter((i) => i.status === 'paid').length})`,
                },
                {
                  id: 'pending',
                  label: `En attente (${
                    erpState.invoices.filter((i) => i.status === 'pending' || i.status === 'overdue')
                      .length
                  })`,
                },
                {
                  id: 'cancelled',
                  label: `Annulées (${
                    erpState.invoices.filter((i) => i.status === 'cancelled').length
                  })`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setInvFilter(f.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  invFilter === f.id
                    ? 'bg-[#24180f] dark:bg-[#f6f2e7] text-white dark:text-[#140e0a]'
                    : 'border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] text-[#706052] dark:text-[#ada393]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredInvoices.length === 0 ? (
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center text-sm text-[#706052] dark:text-[#ada393]">
              Aucune facture dans cette vue pour {erpState.name}.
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
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <PaginatedTableBody columnCount={7} resetKey={invFilter}>
                  {filteredInvoices.map((inv) => {
                    const chosenMethod = payMethodByInv[inv.id] || inv.paymentMethod || 'MVola';
                    return (
                      <tr
                        key={inv.id}
                        className={inv.status === 'cancelled' ? 'opacity-65' : ''}
                      >
                        <td className="px-4 py-3 font-mono font-semibold">
                          <div>{inv.invoiceNumber}</div>
                          <div className="flex flex-wrap gap-1 mt-0.5">
                            {inv.stockDeducted && (
                              <span className="inline-block rounded bg-[#124c2a]/15 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[#124c2a] dark:text-[#4da46b]">
                                Stock déduit
                              </span>
                            )}
                            {inv.linkedQuoteNumber && (
                              <span className="inline-block rounded border border-[#e9e2d4] dark:border-white/15 px-1.5 py-0.5 font-mono text-[10px]">
                                {inv.linkedQuoteNumber}
                              </span>
                            )}
                            {inv.projectName && (
                              <span className="inline-block rounded bg-[#124c2a]/10 dark:bg-[#4da46b]/15 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[#124c2a] dark:text-[#4da46b]">
                                {inv.projectName}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium">{inv.clientName}</div>
                          <div className="text-xs font-mono text-[#706052] dark:text-[#ada393]">
                            NIF {inv.clientNif}
                            {inv.discountPercent ? ` · Remise ${inv.discountPercent}%` : ''}
                          </div>
                          {!inv.clientMemberId && canInvoiceUpdate && (
                            <select
                              aria-label={`Lier ${inv.invoiceNumber} à un compte client mobile`}
                              value=""
                              onChange={(event) => {
                                const clientMemberId = event.target.value;
                                if (!clientMemberId) return;
                                void onRunAction(
                                  `link-inv-client-${inv.id}`,
                                  `/api/v1/sales/invoices/${inv.id}/client`,
                                  'PATCH',
                                  { clientMemberId }
                                );
                              }}
                              className="mt-1 max-w-[220px] rounded border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-2 py-1 text-[10px]"
                            >
                              <option value="">
                                {clientAccounts.some(
                                  (member) =>
                                    normalizeClientName(member.fullName) ===
                                    normalizeClientName(inv.clientName)
                                )
                                  ? 'Lier au compte client mobile…'
                                  : 'Aucun compte client correspondant'}
                              </option>
                              {clientAccounts
                                .filter(
                                  (member) =>
                                    normalizeClientName(member.fullName) ===
                                    normalizeClientName(inv.clientName)
                                )
                                .map((member) => (
                                  <option key={member.id} value={member.id}>
                                    {member.fullName} · {member.email}
                                  </option>
                                ))}
                            </select>
                          )}
                          {inv.clientMemberId && (
                            <div className="mt-1 text-[10px] font-semibold text-[#124c2a] dark:text-[#4da46b]">
                              Compte client mobile lié
                            </div>
                          )}
                          {inv.items && inv.items.length > 0 && (
                            <div className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
                              {inv.items.map((l) => `${l.quantity}× ${l.sku} (${l.name})`).join(' · ')}
                            </div>
                          )}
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
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {hasDocumentsModule &&
                              (inv.linkedDocumentRef ? (
                                <button
                                  type="button"
                                  onClick={onNavigateDocuments}
                                  className="inline-flex items-center gap-1 rounded border border-[#124c2a]/30 px-2 py-1 font-mono text-[11px] font-semibold text-[#124c2a] dark:text-[#4da46b] cursor-pointer"
                                >
                                  <FileSignature className="w-3 h-3" />
                                  {inv.linkedDocumentRef}
                                </button>
                              ) : (
                                canInvoiceUpdate &&
                                inv.status !== 'cancelled' && (
                                  <button
                                    type="button"
                                    disabled={busyAction === `doc-inv-${inv.id}`}
                                    onClick={() =>
                                      void onRunAction(
                                        `doc-inv-${inv.id}`,
                                        `/api/v1/sales/invoices/${inv.id}/send-document`,
                                        'POST',
                                        {}
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-[#e9e2d4] dark:border-white/15 px-2 py-1 text-[11px] font-semibold hover:border-[#c2400c] cursor-pointer"
                                  >
                                    <FileSignature className="w-3 h-3" />
                                    Signer
                                  </button>
                                )
                              ))}

                            {inv.status === 'paid' ? (
                              <span className="inline-flex items-center gap-1 text-[#124c2a] dark:text-[#4da46b] font-semibold text-xs">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Réglée
                              </span>
                            ) : inv.status === 'cancelled' ? (
                              <span className="inline-flex items-center gap-1 text-[#706052] font-semibold text-xs">
                                <XCircle className="w-3.5 h-3.5" /> Annulée
                              </span>
                            ) : (
                              <>
                                {canInvoiceApprove ? (
                                  <div className="inline-flex flex-wrap items-center justify-end gap-1">
                                    <select
                                      aria-label={`Canal paiement ${inv.invoiceNumber}`}
                                      value={chosenMethod}
                                      onChange={(e) =>
                                        setPayMethodByInv((prev) => ({
                                          ...prev,
                                          [inv.id]: e.target.value as PaymentMethod,
                                        }))
                                      }
                                      className="rounded border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-1.5 py-1 text-[11px]"
                                    >
                                      {PAYMENT_METHODS.map((m) => (
                                        <option key={m} value={m}>
                                          {m}
                                        </option>
                                      ))}
                                    </select>
                                    <input
                                      type="text"
                                      maxLength={64}
                                      aria-label={`Référence paiement ${inv.invoiceNumber}`}
                                      placeholder="Réf. SMS / Bordereau"
                                      value={payRefByInv[inv.id] || ''}
                                      onChange={(e) =>
                                        setPayRefByInv((prev) => ({
                                          ...prev,
                                          [inv.id]: e.target.value,
                                        }))
                                      }
                                      className="w-32 rounded border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-2 py-1 font-mono text-[11px]"
                                    />
                                    <button
                                      type="button"
                                      disabled={busyAction === inv.id}
                                      onClick={() => {
                                        const customRef = (payRefByInv[inv.id] || '').trim();
                                        void onRunAction(
                                          inv.id,
                                          `/api/v1/sales/invoices/${inv.id}/pay`,
                                          'PATCH',
                                          {
                                            paymentMethod: chosenMethod,
                                            paymentReference: customRef || undefined,
                                          }
                                        ).then(() => {
                                          setPayRefByInv((prev) => {
                                            const next = { ...prev };
                                            delete next[inv.id];
                                            return next;
                                          });
                                        });
                                      }}
                                      className="rounded bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                    >
                                      Encaisser
                                    </button>
                                  </div>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-xs text-[#706052]">
                                    <Lock className="w-3 h-3" /> Validation requise
                                  </span>
                                )}
                                {canInvoiceUpdate && (
                                  <button
                                    type="button"
                                    disabled={busyAction === `cancel-${inv.id}`}
                                    onClick={() =>
                                      void onRunAction(
                                        `cancel-${inv.id}`,
                                        `/api/v1/sales/invoices/${inv.id}/cancel`,
                                        'PATCH',
                                        {}
                                      )
                                    }
                                    className="rounded border border-[#c6001e]/40 px-2 py-1 text-[11px] font-semibold text-[#c6001e] hover:bg-[#c6001e]/10 cursor-pointer"
                                  >
                                    Annuler
                                  </button>
                                )}
                              </>
                            )}
                          </div>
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

      {activeTab === 'reconciliation' && (
        <section className="space-y-5">
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl space-y-1">
                <h3 className="font-display text-base font-bold">Rapprochement du relevé Mobile Money</h3>
                <p className="text-xs text-[#706052] dark:text-[#ada393]">
                  Importez un relevé CSV MVola, Orange Money ou Airtel Money. Les transactions sont rapprochées des paiements déclarés par les clients selon la référence et le montant exact ; si l’opérateur figure dans le relevé, il doit aussi correspondre. L’import reste dans votre navigateur.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2.5 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer">
                <UploadCloud className="w-4 h-4" />
                Importer un relevé CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  onChange={(event) => {
                    void importPaymentStatement(event.currentTarget.files?.[0]);
                    event.currentTarget.value = '';
                  }}
                />
              </label>
            </div>
            <p className="text-[11px] text-[#706052] dark:text-[#ada393]">
              Colonnes attendues : <span className="font-mono">reference</span> et <span className="font-mono">amount</span>. Colonnes reconnues en option : <span className="font-mono">operator</span>, <span className="font-mono">paymentMethod</span> ou <span className="font-mono">canal</span>. CSV séparé par virgule, point-virgule ou tabulation.
            </p>
            {statementFileName && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#fcf7e8] dark:bg-[#140e0a] px-3 py-2 text-xs">
                <span>Relevé chargé : <strong>{statementFileName}</strong> · {statementTransactions.length} transaction(s)</span>
                <button
                  type="button"
                  onClick={() => {
                    setStatementTransactions([]);
                    setStatementFileName('');
                    setStatementError('');
                  }}
                  className="text-[#c2400c] dark:text-[#ef6c22] font-semibold cursor-pointer"
                >
                  Effacer le relevé
                </button>
              </div>
            )}
            {statementError && (
              <p role="alert" className="rounded-lg border border-[#c6001e]/30 bg-[#c6001e]/5 px-3 py-2 text-xs text-[#a00018] dark:text-[#ff8795]">
                {statementError}
              </p>
            )}
          </div>

          {statementTransactions.length > 0 && (
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-left">
                <thead>
                  <tr className="border-b border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] text-[#706052] dark:text-[#ada393]">
                    <th className="px-4 py-3 font-medium">Ligne / Référence</th>
                    <th className="px-4 py-3 font-medium text-right">Montant</th>
                    <th className="px-4 py-3 font-medium">Paiement client</th>
                    <th className="px-4 py-3 font-medium">Résultat</th>
                    <th className="px-4 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {reconciliationRows.map((row) => {
                    const statusLabels: Record<typeof row.status, string> = {
                      matched: 'Correspondance exacte',
                      unmatched: 'Aucun paiement déclaré',
                      ambiguous: 'Référence non unique',
                      'amount-mismatch': 'Montant différent',
                      'method-mismatch': 'Opérateur différent',
                      'already-processed': 'Déjà traité',
                      duplicate: 'Doublon dans le relevé',
                    };
                    const actionKey = row.submission
                      ? `reconcile-payment-${row.submission.id}`
                      : '';
                    return (
                      <tr key={`${row.transaction.rowNumber}-${row.transaction.reference}`} className="border-b border-[#e9e2d4]/70 dark:border-white/5">
                        <td className="px-4 py-3">
                          <div className="font-mono font-semibold">{row.transaction.reference}</div>
                          <div className="mt-0.5 text-[10px] text-[#706052] dark:text-[#ada393]">
                            Ligne {row.transaction.rowNumber}
                            {row.transaction.paymentMethod ? ` · ${row.transaction.paymentMethod}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatMga(row.transaction.amountMga)}</td>
                        <td className="px-4 py-3">
                          {row.submission ? (
                            <>
                              <div className="font-semibold">{row.submission.memberName}</div>
                              <div className="text-[10px] text-[#706052] dark:text-[#ada393]">{row.submission.invoiceNumber}</div>
                            </>
                          ) : <span className="text-[#706052] dark:text-[#ada393]">—</span>}
                        </td>
                        <td className={`px-4 py-3 font-semibold ${row.status === 'matched' ? 'text-[#124c2a] dark:text-[#4da46b]' : 'text-[#9a4f00] dark:text-[#ffb15c]'}`}>
                          {statusLabels[row.status]}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {row.status === 'matched' && row.submission ? (
                            canInvoiceApprove ? (
                              <button
                                type="button"
                                disabled={busyAction === actionKey}
                                onClick={() => void reconcileSubmission(row)}
                                className="rounded bg-[#124c2a] dark:bg-[#4da46b] px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
                              >
                                {busyAction === actionKey ? 'Validation…' : 'Valider le paiement'}
                              </button>
                            ) : <span className="text-[11px] text-[#706052]">Approbation requise</span>
                          ) : <span className="text-[11px] text-[#706052] dark:text-[#ada393]">Aucune action automatique</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: QUOTES / PROFORMA */}
      {activeTab === 'quotes' && (
        <div className="space-y-5">
          {showQuoteForm && canInvoiceCreate && (
            <form
              onSubmit={handleCreateQuote}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm font-bold">
                  Créer un Devis / Proforma Ariary (sans déduire le stock avant facturation)
                </div>
                {hasStockCatalog && (
                  <div className="inline-flex rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fcf7e8] dark:bg-[#140e0a] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setQuoteMode('stock');
                        if (quoteLines.length === 0) {
                          const first =
                            erpState.inventory.find((i) => i.quantityOnHand > 0) ||
                            erpState.inventory[0];
                          if (first) setQuoteLines([{ inventoryItemId: first.id, quantity: 1 }]);
                        }
                      }}
                      className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                        quoteMode === 'stock'
                          ? 'bg-[#24180f] text-[#fefcf4] dark:bg-[#ef6c22] dark:text-[#1a0b05]'
                          : 'text-[#706052] dark:text-[#ada393]'
                      }`}
                    >
                      Articles du catalogue
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuoteMode('manual')}
                      className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                        quoteMode === 'manual'
                          ? 'bg-[#24180f] text-[#fefcf4] dark:bg-[#ef6c22] dark:text-[#1a0b05]'
                          : 'text-[#706052] dark:text-[#ada393]'
                      }`}
                    >
                      Prestation libre
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium mb-1">Client / Prospect</label>
                  <input
                    required
                    list="misainahub-crm-clients"
                    value={quoteClient}
                    onChange={(e) => setQuoteClient(e.target.value)}
                    placeholder="Nom du client"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">NIF / Stat</label>
                  <input
                    value={quoteNif}
                    onChange={(e) => setQuoteNif(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Valable jusqu’au</label>
                  <input
                    type="date"
                    value={quoteValidUntil}
                    onChange={(e) => setQuoteValidUntil(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Remise (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={quoteDiscount}
                    onChange={(e) => setQuoteDiscount(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
                {quoteMode === 'manual' || !hasStockCatalog ? (
                  <div>
                    <label className="block text-xs font-medium mb-1">Montant HT (MGA)</label>
                    <input
                      type="number"
                      min={1000}
                      value={quoteManualHt}
                      onChange={(e) => setQuoteManualHt(e.target.value)}
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                    />
                  </div>
                ) : (
                  <div className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#140e0a] px-3 py-2 text-xs">
                    <div className="text-[#706052] dark:text-[#ada393]">Total Devis TTC</div>
                    <div className="font-mono text-sm font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                      {formatMga(Math.round(quoteStockHtPreview * 1.2))}
                    </div>
                  </div>
                )}
              </div>

              {quoteMode === 'stock' && hasStockCatalog && (
                <div className="space-y-2 rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#140e0a] p-3.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Articles chiffrés au devis</span>
                    <button
                      type="button"
                      onClick={() => {
                        const first =
                          erpState.inventory.find((i) => i.quantityOnHand > 0) ||
                          erpState.inventory[0];
                        if (first) {
                          setQuoteLines((prev) => [
                            ...prev,
                            { inventoryItemId: first.id, quantity: 1 },
                          ]);
                        }
                      }}
                      className="inline-flex items-center gap-1 text-[#c2400c] dark:text-[#ef6c22] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Ajouter ligne
                    </button>
                  </div>
                  {quoteLines.map((line, idx) => {
                    const selectedItem = erpState.inventory.find(
                      (i) => i.id === line.inventoryItemId
                    );
                    return (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <div className="sm:col-span-6">
                          <select
                            value={line.inventoryItemId}
                            onChange={(e) => {
                              const nextId = e.target.value;
                              setQuoteLines((prev) =>
                                prev.map((l, i) => (i === idx ? { ...l, inventoryItemId: nextId } : l))
                              );
                            }}
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-1.5 text-xs"
                          >
                            {erpState.inventory.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.sku} · {item.name} — Stock: {item.quantityOnHand} (
                                {formatMga(item.unitPriceMga)} HT)
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <input
                            type="number"
                            min={1}
                            value={line.quantity}
                            onChange={(e) => {
                              const q = Math.max(1, Number(e.target.value || 1));
                              setQuoteLines((prev) =>
                                prev.map((l, i) => (i === idx ? { ...l, quantity: q } : l))
                              );
                            }}
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-1.5 text-xs font-mono"
                          />
                        </div>
                        <div className="sm:col-span-3 text-right font-mono text-xs tabular-nums">
                          {selectedItem
                            ? formatMga(selectedItem.unitPriceMga * line.quantity)
                            : '—'}
                        </div>
                        <div className="sm:col-span-1 text-right">
                          {quoteLines.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setQuoteLines((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1 text-[#c6001e] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 flex-1">
                  <input
                    type="text"
                    list="misainahub-sales-projects"
                    placeholder="Projet rattaché (optionnel)"
                    value={quoteProject}
                    onChange={(e) => setQuoteProject(e.target.value)}
                    className="w-52 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Notes ou modalités de livraison (optionnel)"
                    value={quoteNotes}
                    onChange={(e) => setQuoteNotes(e.target.value)}
                    className="flex-1 min-w-[200px] rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs"
                  />
                  {hasDocumentsModule && (
                    <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={quoteSendToDocs}
                        onChange={(e) => setQuoteSendToDocs(e.target.checked)}
                      />
                      Envoyer aussi pour signature / visa
                    </label>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={busyAction === 'add-quote'}
                  className="rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-5 py-2 text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  Enregistrer le devis
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
            <h3 className="font-display text-base font-bold flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
              Devis &amp; Factures Proforma
            </h3>
            {quotes.length === 0 ? (
              <p className="text-xs text-[#706052] dark:text-[#ada393]">
                Aucun devis créé pour le moment. Créez un devis depuis ce panneau ou directement depuis un prospect CRM.
              </p>
            ) : (
              <div className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                {quotes.map((q) => (
                  <div
                    key={q.id}
                    className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold">{q.quoteNumber}</span>
                        <span className="font-semibold text-sm">{q.clientName}</span>
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                            q.status === 'Converti en facture' || q.status === 'Accepté'
                              ? 'bg-[#124c2a]/15 text-[#124c2a] dark:text-[#4da46b]'
                              : q.status === 'Refusé'
                                ? 'bg-[#c6001e]/15 text-[#c6001e]'
                                : 'bg-[#fcf7e8] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/15'
                          }`}
                        >
                          {q.status}
                        </span>
                        {q.convertedInvoiceNumber && (
                          <span className="font-mono text-xs text-[#124c2a] dark:text-[#4da46b] font-semibold">
                            → {q.convertedInvoiceNumber}
                          </span>
                        )}
                        {q.projectName && (
                          <span className="rounded bg-[#124c2a]/10 dark:bg-[#4da46b]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#124c2a] dark:text-[#4da46b]">
                            Projet : {q.projectName}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#706052] dark:text-[#ada393]">
                        Total TTC :{' '}
                        <strong className="font-mono text-[#24180f] dark:text-[#f6f2e7]">
                          {formatMga(q.totalTtcMga)}
                        </strong>{' '}
                        · Valide jusqu’au {q.validUntil}
                        {q.discountPercent ? ` · Remise ${q.discountPercent}%` : ''}
                        {q.items && q.items.length > 0
                          ? ` · ${q.items.map((l) => `${l.quantity}× ${l.sku}`).join(', ')}`
                          : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {hasDocumentsModule &&
                        (q.linkedDocumentRef ? (
                          <button
                            type="button"
                            onClick={onNavigateDocuments}
                            className="inline-flex items-center gap-1 rounded border border-[#124c2a]/30 px-2.5 py-1 font-mono text-xs font-semibold text-[#124c2a] dark:text-[#4da46b] cursor-pointer"
                          >
                            <FileSignature className="w-3.5 h-3.5" />
                            {q.linkedDocumentRef}
                          </button>
                        ) : (
                          canInvoiceUpdate && (
                            <button
                              type="button"
                              disabled={busyAction === `doc-q-${q.id}`}
                              onClick={() =>
                                void onRunAction(
                                  `doc-q-${q.id}`,
                                  `/api/v1/sales/quotes/${q.id}`,
                                  'PATCH',
                                  { sendToDocuments: true }
                                )
                              }
                              className="inline-flex items-center gap-1 rounded border border-[#e9e2d4] dark:border-white/15 px-2.5 py-1 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
                            >
                              <FileSignature className="w-3.5 h-3.5" />
                              Signer
                            </button>
                          )
                        ))}

                      {q.status !== 'Converti en facture' && canInvoiceUpdate && (
                        <select
                          aria-label={`Statut devis ${q.quoteNumber}`}
                          value={q.status}
                          onChange={(e) =>
                            void onRunAction(
                              `st-q-${q.id}`,
                              `/api/v1/sales/quotes/${q.id}`,
                              'PATCH',
                              { status: e.target.value as SalesQuote['status'] }
                            )
                          }
                          className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-2.5 py-1 text-xs font-semibold"
                        >
                          <option value="Brouillon">Brouillon</option>
                          <option value="Envoyé">Envoyé</option>
                          <option value="Accepté">Accepté</option>
                          <option value="Refusé">Refusé</option>
                        </select>
                      )}

                      {q.status !== 'Converti en facture' &&
                        q.status !== 'Refusé' &&
                        canInvoiceCreate && (
                          <button
                            type="button"
                            disabled={busyAction === `conv-${q.id}`}
                            onClick={() =>
                              void onRunAction(
                                `conv-${q.id}`,
                                `/api/v1/sales/quotes/${q.id}/convert`,
                                'POST',
                                { paymentMethod: 'MVola' }
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                            Convertir en Facture
                          </button>
                        )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CRM LEADS */}
      {activeTab === 'crm' && (
        <div className="space-y-5">
          {showLeadForm && canCrmCreate && (
            <form
              onSubmit={handleCreateLead}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <div className="sm:col-span-2 lg:col-span-4 text-xs font-semibold">
                Enregistrer un prospect ou une opportunité commerciale
              </div>
              <input
                type="text"
                required
                placeholder="Entreprise / Organisation"
                value={leadCompany}
                onChange={(e) => setLeadCompany(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Nom du contact"
                value={leadContact}
                onChange={(e) => setLeadContact(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Téléphone (+261...)"
                value={leadPhone}
                onChange={(e) => setLeadPhone(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
              />
              <input
                type="text"
                placeholder="Ville / Région"
                value={leadCity}
                onChange={(e) => setLeadCity(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                placeholder="Valeur estimée TTC (Ar)"
                value={leadValue}
                onChange={(e) => setLeadValue(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
              />
              <select
                value={leadStage}
                onChange={(e) => setLeadStage(e.target.value as CrmLead['stage'])}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                {LEAD_STAGES.map((st) => (
                  <option key={st} value={st}>
                    Étape : {st}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Besoin / Note (optionnel)"
                value={leadNotes}
                onChange={(e) => setLeadNotes(e.target.value)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={busyAction === 'add-lead'}
                className="rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-4 py-2 text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                Ajouter au pipeline
              </button>
            </form>
          )}

          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
            <h3 className="font-display text-base font-bold">Pipeline Commercial (CRM)</h3>
            {leads.length === 0 ? (
              <p className="text-xs text-[#706052] dark:text-[#ada393]">
                Aucun prospect enregistré pour le moment dans cet espace. Cliquez sur « + Nouveau prospect CRM » pour démarrer votre suivi commercial.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {leads.map((lead) => (
                  <div
                    key={lead.id}
                    className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fffcf1] dark:bg-[#140e0a] p-4 space-y-3"
                  >
                    <div>
                      <div className="font-semibold text-sm">{lead.companyName}</div>
                      <div className="text-xs text-[#706052] dark:text-[#ada393]">
                        {lead.contactName} · {lead.city} · {lead.phone}
                      </div>
                      {lead.notes && (
                        <div className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
                          {lead.notes}
                        </div>
                      )}
                    </div>
                    <div className="font-mono text-sm font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
                      {formatMga(lead.estimatedValueMga)}
                    </div>
                    <select
                      disabled={!canCrmUpdate}
                      value={lead.stage}
                      onChange={(e) =>
                        void onRunAction(
                          lead.id,
                          `/api/v1/sales/leads/${lead.id}`,
                          'PATCH',
                          { stage: e.target.value }
                        )
                      }
                      className="w-full rounded-md border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-1.5 text-xs font-medium disabled:opacity-60"
                    >
                      {LEAD_STAGES.map((st) => (
                        <option key={st} value={st}>
                          Étape : {st}
                        </option>
                      ))}
                    </select>
                    {canInvoiceCreate && (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => startQuoteFromLead(lead)}
                          className="flex-1 rounded-md border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2 py-1.5 text-[11px] font-semibold hover:border-[#124c2a] cursor-pointer"
                        >
                          Créer Devis
                        </button>
                        <button
                          type="button"
                          onClick={() => startInvoiceFromLead(lead)}
                          className="flex-1 rounded-md bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-2 py-1.5 text-[11px] font-semibold cursor-pointer"
                        >
                          Facturer
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

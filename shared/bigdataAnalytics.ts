export interface OperationalBiInput {
  invoices: Array<{
    totalTtcMga: number;
    amountPaidMga?: number;
    status: 'paid' | 'pending' | 'overdue' | 'cancelled';
    dueAt: string;
    paymentMethod: string;
  }>;
  employees: Array<{
    grossSalaryMga: number;
    status: 'active' | 'on_leave' | 'inactive';
  }>;
  inventory: Array<{
    sku: string;
    quantityOnHand: number;
    reorderThreshold: number;
  }>;
  financeExpenses: Array<{
    amountMga: number;
    status: 'Engagée' | 'Payée';
  }>;
  contracts: Array<{ status: string }>;
  leaves: Array<{ status: string }>;
  mealIndicators: Array<{
    baselineValue: number;
    targetValue: number;
    actualValue: number;
  }>;
}

export interface OperationalBiReport {
  calculatedAt: string;
  paidInvoiceTotalMga: number;
  outstandingReceivablesMga: number;
  overdueReceivablesMga: number;
  receivablesDue90dMga: number;
  monthlyGrossPayrollMga: number;
  projectedPayrollCost90dMga: number;
  openCommitmentsMga: number;
  projectedNetFlows90dMga: number;
  activeEmployeeCount: number;
  openInvoiceCount: number;
  overdueInvoiceCount: number;
  lowStockCount: number;
  anomalyAlerts: Array<{
    severity: 'info' | 'warning' | 'critical';
    domain: string;
    message: string;
  }>;
  channelDistribution: Array<{
    channel: string;
    totalMga: number;
    sharePercent: number;
  }>;
}

function amountRemaining(invoice: OperationalBiInput['invoices'][number]): number {
  return Math.max(
    0,
    invoice.totalTtcMga -
      (invoice.amountPaidMga ?? (invoice.status === 'paid' ? invoice.totalTtcMga : 0))
  );
}

export function calculateOperationalBiReport(
  input: OperationalBiInput,
  now: Date = new Date()
): OperationalBiReport {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const horizon = new Date(today);
  horizon.setDate(horizon.getDate() + 90);
  const toIsoDate = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate()
    ).padStart(2, '0')}`;
  const todayIso = toIsoDate(today);
  const horizonIso = toIsoDate(horizon);

  const paidInvoices = input.invoices.filter((invoice) => invoice.status === 'paid');
  const openInvoices = input.invoices.filter(
    (invoice) => invoice.status === 'pending' || invoice.status === 'overdue'
  );
  const overdueInvoices = openInvoices.filter((invoice) => invoice.status === 'overdue');
  const activeEmployees = input.employees.filter((employee) => employee.status === 'active');
  const lowStocks = input.inventory.filter(
    (item) => item.quantityOnHand <= item.reorderThreshold
  );
  const openCommitmentsMga = input.financeExpenses
    .filter((expense) => expense.status === 'Engagée')
    .reduce((total, expense) => total + expense.amountMga, 0);
  const monthlyGrossPayrollMga = activeEmployees.reduce(
    (total, employee) => total + employee.grossSalaryMga,
    0
  );
  const receivablesDue90dMga = input.invoices
    .filter(
      (invoice) =>
        invoice.status === 'pending' &&
        invoice.dueAt >= todayIso &&
        invoice.dueAt <= horizonIso
    )
    .reduce((total, invoice) => total + amountRemaining(invoice), 0);
  const projectedPayrollCost90dMga = Math.round(monthlyGrossPayrollMga * 1.19 * 3);
  const outstandingReceivablesMga = openInvoices.reduce(
    (total, invoice) => total + amountRemaining(invoice),
    0
  );
  const overdueReceivablesMga = overdueInvoices.reduce(
    (total, invoice) => total + amountRemaining(invoice),
    0
  );
  const projectedNetFlows90dMga =
    receivablesDue90dMga - openCommitmentsMga - projectedPayrollCost90dMga;

  const channelTotals = new Map<string, number>();
  for (const invoice of paidInvoices) {
    channelTotals.set(
      invoice.paymentMethod,
      (channelTotals.get(invoice.paymentMethod) || 0) + invoice.totalTtcMga
    );
  }
  const channelTotalMga = [...channelTotals.values()].reduce(
    (total, value) => total + value,
    0
  );
  const channelDistribution = [...channelTotals.entries()].map(([channel, totalMga]) => ({
    channel,
    totalMga,
    sharePercent: channelTotalMga
      ? Math.round((totalMga / channelTotalMga) * 100)
      : 0,
  }));

  const anomalyAlerts: OperationalBiReport['anomalyAlerts'] = [];
  if (overdueInvoices.length) {
    anomalyAlerts.push({
      severity: 'critical',
      domain: 'Ventes & Trésorerie',
      message: `${overdueInvoices.length} facture(s) en retard représentent ${overdueReceivablesMga.toLocaleString('fr-FR')} Ar à recouvrer.`,
    });
  }
  if (lowStocks.length) {
    anomalyAlerts.push({
      severity: 'warning',
      domain: 'Achats & Stocks',
      message: `${lowStocks.length} référence(s) sont sous leur seuil de réapprovisionnement (${lowStocks
        .slice(0, 5)
        .map((item) => item.sku)
        .join(', ')}${lowStocks.length > 5 ? ', …' : ''}).`,
    });
  }
  const renewingContracts = input.contracts.filter(
    (contract) => contract.status === 'À renouveler'
  ).length;
  if (renewingContracts) {
    anomalyAlerts.push({
      severity: 'warning',
      domain: 'Finance & Juridique',
      message: `${renewingContracts} contrat(s) sont signalés à renouveler.`,
    });
  }
  const pendingLeaves = input.leaves.filter((leave) => leave.status === 'pending').length;
  if (pendingLeaves) {
    anomalyAlerts.push({
      severity: 'info',
      domain: 'RH & Paie',
      message: `${pendingLeaves} demande(s) de congé attendent une décision.`,
    });
  }
  const laggingIndicators = input.mealIndicators.filter((indicator) => {
    const span = indicator.targetValue - indicator.baselineValue;
    return span !== 0 &&
      ((indicator.actualValue - indicator.baselineValue) / span) * 100 < 40;
  }).length;
  if (laggingIndicators) {
    anomalyAlerts.push({
      severity: 'warning',
      domain: 'Projets & MEAL',
      message: `${laggingIndicators} indicateur(s) MEAL sont sous 40 % de progression vers leur cible.`,
    });
  }
  if (projectedNetFlows90dMga < 0) {
    anomalyAlerts.push({
      severity: 'warning',
      domain: 'Scénario de trésorerie',
      message: 'Les créances attendues ne couvrent pas les engagements recensés et la masse salariale estimée sur 90 jours.',
    });
  }
  if (anomalyAlerts.length === 0) {
    anomalyAlerts.push({
      severity: 'info',
      domain: 'Gouvernance',
      message: 'Aucun signal ne dépasse actuellement les règles de contrôle disponibles.',
    });
  }

  return {
    calculatedAt: now.toISOString(),
    paidInvoiceTotalMga: paidInvoices.reduce(
      (total, invoice) => total + invoice.totalTtcMga,
      0
    ),
    outstandingReceivablesMga,
    overdueReceivablesMga,
    receivablesDue90dMga,
    monthlyGrossPayrollMga,
    projectedPayrollCost90dMga,
    openCommitmentsMga,
    projectedNetFlows90dMga,
    activeEmployeeCount: activeEmployees.length,
    openInvoiceCount: openInvoices.length,
    overdueInvoiceCount: overdueInvoices.length,
    lowStockCount: lowStocks.length,
    anomalyAlerts,
    channelDistribution,
  };
}

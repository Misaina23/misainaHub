import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateOperationalBiReport } from '../../shared/bigdataAnalytics.ts';

test('operational BI totals and 90-day scenario use recorded balances and commitments', () => {
  const report = calculateOperationalBiReport(
    {
      invoices: [
        {
          totalTtcMga: 100_000,
          status: 'paid',
          dueAt: '2026-06-01',
          paymentMethod: 'MVola',
        },
        {
          totalTtcMga: 50_000,
          amountPaidMga: 10_000,
          status: 'pending',
          dueAt: '2026-06-20',
          paymentMethod: 'Virement',
        },
        {
          totalTtcMga: 40_000,
          amountPaidMga: 5_000,
          status: 'overdue',
          dueAt: '2026-05-01',
          paymentMethod: 'Espèces',
        },
        {
          totalTtcMga: 20_000,
          status: 'pending',
          dueAt: '2026-10-01',
          paymentMethod: 'Virement',
        },
        {
          totalTtcMga: 70_000,
          status: 'cancelled',
          dueAt: '2026-06-10',
          paymentMethod: 'MVola',
        },
      ],
      employees: [
        { grossSalaryMga: 1_000_000, status: 'active' },
        { grossSalaryMga: 2_000_000, status: 'inactive' },
      ],
      inventory: [{ sku: 'SKU-LOW', quantityOnHand: 2, reorderThreshold: 5 }],
      financeExpenses: [
        { amountMga: 80_000, status: 'Engagée' },
        { amountMga: 100_000, status: 'Payée' },
      ],
      contracts: [],
      leaves: [],
      mealIndicators: [],
    },
    new Date(2026, 5, 1, 12)
  );

  assert.equal(report.paidInvoiceTotalMga, 100_000);
  assert.equal(report.outstandingReceivablesMga, 95_000);
  assert.equal(report.overdueReceivablesMga, 35_000);
  assert.equal(report.receivablesDue90dMga, 40_000);
  assert.equal(report.monthlyGrossPayrollMga, 1_000_000);
  assert.equal(report.projectedPayrollCost90dMga, 3_570_000);
  assert.equal(report.openCommitmentsMga, 80_000);
  assert.equal(report.projectedNetFlows90dMga, -3_610_000);
  assert.equal(report.activeEmployeeCount, 1);
  assert.equal(report.openInvoiceCount, 3);
  assert.equal(report.overdueInvoiceCount, 1);
  assert.equal(report.lowStockCount, 1);
  assert.deepEqual(report.channelDistribution, [
    { channel: 'MVola', totalMga: 100_000, sharePercent: 100 },
  ]);
  assert.ok(report.anomalyAlerts.some((alert) => alert.severity === 'critical'));
});

test('operational BI reports zero-valued channels and no synthetic pipeline data', () => {
  const report = calculateOperationalBiReport(
    {
      invoices: [],
      employees: [],
      inventory: [],
      financeExpenses: [],
      contracts: [],
      leaves: [],
      mealIndicators: [],
    },
    new Date('2026-06-01T12:00:00.000Z')
  );

  assert.equal(report.projectedNetFlows90dMga, 0);
  assert.deepEqual(report.channelDistribution, []);
  assert.equal(report.anomalyAlerts.length, 1);
  assert.equal(report.anomalyAlerts[0].severity, 'info');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeProjectEffortSummary,
  isProjectMilestoneOverdue,
} from './projectMetrics.ts';

test('project effort totals include linked paid records and exclude unpaid or other projects', () => {
  assert.deepEqual(
    computeProjectEffortSummary(
      { id: 'project-a', title: 'Eau & Santé' },
      [
        { projectId: 'project-a', hours: 2.5, totalCostMga: 50000 },
        { projectId: 'project-a', hours: 1, totalCostMga: 20000 },
        { projectId: 'project-b', hours: 8, totalCostMga: 160000 },
      ],
      [
        { projectName: 'Eau & Santé', status: 'Payée', amountMga: 30000 },
        { projectName: 'Eau & Santé', status: 'Engagée', amountMga: 90000 },
        { projectName: 'Autre', status: 'Payée', amountMga: 70000 },
      ],
      [
        { projectName: 'Eau & Santé', status: 'paid', totalTtcMga: 250000 },
        { projectName: 'Eau & Santé', status: 'pending', totalTtcMga: 120000 },
        { projectName: 'Autre', status: 'paid', totalTtcMga: 80000 },
      ]
    ),
    {
      hours: 3.5,
      laborCostMga: 70000,
      paidExpenseMga: 30000,
      receivedRevenueMga: 250000,
      knownNetMga: 150000,
    }
  );
});

test('milestone due state uses dates but completed milestones are never overdue', () => {
  assert.equal(isProjectMilestoneOverdue('2026-12-01', 'En cours', '2026-12-02'), true);
  assert.equal(isProjectMilestoneOverdue('2026-12-01', 'Terminé', '2026-12-02'), false);
  assert.equal(isProjectMilestoneOverdue('2026-12-02', 'Planifié', '2026-12-02'), false);
});

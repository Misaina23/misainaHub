import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getPlatformPlan,
  isModuleAvailableForPlan,
} from '../../shared/platformPlans.ts';
import {
  isVerifiedSandboxPayment,
  type SandboxPaymentDetails,
} from './mvola.ts';

const expected = {
  amountMga: 85_000,
  reference: 'transaction-reference',
  serverCorrelationId: 'server-correlation-id',
  payerPhone: '0343500003',
};

const completedPayment: SandboxPaymentDetails = {
  status: 'completed',
  serverCorrelationId: expected.serverCorrelationId,
  objectReference: 'provider-transaction-id',
  amount: expected.amountMga,
  currency: 'Ar',
  transactionReference: expected.reference,
  transactionStatus: 'completed',
  debitParty: [{ key: 'msisdn', value: expected.payerPhone }],
  creditParty: [{ key: 'msisdn', value: '0343500004' }],
};

test('platform plan prices match the published monthly tiers', () => {
  assert.equal(getPlatformPlan('essentiel').monthlyMga, 50_000);
  assert.equal(getPlatformPlan('pro').monthlyMga, 85_000);
  assert.equal(getPlatformPlan('premium').monthlyMga, 125_000);
});

test('Documents and Big Data BI are restricted to Pro and Premium', () => {
  for (const moduleKey of ['documents', 'bigdata']) {
    assert.equal(isModuleAvailableForPlan('essentiel', moduleKey), false);
    assert.equal(isModuleAvailableForPlan('pro', moduleKey), true);
    assert.equal(isModuleAvailableForPlan('premium', moduleKey), true);
  }
  assert.equal(isModuleAvailableForPlan('essentiel', 'hr'), true);
});

test('MVola completion requires a completed status and matching transaction details', () => {
  assert.equal(isVerifiedSandboxPayment(completedPayment, expected), true);
  assert.equal(
    isVerifiedSandboxPayment({ ...completedPayment, amount: 50_000 }, expected),
    false
  );
  assert.equal(
    isVerifiedSandboxPayment({ ...completedPayment, transactionReference: 'other' }, expected),
    false
  );
  assert.equal(
    isVerifiedSandboxPayment({ ...completedPayment, status: 'pending' }, expected),
    false
  );
});

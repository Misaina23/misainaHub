import assert from 'node:assert/strict';
import test from 'node:test';
import {
  parsePaymentStatementCsv,
  reconcilePaymentStatement,
  type PaymentSubmissionForReconciliation,
} from './paymentReconciliation.ts';

const submissions: PaymentSubmissionForReconciliation[] = [
  {
    id: 'payment-1',
    invoiceNumber: 'FAC-001',
    memberName: 'Client A',
    amountMga: 125000,
    paymentMethod: 'MVola',
    paymentReference: 'MV-ABC 123',
    status: 'pending',
  },
  {
    id: 'payment-2',
    invoiceNumber: 'FAC-002',
    memberName: 'Client B',
    amountMga: 50000,
    paymentMethod: 'Orange Money',
    paymentReference: 'OM-456',
    status: 'accepted',
  },
];

test('parses semicolon CSV with quoted MGA amounts and normalizes operator names', () => {
  assert.deepEqual(
    parsePaymentStatementCsv(
      'Référence;Montant MGA;Opérateur\r\n"MV-ABC 123";"125 000 Ar";MVola'
    ),
    [
      {
        rowNumber: 2,
        reference: 'MV-ABC 123',
        amountMga: 125000,
        paymentMethod: 'MVola',
      },
    ]
  );
});

test('matches only unique exact reference, amount, and optional operator', () => {
  const transactions = parsePaymentStatementCsv(
    'reference,amount,operator\nMV-ABC 123,125000,MVola\nOM-456,50000,Orange Money\nNONE,7000,Airtel Money\nMV-ABC 123,125000,MVola'
  );
  const result = reconcilePaymentStatement(transactions, submissions);

  assert.deepEqual(
    result.map((row) => row.status),
    ['matched', 'already-processed', 'unmatched', 'duplicate']
  );
  assert.equal(result[0].submission?.id, 'payment-1');
  const mismatchedAmount = reconcilePaymentStatement(
    parsePaymentStatementCsv('reference,amount\nMV-ABC 123,100000'),
    submissions
  );
  assert.equal(mismatchedAmount[0].status, 'amount-mismatch');
});

test('rejects malformed or incomplete statements with an actionable error', () => {
  assert.throws(
    () => parsePaymentStatementCsv('reference,amount\nMV-1,0'),
    /Montant MGA invalide/
  );
  assert.throws(
    () => parsePaymentStatementCsv('date,description\n2026-12-01,payment'),
    /Colonnes obligatoires/
  );
});

test('does not auto-approve a payment when the operator differs or the reference is ambiguous', () => {
  const wrongOperator = reconcilePaymentStatement(
    parsePaymentStatementCsv('reference,amount,operator\nMV-ABC 123,125000,Airtel Money'),
    submissions
  );
  assert.equal(wrongOperator[0].status, 'method-mismatch');

  const ambiguous = reconcilePaymentStatement(
    parsePaymentStatementCsv('reference,amount\nMV-ABC 123,125000'),
    [
      ...submissions,
      {
        ...submissions[0],
        id: 'payment-3',
        invoiceNumber: 'FAC-003',
      },
    ]
  );
  assert.equal(ambiguous[0].status, 'ambiguous');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import type { ErpStatePayload, RentalPayment } from '../types/erp';
import { createRentalReceiptHtml } from './rentalReceipt.ts';

const organization: Pick<ErpStatePayload, 'name' | 'city' | 'nif' | 'stat'> = {
  name: '<img src=x onerror=alert(1)>',
  city: 'Antananarivo & environs',
  nif: '1234567890',
  stat: '2024 00000 00',
};

const payment: RentalPayment = {
  id: 'payment-1',
  receiptNumber: 'REC-LOC-2026-00001',
  leaseId: 'lease-1',
  listingId: 'listing-1',
  listingTitle: '<script>alert(1)</script>',
  listingReference: 'TRP-0001',
  tenantMemberId: 'member-1',
  tenantName: 'Client <b>Test</b>',
  rentalStartsAt: '2026-06-10',
  rentalEndsAt: '2026-06-12',
  billingPeriod: 'jour',
  rentalPriceMga: 50000,
  amountMga: 100000,
  paymentMethod: 'MVola',
  paymentReference: 'MV-123',
  paidAt: '2026-06-10',
  recordedBy: 'Responsable ventes',
  createdAt: '2026-06-10 09:00:00',
};

test('creates a printable receipt with the persisted payment and rental snapshot', () => {
  const html = createRentalReceiptHtml(organization, payment);

  assert.match(html, /REC-LOC-2026-00001/);
  assert.match(html, /Client &lt;b&gt;Test&lt;\/b&gt;/);
  assert.match(html, /TRP-0001/);
  assert.match(html, /2026-06-10 au 2026-06-12/);
  assert.match(html, /MV-123/);
  assert.match(html, /100[\s\u202f\u00a0]000/);
  assert.doesNotMatch(html, /<script>alert/);
  assert.doesNotMatch(html, /<img src=x/);
});

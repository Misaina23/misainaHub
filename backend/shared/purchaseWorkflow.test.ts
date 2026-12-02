import assert from 'node:assert/strict';
import test from 'node:test';
import { getSupplierInvoiceMatchError } from './purchaseWorkflow.ts';

const fullyReceivedOrder = {
  status: 'Reçue' as const,
  lines: [
    {
      inventoryItemId: 'item-1',
      sku: 'SKU-1',
      itemName: 'Article',
      quantityOrdered: 2,
      quantityReceived: 2,
      unitCostMga: 5000,
    },
  ],
};

test('only matches an exact invoice total after complete receipt', () => {
  assert.equal(getSupplierInvoiceMatchError(fullyReceivedOrder, 10_000), null);
  assert.match(
    getSupplierInvoiceMatchError(fullyReceivedOrder, 10_001) || '',
    /Écart de rapprochement/
  );
  assert.match(
    getSupplierInvoiceMatchError(
      { ...fullyReceivedOrder, status: 'Partiellement reçue' },
      10_000
    ) || '',
    /réception complète/
  );
});

test('prevents linking a second supplier invoice to the same order', () => {
  assert.match(
    getSupplierInvoiceMatchError(
      { ...fullyReceivedOrder, supplierInvoiceReference: 'FAC-001' },
      10_000
    ) || '',
    /déjà rapprochée/
  );
});

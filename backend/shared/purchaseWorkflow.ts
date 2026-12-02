import type { PurchaseOrderRecord } from './store.ts';

type InvoiceMatchOrder = Pick<
  PurchaseOrderRecord,
  'status' | 'lines' | 'supplierInvoiceReference' | 'financeExpenseId'
>;

export function calculatePurchaseOrderTotalMga(order: Pick<PurchaseOrderRecord, 'lines'>): number {
  return order.lines.reduce(
    (total, line) => total + line.quantityOrdered * line.unitCostMga,
    0
  );
}

export function getSupplierInvoiceMatchError(
  order: InvoiceMatchOrder,
  invoiceAmountMga: number
): string | null {
  if (
    order.status !== 'Reçue' ||
    order.lines.some((line) => line.quantityReceived !== line.quantityOrdered)
  ) {
    return 'La facture ne peut être rapprochée qu’après réception complète.';
  }
  if (order.supplierInvoiceReference || order.financeExpenseId) {
    return 'Une facture est déjà rapprochée à cette commande.';
  }

  const expectedAmountMga = calculatePurchaseOrderTotalMga(order);
  if (!Number.isSafeInteger(expectedAmountMga)) {
    return 'Le total de la commande dépasse la capacité autorisée.';
  }
  if (invoiceAmountMga !== expectedAmountMga) {
    return `Écart de rapprochement : commande ${expectedAmountMga.toLocaleString('fr-FR')} Ar, facture ${invoiceAmountMga.toLocaleString('fr-FR')} Ar.`;
  }
  return null;
}

import type { ErpStatePayload, RentalListing, RentalPayment } from '../types/erp';
import { formatMga } from './madagascarTax';

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character] || character;
  });

export function createRentalReceiptHtml(
  erpState: Pick<ErpStatePayload, 'name' | 'city' | 'nif' | 'stat'>,
  payment: RentalPayment,
  listing?: RentalListing
): string {
  const rentalPeriod = `${payment.rentalStartsAt}${payment.rentalEndsAt ? ` au ${payment.rentalEndsAt}` : ''}`;

  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Reçu ${escapeHtml(payment.receiptNumber)}</title>
<style>
body{font:15px Arial,sans-serif;color:#21170f;margin:0;padding:40px;background:#f5f2eb}
main{max-width:760px;margin:auto;padding:40px;background:#fff;border:1px solid #e8dfd1}
header{display:flex;justify-content:space-between;gap:24px;border-bottom:3px solid #c2400c;padding-bottom:20px}
h1{color:#c2400c;margin:28px 0 6px}h2{font-size:16px;margin:26px 0 10px}
.muted{color:#706052}.amount{font-size:26px;font-weight:bold;margin:24px 0}
table{width:100%;border-collapse:collapse}td{padding:10px 0;border-bottom:1px solid #eee}
td:first-child{color:#706052;width:42%}footer{margin-top:36px;font-size:12px;color:#706052}
@media print{body{padding:0;background:#fff}main{border:0;padding:20px}}
</style></head><body><main>
<header><div><strong>${escapeHtml(erpState.name)}</strong><div class="muted">${escapeHtml(erpState.city)} · NIF ${escapeHtml(erpState.nif)}</div><div class="muted">STAT ${escapeHtml(erpState.stat)}</div></div><div><strong>${escapeHtml(payment.receiptNumber)}</strong><div class="muted">Émis le ${escapeHtml(payment.paidAt)}</div></div></header>
<h1>REÇU DE PAIEMENT</h1><div class="muted">Encaissement enregistré pour une location ou réservation.</div>
<div class="amount">${escapeHtml(formatMga(payment.amountMga))}</div>
<h2>Détails du règlement</h2><table>
<tr><td>Payeur</td><td>${escapeHtml(payment.tenantName)}</td></tr>
<tr><td>Bien / véhicule</td><td>${escapeHtml(payment.listingTitle || listing?.title || 'Offre indisponible')} · ${escapeHtml(payment.listingReference || listing?.reference || payment.listingId)}</td></tr>
<tr><td>Période / réservation</td><td>${escapeHtml(rentalPeriod)} · tarif ${escapeHtml(formatMga(payment.rentalPriceMga))} / ${escapeHtml(payment.billingPeriod)}</td></tr>
<tr><td>Moyen de paiement</td><td>${escapeHtml(payment.paymentMethod)}</td></tr>
<tr><td>Référence de transaction</td><td>${escapeHtml(payment.paymentReference)}</td></tr>
<tr><td>Date d'encaissement</td><td>${escapeHtml(payment.paidAt)}</td></tr>
<tr><td>Enregistré par</td><td>${escapeHtml(payment.recordedBy)}</td></tr>
</table><footer>Ce reçu atteste uniquement l'encaissement indiqué ci-dessus. Il ne remplace pas une facture ni un document fiscal.</footer>
</main></body></html>`;
}

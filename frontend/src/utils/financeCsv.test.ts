import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFinanceCsv } from './financeCsv.ts';

test('builds a semicolon CSV with quoted values and formula-safe text', () => {
  assert.equal(
    buildFinanceCsv([
      ['Référence', 'Libellé', 'Montant'],
      ['DEP-001', '=HYPERLINK("https://example.invalid")', 125_000],
    ]),
    '"Référence";"Libellé";"Montant"\r\n"DEP-001";"\'=HYPERLINK(""https://example.invalid"")";"125000"'
  );
});

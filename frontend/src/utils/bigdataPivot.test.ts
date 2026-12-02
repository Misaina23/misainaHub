import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as XLSX from 'xlsx';
import { parseExcelBuffer, runAutonomousBigDataAgent } from '../../../backend/shared/geminiAgent.ts';
import type { BigDataDataset } from '../types/erp';
import { buildBigDataPivot } from './bigdataPivot';
import { buildBigDataWorkbook } from './bigdataWorkbook';

test('preserves source headers and exports pivot and governance sheets', async () => {
  const source = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    source,
    XLSX.utils.aoa_to_sheet([
      [' Région ', 'Budget MGA', ' Statut '],
      ['Nord', 100000, 'OK'],
      ['Nord', 100000, 'OK'],
      ['Sud', 200000, ''],
      ['Nord', 50000, 'En attente'],
    ]),
    'Import source'
  );

  const encoded = XLSX.write(source, { type: 'base64', bookType: 'xlsx' });
  const parsed = parseExcelBuffer(encoded, 'test.xlsx');
  const previousGeminiKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  let dataset: BigDataDataset;
  try {
    dataset = await runAutonomousBigDataAgent({
      fileName: 'test.xlsx',
      sheetName: parsed.sheetName,
      availableSheets: parsed.availableSheets,
      rows: parsed.rows,
      uploadedBy: 'test',
      orgName: 'test',
    });
  } finally {
    if (previousGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousGeminiKey;
  }

  assert.equal(dataset.columns[0].sourceHeader, ' Région ');
  assert.equal(dataset.qualityReport.cleanedRowsCount, 3);
  assert.equal(dataset.qualityReport.duplicatesRemoved, 1);
  assert.equal(dataset.columns[2].nullCount, 1);

  const pivot = buildBigDataPivot(
    dataset,
    dataset.columns[0].cleanKey,
    dataset.columns[2].cleanKey,
    dataset.columns[1].cleanKey,
    'sum'
  );
  assert.equal(pivot.grandTotal, 350000);
  assert.deepEqual(pivot.rows.find((row) => row.rowLabel === 'Nord')?.cells, [50000, 0, 100000]);
  const countPivot = buildBigDataPivot(
    dataset,
    dataset.columns[0].cleanKey,
    null,
    null,
    'count'
  );
  assert.equal(countPivot.grandTotal, 3);

  const workbook = buildBigDataWorkbook({
    dataset,
    pivot,
    rowKey: dataset.columns[0].cleanKey,
    valueKey: dataset.columns[1].cleanKey,
    aggregation: 'sum',
    chartType: 'bar',
    pivotChart: null,
    governanceScore: 100,
  });
  const roundTrip = XLSX.read(XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }), {
    type: 'buffer',
  });

  assert.deepEqual(roundTrip.SheetNames, [
    'Import source',
    'Tableau_Croise',
    'Tableau_de_Bord',
    'Gouvernance',
    'Donnees_Graphiques',
  ]);
  const dataRows = XLSX.utils.sheet_to_json<Array<string | number>>(roundTrip.Sheets['Import source'], {
    header: 1,
  });
  assert.deepEqual(dataRows[0], [' Région ', 'Budget MGA', ' Statut ']);

  const pivotRows = XLSX.utils.sheet_to_json<Array<string | number>>(
    roundTrip.Sheets['Tableau_Croise'],
    { header: 1 }
  );
  const nordRow = pivotRows.find((row) => row[0] === 'Nord');
  assert.equal(nordRow?.[pivotRows[0].length - 1], 150000);
});

import * as XLSX from 'xlsx';
import type { BigDataChartSpec, BigDataDataset } from '../types/erp';
import type { BigDataPivotSummary, PivotAggregation } from './bigdataPivot';

function appendSheet(
  workbook: XLSX.WorkBook,
  usedNames: Set<string>,
  rows: Array<Array<string | number | boolean | null>>,
  requestedName: string
): void {
  const base = requestedName.replace(/[\\/?*[\]:]/g, '_').slice(0, 31) || 'Feuille';
  let name = base;
  let suffix = 2;
  while (usedNames.has(name)) {
    const tail = `_${suffix++}`;
    name = `${base.slice(0, 31 - tail.length)}${tail}`;
  }
  usedNames.add(name);
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), name);
}

export function buildBigDataWorkbook(params: {
  dataset: BigDataDataset;
  pivot: BigDataPivotSummary;
  rowKey: string;
  valueKey: string;
  aggregation: PivotAggregation;
  chartType: 'bar' | 'line' | 'donut';
  pivotChart: BigDataChartSpec | null;
  governanceScore: number;
}): XLSX.WorkBook {
  const { dataset, pivot, rowKey, valueKey, aggregation, chartType, pivotChart, governanceScore } = params;
  const workbook = XLSX.utils.book_new();
  const usedNames = new Set<string>();
  const originalHeaders = dataset.columns.map(
    (column) => column.sourceHeader ?? column.originalHeader
  );
  const columnKeys = dataset.columns.map((column) => column.cleanKey);

  appendSheet(
    workbook,
    usedNames,
    [
      originalHeaders,
      ...dataset.cleanedRows.map((row) => columnKeys.map((key) => row[key] ?? '')),
    ],
    dataset.sheetName || 'Donnees_Propres'
  );

  const rowColumn = dataset.columns.find((column) => column.cleanKey === rowKey);
  const valueColumn = dataset.columns.find((column) => column.cleanKey === valueKey);
  const pivotRows: Array<Array<string | number | boolean | null>> = [
    [
      rowColumn?.sourceHeader ?? rowColumn?.originalHeader ?? 'Ligne',
      ...pivot.columnLabels,
      `Total ${valueColumn?.cleanLabel || 'Lignes'}`,
    ],
    ...pivot.rows.map((row) => [row.rowLabel, ...row.cells, row.total]),
    ['Total général', ...pivot.grandTotals, pivot.grandTotal],
  ];
  appendSheet(workbook, usedNames, pivotRows, 'Tableau_Croise');

  appendSheet(
    workbook,
    usedNames,
    [
      ['TABLEAU DE BORD BI', dataset.fileName],
      ['Feuille source', dataset.sheetName],
      ['Domaine', dataset.domain],
      ['En-tête source préservé', `Ligne ${dataset.qualityReport.headerRowDetected}`],
      ['Lignes brutes', dataset.qualityReport.totalRawRows],
      ['Lignes nettoyées', dataset.qualityReport.cleanedRowsCount],
      ['Lignes au-delà de la limite de stockage', dataset.qualityReport.rowsTruncated || 0],
      ['Groupes affichés dans le tableau croisé', pivot.rows.length],
      ['Groupes non affichés dans le tableau croisé', Math.max(0, pivot.totalRowCount - pivot.rows.length)],
      ['Sous-catégories totales du tableau croisé', pivot.totalColumnCount],
      ['Complétude des cellules', `${governanceScore}%`],
      ['Doublons supprimés', dataset.qualityReport.duplicatesRemoved],
      ['Valeurs manquantes traitées', dataset.qualityReport.missingValuesHandled],
      ['Colonnes', dataset.columns.length],
      [],
      ['INDICATEURS CLÉS', 'Valeur', 'Détail'],
      ...dataset.kpis.map((kpi) => [kpi.label, kpi.valueFormatted, kpi.subtitle]),
    ],
    'Tableau_de_Bord'
  );

  appendSheet(
    workbook,
    usedNames,
    [
      [
        'En-tête d’origine',
        'En-tête normalisé',
        'Type de données',
        'Valeurs non vides',
        'Valeurs vides',
        'Taux de valeurs vides',
        'Valeurs uniques',
        'Règle de nettoyage',
      ],
      ...dataset.columns.map((column) => {
        const denominator = Math.max(dataset.qualityReport.cleanedRowsCount, 1);
        return [
          column.sourceHeader ?? column.originalHeader,
          column.cleanLabel,
          column.semanticType,
          Math.max(0, dataset.qualityReport.cleanedRowsCount - column.nullCount),
          column.nullCount,
          `${Math.min(100, Math.round((column.nullCount / denominator) * 100))}%`,
          column.uniqueCount,
          column.cleaningRule,
        ];
      }),
    ],
    'Gouvernance'
  );

  const chartRows: Array<Array<string | number | boolean | null>> = [
    ['Graphique', 'Type', 'Catégorie', 'Valeur', 'Unité'],
  ];
  for (const chart of dataset.charts) {
    for (const point of chart.series) {
      chartRows.push([chart.title, chart.chartType, point.label, point.value, chart.aggregation]);
    }
  }
  if (pivotChart) {
    for (const row of pivot.rows) {
      chartRows.push([pivotChart.title, chartType, row.rowLabel, row.total, aggregation]);
    }
  }
  appendSheet(workbook, usedNames, chartRows, 'Donnees_Graphiques');

  return workbook;
}

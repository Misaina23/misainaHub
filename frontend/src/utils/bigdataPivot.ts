import type { BigDataDataset } from '../types/erp';

export type PivotAggregation = 'sum' | 'avg' | 'count' | 'min' | 'max' | 'distinct_count';

export interface BigDataPivotResult {
  rowLabel: string;
  cells: number[];
  total: number;
}

export interface BigDataPivotSummary {
  columnLabels: string[];
  totalColumnCount: number;
  rows: BigDataPivotResult[];
  totalRowCount: number;
  grandTotals: number[];
  grandTotal: number;
}

function isPresent(value: string | number | boolean | null | undefined): boolean {
  return value !== null && value !== undefined && String(value).trim() !== '';
}

function cellValue(
  rows: Array<Record<string, string | number | boolean | null>>,
  valueKey: string | null,
  aggregation: PivotAggregation
): number {
  const values = rows
    .map((row) => (valueKey ? row[valueKey] : null))
    .filter((value): value is string | number | boolean => isPresent(value));

  if (aggregation === 'count') return valueKey ? values.length : rows.length;
  if (aggregation === 'distinct_count') return new Set(values.map(String)).size;

  const numbers = values
    .map((value) => (typeof value === 'number' ? value : Number(value)))
    .filter(Number.isFinite);
  if (numbers.length === 0) return 0;
  if (aggregation === 'min') return Math.min(...numbers);
  if (aggregation === 'max') return Math.max(...numbers);
  const sum = numbers.reduce((total, value) => total + value, 0);
  return aggregation === 'avg' ? sum / numbers.length : sum;
}

export function buildBigDataPivot(
  dataset: BigDataDataset,
  rowKey: string,
  columnKey: string | null,
  valueKey: string | null,
  aggregation: PivotAggregation
): BigDataPivotSummary {
  if (!rowKey || !dataset.columns.some((column) => column.cleanKey === rowKey)) {
    return {
      columnLabels: [],
      totalColumnCount: 0,
      rows: [],
      totalRowCount: 0,
      grandTotals: [],
      grandTotal: 0,
    };
  }

  const allColumnLabels = columnKey
    ? Array.from(
        new Set(
          dataset.cleanedRows.map((row) => {
            const value = row[columnKey];
            return isPresent(value) ? String(value) : 'Non renseigné';
          })
        )
      ).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }))
    : ['Total'];
  const columnLabels = allColumnLabels.slice(0, 40);

  const rowGroups = new Map<string, typeof dataset.cleanedRows>();
  for (const row of dataset.cleanedRows) {
    const rawLabel = row[rowKey];
    const label = isPresent(rawLabel) ? String(rawLabel) : 'Non renseigné';
    const group = rowGroups.get(label);
    if (group) group.push(row);
    else rowGroups.set(label, [row]);
  }

  const sortedRowGroups = Array.from(rowGroups.entries()).sort(([a], [b]) =>
    a.localeCompare(b, 'fr', { numeric: true })
  );
  const rows = sortedRowGroups
    .slice(0, 500)
    .map(([rowLabel, groupRows]) => {
      const cells = columnLabels.map((columnLabel) => {
        const selectedRows = columnKey
          ? groupRows.filter((row) => {
              const value = row[columnKey];
              return (isPresent(value) ? String(value) : 'Non renseigné') === columnLabel;
            })
          : groupRows;
        return cellValue(selectedRows, valueKey, aggregation);
      });
      return {
        rowLabel,
        cells,
        total: cellValue(groupRows, valueKey, aggregation),
      };
    });

  const grandTotals = columnLabels.map((columnLabel) => {
    const selectedRows = columnKey
      ? dataset.cleanedRows.filter((row) => {
          const value = row[columnKey];
          return (isPresent(value) ? String(value) : 'Non renseigné') === columnLabel;
        })
      : dataset.cleanedRows;
    return cellValue(selectedRows, valueKey, aggregation);
  });

  return {
    columnLabels,
    totalColumnCount: allColumnLabels.length,
    rows,
    totalRowCount: sortedRowGroups.length,
    grandTotals,
    grandTotal: cellValue(dataset.cleanedRows, valueKey, aggregation),
  };
}

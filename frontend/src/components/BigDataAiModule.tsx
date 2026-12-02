import React, { useMemo, useRef, useState } from 'react';
import { PaginatedTableBody } from './PaginatedTableBody';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  BarChart3,
  Bot,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileCheck2,
  HelpCircle,
  Layers,
  Lock,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Table2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { BigDataChartSpec, BigDataDataset, ErpStatePayload } from '../types/erp';
import { buildBigDataPivot, type PivotAggregation } from '../utils/bigdataPivot';
import { buildBigDataWorkbook } from '../utils/bigdataWorkbook';
import { formatBiCalculatedAt } from '../utils/formatBiCalculatedAt';

interface BigDataAiModuleProps {
  erpState: ErpStatePayload;
  canCreate: boolean;
  busyAction: string | null;
  onRunAction: (
    key: string,
    url: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>
  ) => Promise<void>;
}

const CHART_PALETTE = ['#c2400c', '#124c2a', '#ef6c22', '#4da46b', '#8c3b16', '#24180f', '#706052'];

function formatPivotValue(value: number, isCurrency: boolean): string {
  const formatted = value.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  return isCurrency ? `${formatted} Ar` : formatted;
}

function renderSemanticBadge(type: string): { label: string; cls: string } {
  switch (type) {
    case 'currency_amount':
      return {
        label: 'Montant',
        cls: 'bg-[#124c2a]/12 text-[#124c2a] dark:text-[#4da46b]',
      };
    case 'numeric_metric':
      return {
        label: 'Métrique',
        cls: 'bg-[#c2400c]/12 text-[#c2400c] dark:text-[#ef6c22]',
      };
    case 'date':
      return {
        label: 'Date',
        cls: 'bg-[#24180f]/10 text-[#24180f] dark:bg-white/10 dark:text-[#f6f2e7]',
      };
    case 'category':
    case 'location':
      return {
        label: type === 'location' ? 'Localité' : 'Catégorie',
        cls: 'bg-[#fcf7e8] dark:bg-[#140e0a] text-[#706052] dark:text-[#ada393] border border-[#e9e2d4] dark:border-white/15',
      };
    case 'entity_name':
      return {
        label: 'Entité / Nom',
        cls: 'bg-[#fcf7e8] dark:bg-[#140e0a] text-[#24180f] dark:text-[#f6f2e7] border border-[#e9e2d4] dark:border-white/15',
      };
    default:
      return {
        label: type,
        cls: 'bg-[#f6f2e7] dark:bg-[#2a221d] text-[#706052] dark:text-[#ada393]',
      };
  }
}

const DynamicBiChartCard: React.FC<{
  chart: BigDataChartSpec;
  aggregationLabel?: string;
}> = ({ chart, aggregationLabel }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const items = chart.series.slice(0, 10);

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-2">
        <div className="text-sm font-bold">{chart.title}</div>
        <p className="text-xs text-[#706052] dark:text-[#ada393]">
          Aucune série exploitable détectée pour ce graphique.
        </p>
      </div>
    );
  }

  const maxVal = Math.max(...items.map((s) => Math.abs(s.value)), 1);
  const totalVal = items.reduce((acc, s) => acc + Math.max(0, s.value), 0) || 1;

  return (
    <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <h4 className="font-display text-sm sm:text-base font-bold truncate">{chart.title}</h4>
          <p className="text-xs text-[#706052] dark:text-[#ada393] leading-relaxed">
            {chart.insight}
          </p>
        </div>
        <span className="font-mono text-[10px] uppercase shrink-0 rounded border border-[#e9e2d4] dark:border-white/15 px-2 py-0.5 text-[#706052] dark:text-[#ada393]">
          {chart.chartType === 'line'
            ? 'Tendance'
            : chart.chartType === 'donut'
              ? 'Répartition'
              : 'Comparatif'}{' '}
          · {aggregationLabel || chart.aggregation}
        </span>
      </div>

      {chart.chartType === 'bar' && (
        <div className="space-y-2.5">
          {items.map((pt, idx) => {
            const pct = Math.max(4, Math.min(100, Math.round((Math.abs(pt.value) / maxVal) * 100)));
            const isHovered = hoverIdx === idx;
            return (
              <div
                key={`${pt.label}-${idx}`}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                className="space-y-1 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium truncate max-w-[60%]" title={pt.label}>
                    {pt.label}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[#24180f] dark:text-[#f6f2e7]">
                    {pt.formattedValue}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#fcf7e8] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length],
                      opacity: hoverIdx !== null && !isHovered ? 0.55 : 1,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {chart.chartType === 'line' && (
        <div className="space-y-2">
          <div className="relative w-full">
            <svg viewBox="0 0 460 175" className="w-full h-44 overflow-visible">
              {[0, 0.25, 0.5, 0.75, 1].map((g) => {
                const y = 18 + g * 120;
                return (
                  <line
                    key={g}
                    x1="20"
                    y1={y}
                    x2="444"
                    y2={y}
                    stroke="currentColor"
                    strokeOpacity="0.1"
                    strokeDasharray="3 3"
                  />
                );
              })}
              {(() => {
                const coords = items.map((pt, i) => {
                  const x =
                    items.length === 1
                      ? 230
                      : 28 + (i / (items.length - 1)) * 408;
                  const y = 138 - (Math.max(0, pt.value) / maxVal) * 116;
                  return { x, y, pt };
                });
                const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
                const areaPath =
                  coords.length > 1
                    ? `M ${coords[0].x} 138 L ${coords
                        .map((c) => `${c.x} ${c.y}`)
                        .join(' L ')} L ${coords[coords.length - 1].x} 138 Z`
                    : '';
                return (
                  <>
                    {areaPath && (
                      <path d={areaPath} fill="#c2400c" fillOpacity="0.12" />
                    )}
                    {coords.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#c2400c"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={polylinePoints}
                      />
                    )}
                    {coords.map((c, idx) => (
                      <g
                        key={`${c.pt.label}-${idx}`}
                        onMouseEnter={() => setHoverIdx(idx)}
                        onMouseLeave={() => setHoverIdx(null)}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={c.x}
                          cy={c.y}
                          r={hoverIdx === idx ? 5.5 : 4}
                          fill={hoverIdx === idx ? '#124c2a' : '#c2400c'}
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                        {(idx === 0 ||
                          idx === coords.length - 1 ||
                          coords.length <= 6 ||
                          hoverIdx === idx) && (
                          <text
                            x={c.x}
                            y="160"
                            textAnchor="middle"
                            fontSize="9.5"
                            fill="currentColor"
                            opacity="0.7"
                          >
                            {c.pt.label.slice(0, 12)}
                          </text>
                        )}
                      </g>
                    ))}
                  </>
                );
              })()}
            </svg>
          </div>
          {hoverIdx !== null && items[hoverIdx] ? (
            <div className="rounded-lg bg-[#fcf7e8] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/10 px-3 py-1.5 text-xs flex items-center justify-between">
              <span className="font-semibold">{items[hoverIdx].label}</span>
              <span className="font-mono font-bold text-[#c2400c] dark:text-[#ef6c22]">
                {items[hoverIdx].formattedValue}
              </span>
            </div>
          ) : (
            <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
              Survolez un point pour inspecter la valeur exacte ({items.length} périodes).
            </div>
          )}
        </div>
      )}

      {chart.chartType === 'donut' && (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
          <div className="sm:col-span-5 flex items-center justify-center">
            <svg viewBox="0 0 140 140" className="w-36 h-36 -rotate-90">
              {(() => {
                const radius = 50;
                const circumference = 2 * Math.PI * radius;
                let offset = 0;
                return items.map((pt, idx) => {
                  const share = Math.max(0, pt.value) / totalVal;
                  const segLen = share * circumference;
                  const currentOffset = offset;
                  offset += segLen;
                  return (
                    <circle
                      key={`${pt.label}-${idx}`}
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="transparent"
                      stroke={CHART_PALETTE[idx % CHART_PALETTE.length]}
                      strokeWidth={hoverIdx === idx ? 22 : 18}
                      strokeDasharray={`${segLen} ${circumference}`}
                      strokeDashoffset={-currentOffset}
                      onMouseEnter={() => setHoverIdx(idx)}
                      onMouseLeave={() => setHoverIdx(null)}
                      className="transition-all cursor-pointer"
                    />
                  );
                });
              })()}
            </svg>
          </div>
          <div className="sm:col-span-7 space-y-2">
            {items.map((pt, idx) => {
              const pct = Math.round((Math.max(0, pt.value) / totalVal) * 100);
              return (
                <div
                  key={`${pt.label}-${idx}`}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  className={`flex items-center justify-between gap-2 text-xs rounded px-2 py-1 ${
                    hoverIdx === idx ? 'bg-[#fcf7e8] dark:bg-[#140e0a]' : ''
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}
                    />
                    <span className="truncate font-medium" title={pt.label}>
                      {pt.label}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums shrink-0 text-[#706052] dark:text-[#ada393]">
                    <strong className="text-[#24180f] dark:text-[#f6f2e7]">{pct}%</strong> · {pt.formattedValue}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const BigDataAiModule: React.FC<BigDataAiModuleProps> = ({
  erpState,
  canCreate,
  busyAction,
  onRunAction,
}) => {
  const datasets = erpState.bigDataDatasets || [];
  const [selectedDatasetId, setSelectedDatasetId] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<
    'bi' | 'pivot' | 'governance' | 'table' | 'schema' | 'qa'
  >('bi');

  // Upload & local workbook cache (so sheet switching can re-trigger AI ingestion seamlessly)
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<{
    fileName: string;
    base64Data: string;
  } | null>(null);
  const [sheetSelection, setSheetSelection] = useState<string>('');

  // Table search & pagination
  const [tableQuery, setTableQuery] = useState('');
  const [page, setPage] = useState(0);
  const pageSize = 4;

  // BI Analyst Q&A
  const [qaInput, setQaInput] = useState('');
  const [pivotRowKey, setPivotRowKey] = useState('');
  const [pivotColumnKey, setPivotColumnKey] = useState('');
  const [pivotValueKey, setPivotValueKey] = useState('');
  const [pivotAggregation, setPivotAggregation] = useState<PivotAggregation>('sum');
  const [pivotChartType, setPivotChartType] = useState<'bar' | 'line' | 'donut'>('bar');

  const activeDataset: BigDataDataset | null = useMemo(() => {
    if (datasets.length === 0) return null;
    if (selectedDatasetId) {
      const found = datasets.find((d) => d.id === selectedDatasetId);
      if (found) return found;
    }
    return datasets[0];
  }, [datasets, selectedDatasetId]);

  const isIngesting = busyAction === 'bigdata-ai-ingest';
  const isAsking = activeDataset ? busyAction === `bigdata-ask-${activeDataset.id}` : false;

  const readFileAndIngest = (file: File, requestedSheet?: string) => {
    setUploadError(null);
    if (file.size > 11 * 1024 * 1024) {
      setUploadError('Fichier trop volumineux (limite 11 Mo pour l’analyse IA instantanée).');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') {
        setUploadError('Impossible de lire le fichier sélectionné.');
        return;
      }
      const base64Data = reader.result;
      setPendingFile({ fileName: file.name, base64Data });
      setPage(0);
      await onRunAction('bigdata-ai-ingest', '/api/v1/bigdata/ai-ingest', 'POST', {
        fileName: file.name,
        base64Data,
        sheetName: requestedSheet || undefined,
      });
    };
    reader.onerror = () => {
      setUploadError('Erreur de lecture locale du fichier Excel/CSV.');
    };
    reader.readAsDataURL(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    readFileAndIngest(file);
    e.target.value = '';
  };

  const handleSheetSwitch = async (targetSheet: string) => {
    setSheetSelection(targetSheet);
    if (!pendingFile || !targetSheet) return;
    setPage(0);
    await onRunAction('bigdata-ai-ingest', '/api/v1/bigdata/ai-ingest', 'POST', {
      fileName: pendingFile.fileName,
      base64Data: pendingFile.base64Data,
      sheetName: targetSheet,
    });
  };

  const handleAskQuestion = async (e: React.FormEvent, overrideQuestion?: string) => {
    e.preventDefault();
    if (!activeDataset) return;
    const q = (overrideQuestion ?? qaInput).trim();
    if (!q) return;
    await onRunAction(`bigdata-ask-${activeDataset.id}`, `/api/v1/bigdata/datasets/${activeDataset.id}/ask`, 'POST', {
      question: q,
    });
    if (!overrideQuestion) setQaInput('');
  };

  const handleExportCleanExcel = (
    dataset: BigDataDataset,
    pivot: typeof pivotResult
  ) => {
    const workbook = buildBigDataWorkbook({
      dataset,
      pivot,
      rowKey: effectiveRowKey,
      valueKey: effectiveValueKey,
      aggregation: effectivePivotAggregation,
      chartType: pivotChartType,
      pivotChart,
      governanceScore,
    });
    const cleanName = dataset.fileName.replace(/\.[^.]+$/, '') + '_clean_bi.xlsx';
    XLSX.writeFile(workbook, cleanName);
  };

  const handleExportCleanCsv = (ds: BigDataDataset) => {
    const headers = ds.columns.map((column) =>
      `"${(column.sourceHeader ?? column.originalHeader).replace(/"/g, '""')}"`
    );
    const keys = ds.columns.map((c) => c.cleanKey);
    const lines = [
      headers.join(';'),
      ...ds.cleanedRows.map((row) =>
        keys
          .map((k) => {
            const val = row[k];
            const str = val === null || val === undefined ? '' : String(val);
            return `"${str.replace(/"/g, '""')}"`;
          })
          .join(';')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = ds.fileName.replace(/\.[^.]+$/, '') + '_clean_bi.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const filteredRows = useMemo(() => {
    if (!activeDataset) return [];
    const q = tableQuery.trim().toLowerCase();
    if (!q) return activeDataset.cleanedRows;
    return activeDataset.cleanedRows.filter((row) =>
      Object.values(row).some((val) => val !== null && String(val).toLowerCase().includes(q))
    );
  }, [activeDataset, tableQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, totalPages - 1);
  const visibleRows = filteredRows.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  const categoryColumns = activeDataset?.columns.filter(
    (column) => !['currency_amount', 'numeric_metric'].includes(column.semanticType)
  ) || [];
  const numericColumns = activeDataset?.columns.filter(
    (column) => ['currency_amount', 'numeric_metric'].includes(column.semanticType)
  ) || [];
  const effectivePivotAggregation =
    numericColumns.length === 0 &&
    (pivotAggregation === 'sum' ||
      pivotAggregation === 'avg' ||
      pivotAggregation === 'min' ||
      pivotAggregation === 'max')
      ? 'count'
      : pivotAggregation;
  const pivotValueColumns =
    effectivePivotAggregation === 'count' || effectivePivotAggregation === 'distinct_count'
      ? activeDataset?.columns || []
      : numericColumns;
  const effectiveRowKey =
    activeDataset?.columns.some((column) => column.cleanKey === pivotRowKey)
      ? pivotRowKey
      : (categoryColumns[0] || activeDataset?.columns[0])?.cleanKey || '';
  const effectiveValueKey =
    effectivePivotAggregation === 'count' && !pivotValueKey
      ? ''
      : pivotValueColumns.some((column) => column.cleanKey === pivotValueKey)
        ? pivotValueKey
        : pivotValueColumns[0]?.cleanKey || '';
  const effectiveColumnKey =
    pivotColumnKey && pivotColumnKey !== effectiveRowKey &&
    activeDataset?.columns.some((column) => column.cleanKey === pivotColumnKey)
      ? pivotColumnKey
      : '';
  const pivotResult = useMemo(
    () =>
      activeDataset
        ? buildBigDataPivot(
            activeDataset,
            effectiveRowKey,
            effectiveColumnKey || null,
            effectiveValueKey || null,
            effectivePivotAggregation
          )
        : {
            columnLabels: [],
            totalColumnCount: 0,
            rows: [],
            totalRowCount: 0,
            grandTotals: [],
            grandTotal: 0,
          },
    [activeDataset, effectiveRowKey, effectiveColumnKey, effectiveValueKey, effectivePivotAggregation]
  );
  const pivotChart = useMemo<BigDataChartSpec | null>(() => {
    if (!activeDataset || pivotResult.rows.length === 0) return null;
    return {
      id: `pivot-${activeDataset.id}`,
      title: `${effectivePivotAggregation.replace('_', ' ')} par ${
        activeDataset.columns.find((column) => column.cleanKey === effectiveRowKey)?.cleanLabel || 'catégorie'
      }`,
      chartType: pivotChartType,
      groupByColumn: effectiveRowKey,
      metricColumn: effectiveValueKey || effectiveRowKey,
      aggregation:
        effectivePivotAggregation === 'sum' ||
        effectivePivotAggregation === 'avg' ||
        effectivePivotAggregation === 'count'
          ? effectivePivotAggregation
          : 'count',
      insight: `Visualisation interactive calculée sur ${activeDataset.qualityReport.cleanedRowsCount.toLocaleString('fr-FR')} lignes nettoyées.`,
      series: pivotResult.rows.slice(0, 10).map((row) => ({
        label: row.rowLabel,
        value: row.total,
        formattedValue: row.total.toLocaleString('fr-FR'),
      })),
    };
  }, [
    activeDataset,
    effectiveRowKey,
    effectiveValueKey,
    effectivePivotAggregation,
    pivotChartType,
    pivotResult.rows,
  ]);
  const governanceScore = useMemo(() => {
    if (!activeDataset || activeDataset.columns.length === 0) return 0;
    const cells = activeDataset.columns.length * Math.max(activeDataset.cleanedRows.length, 1);
    const missing = activeDataset.columns.reduce((sum, column) => sum + column.nullCount, 0);
    return Math.max(0, Math.round(((cells - Math.min(missing, cells)) / cells) * 100));
  }, [activeDataset]);
  const operationalReport = erpState.bigData;
  const formatMga = (value: number) => `${Math.round(value).toLocaleString('fr-FR')} Ar`;
  const reportCalculatedAt = formatBiCalculatedAt(operationalReport?.calculatedAt);

  return (
    <div className="space-y-6">
      {/* Header — Data platform, BI studio and optional AI analyst */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#c2400c] dark:text-[#ef6c22]" />
            Big Data, Gouvernance &amp; Business Intelligence
          </h2>
          <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
            Pilotez vos indicateurs, explorez vos données, créez des tableaux croisés et contrôlez leur qualité. L’agent IA complète les analyses, mais n’est pas nécessaire pour utiliser la BI.
          </p>
        </div>

        {canCreate ? (
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileInputChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={isIngesting}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2.5 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <UploadCloud className={`w-4 h-4 ${isIngesting ? 'animate-bounce' : ''}`} />
              {isIngesting ? 'Analyse et préparation des données...' : 'Importer Excel / CSV (.xlsx, .xls, .csv)'}
            </button>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-[#706052]">
            <Lock className="w-3.5 h-3.5" /> Lecture seule BI
          </span>
        )}
      </div>

      <section
        aria-labelledby="operational-bi-heading"
        className="rounded-2xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 id="operational-bi-heading" className="font-display text-lg font-bold">
              Pilotage de vos données ERP
            </h3>
            <p className="text-xs text-[#706052] dark:text-[#ada393]">
              Indicateurs calculés à partir des factures, engagements, effectifs et stocks enregistrés.
            </p>
          </div>
          <span className="text-[11px] text-[#706052] dark:text-[#ada393]">
            Actualisé le {reportCalculatedAt}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {[
            {
              label: 'Factures payées · cumul',
              value: formatMga(operationalReport.paidInvoiceTotalMga),
              detail: 'Factures au statut payé',
            },
            {
              label: 'Créances ouvertes',
              value: formatMga(operationalReport.outstandingReceivablesMga),
              detail: `${operationalReport.openInvoiceCount} facture(s) en attente ou en retard`,
            },
            {
              label: 'Masse salariale brute · mois',
              value: formatMga(operationalReport.monthlyGrossPayrollMga),
              detail: `${operationalReport.activeEmployeeCount} employé(s) actif(s)`,
            },
            {
              label: 'Engagements non réglés',
              value: formatMga(operationalReport.openCommitmentsMga),
              detail: 'Dépenses au statut « Engagée »',
            },
          ].map((metric) => (
            <div
              key={metric.label}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8]/60 dark:bg-[#140e0a] p-4"
            >
              <div className="text-xs text-[#706052] dark:text-[#ada393]">{metric.label}</div>
              <div className="mt-2 font-mono text-lg sm:text-xl font-bold tabular-nums">
                {metric.value}
              </div>
              <div className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
                {metric.detail}
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 p-4 space-y-4">
            <div>
              <h4 className="text-sm font-bold">Scénario de flux connus à 90 jours</h4>
              <p className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
                Estimation arithmétique, pas une prévision IA ni un solde bancaire.
              </p>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between gap-3">
                <span>Factures en attente dues sous 90 jours</span>
                <strong className="font-mono tabular-nums">
                  {formatMga(operationalReport.receivablesDue90dMga)}
                </strong>
              </div>
              <div className="flex justify-between gap-3">
                <span>Engagements non réglés recensés</span>
                <strong className="font-mono tabular-nums">
                  − {formatMga(operationalReport.openCommitmentsMga)}
                </strong>
              </div>
              <div className="flex justify-between gap-3">
                <span>Paie 90 j estimée (brut + 19 % employeur)</span>
                <strong className="font-mono tabular-nums">
                  − {formatMga(operationalReport.projectedPayrollCost90dMga)}
                </strong>
              </div>
              <div className="flex justify-between gap-3 border-t border-[#e9e2d4] dark:border-white/10 pt-2 font-bold">
                <span>Flux net documenté, hors solde initial</span>
                <strong
                  className={`font-mono tabular-nums ${
                    operationalReport.projectedNetFlows90dMga < 0
                      ? 'text-[#c6001e]'
                      : 'text-[#124c2a] dark:text-[#4da46b]'
                  }`}
                >
                  {formatMga(operationalReport.projectedNetFlows90dMga)}
                </strong>
              </div>
            </div>
            <p className="text-[11px] leading-relaxed text-[#706052] dark:text-[#ada393]">
              Le calcul exclut les factures déjà en retard des encaissements attendus, ainsi que les ventes futures,
              les financements non datés et le solde de trésorerie initial. Il suppose que l’effectif actif et les
              engagements recensés restent inchangés.
            </p>
          </div>

          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold">Contrôles opérationnels</h4>
              <span className="text-[11px] text-[#706052] dark:text-[#ada393]">
                Règles déterministes · pas une détection IA
              </span>
            </div>
            <div className="space-y-2">
              {operationalReport.anomalyAlerts.map((alert, index) => (
                <div
                  key={`${alert.domain}-${index}`}
                  className={`rounded-lg border px-3 py-2.5 text-xs ${
                    alert.severity === 'critical'
                      ? 'border-[#c6001e]/30 bg-[#c6001e]/5'
                      : alert.severity === 'warning'
                        ? 'border-[#c2400c]/30 bg-[#c2400c]/5'
                        : 'border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8]/60 dark:bg-[#140e0a]'
                  }`}
                >
                  <div className="font-semibold">{alert.domain}</div>
                  <p className="mt-0.5 text-[#706052] dark:text-[#ada393]">{alert.message}</p>
                </div>
              ))}
            </div>
            <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
              {operationalReport.overdueInvoiceCount} facture(s) en retard · {operationalReport.lowStockCount} référence(s)
              sous seuil de stock
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 p-4 space-y-3">
          <div>
            <h4 className="text-sm font-bold">Répartition des factures payées par canal</h4>
            <p className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
              Basée uniquement sur les factures marquées payées dans cet espace.
            </p>
          </div>
          {operationalReport.channelDistribution.length ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {operationalReport.channelDistribution.map((channel) => (
                <div key={channel.channel} className="space-y-1">
                  <div className="flex justify-between gap-2 text-xs">
                    <span>{channel.channel}</span>
                    <span className="font-mono tabular-nums">
                      {formatMga(channel.totalMga)} · {channel.sharePercent} %
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#f6f2e7] dark:bg-[#2a221d]">
                    <div
                      className="h-full rounded-full bg-[#c2400c] dark:bg-[#ef6c22]"
                      style={{ width: `${channel.sharePercent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#706052] dark:text-[#ada393]">
              Aucun encaissement de facture confirmé à analyser pour le moment.
            </p>
          )}
        </div>
      </section>

      {uploadError && (
        <div className="rounded-lg border border-[#c6001e]/40 bg-[#c6001e]/10 px-4 py-3 text-xs sm:text-sm text-[#c6001e]">
          {uploadError}
        </div>
      )}

      {/* Dropzone when empty or when loading */}
      {(datasets.length === 0 || isIngesting) && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (!canCreate || isIngesting) return;
            const file = e.dataTransfer.files?.[0];
            if (file) readFileAndIngest(file);
          }}
          className="rounded-2xl border-2 border-dashed border-[#e9e2d4] dark:border-white/15 bg-[#fcf7e8]/60 dark:bg-[#1e1712] p-8 sm:p-10 text-center space-y-4"
        >
          <div className="mx-auto w-12 h-12 rounded-xl bg-[#c2400c]/10 dark:bg-[#ef6c22]/15 flex items-center justify-center text-[#c2400c] dark:text-[#ef6c22]">
            {isIngesting ? (
              <Sparkles className="w-6 h-6 animate-pulse" />
            ) : (
              <FileSpreadsheet className="w-6 h-6" />
            )}
          </div>
          <div className="space-y-1.5 max-w-xl mx-auto">
            <h3 className="font-display text-base sm:text-lg font-bold">
              {isIngesting
                ? 'Profilage, contrôle qualité et préparation BI en cours...'
                : 'Déposez votre fichier Excel ou CSV brut ici'}
            </h3>
            <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393] leading-relaxed">
              {isIngesting
                ? 'Détection de l’en-tête, standardisation, contrôle des doublons et calcul des indicateurs en cours.'
                : 'Import multi-feuilles, profilage statistique hors ligne, indicateurs, visualisations, qualité et gouvernance pour vos ventes, RH, stocks, budgets ou données terrain.'}
            </p>
          </div>
          {!isIngesting && canCreate && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
            >
              <UploadCloud className="w-4 h-4" />
              Choisir un fichier depuis cet appareil
            </button>
          )}
        </div>
      )}

      {/* Dataset Switcher if multiple datasets exist */}
      {datasets.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {datasets.map((ds) => {
            const isSelected = activeDataset?.id === ds.id;
            return (
              <div
                key={ds.id}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                  isSelected
                    ? 'border-[#c2400c] dark:border-[#ef6c22] bg-white dark:bg-[#1e1712] font-semibold'
                    : 'border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8]/60 dark:bg-[#18120e] text-[#706052] dark:text-[#ada393]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDatasetId(ds.id);
                    setPage(0);
                    setTableQuery('');
                  }}
                  className="inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#124c2a] dark:text-[#4da46b]" />
                  <span>{ds.fileName}</span>
                  <span className="font-mono text-[10px] opacity-75">
                    ({ds.sheetName} · {ds.qualityReport.cleanedRowsCount} l.)
                  </span>
                </button>
                {canCreate && (
                  <button
                    type="button"
                    title="Supprimer ce jeu de données"
                    disabled={busyAction === `rm-ds-${ds.id}`}
                    onClick={() =>
                      void onRunAction(`rm-ds-${ds.id}`, `/api/v1/bigdata/datasets/${ds.id}/remove`, 'POST', {})
                    }
                    className="p-0.5 text-[#706052] hover:text-[#c6001e] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Active Dataset Autonomous Agent Workspace */}
      {activeDataset && (
        <div className="space-y-6">
          {/* Executive Summary + Sheet Switcher + Export Controls */}
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                  <span className="rounded bg-[#124c2a]/12 text-[#124c2a] dark:text-[#4da46b] px-2 py-0.5 font-semibold">
                    {activeDataset.domain}
                  </span>
                  <span className="text-[#706052] dark:text-[#ada393]">
                    Feuille : <strong>{activeDataset.sheetName}</strong>
                  </span>
                  <span className="text-[#706052] dark:text-[#ada393]">
                    · Analysé le {activeDataset.uploadedAt} par {activeDataset.uploadedBy}
                  </span>
                </div>
                <h3 className="font-display text-lg font-bold">{activeDataset.fileName}</h3>
                <p className="text-xs sm:text-sm text-[#3a2a1f] dark:text-[#e4ddcf] leading-relaxed">
                  {activeDataset.executiveSummary}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeDataset.availableSheets.length > 1 &&
                  pendingFile &&
                  pendingFile.fileName === activeDataset.fileName &&
                  canCreate && (
                    <select
                      value={sheetSelection || activeDataset.sheetName}
                      onChange={(e) => void handleSheetSwitch(e.target.value)}
                      disabled={isIngesting}
                      className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 py-2 text-xs font-medium"
                      aria-label="Changer de feuille Excel"
                    >
                      {activeDataset.availableSheets.map((s) => (
                        <option key={s} value={s}>
                          Feuille : {s}
                        </option>
                      ))}
                    </select>
                  )}

                <button
                  type="button"
                  onClick={() =>
                    handleExportCleanExcel(activeDataset, pivotResult)
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2400c] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Excel propre (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => handleExportCleanCsv(activeDataset)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs font-semibold hover:border-[#c2400c] cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV propre
                </button>
              </div>
            </div>

            {/* Autonomous Agent Pipeline Steps */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-[#e9e2d4] dark:border-white/10">
              {activeDataset.agentSteps.map((step) => (
                <div
                  key={step.stepNumber}
                  className="rounded-lg bg-[#fcf7e8] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/10 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="font-mono text-[#c2400c] dark:text-[#ef6c22]">
                      0{step.stepNumber} · {step.agentPhase}
                    </span>
                    {step.status === 'completed' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#124c2a] dark:text-[#4da46b]" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-[#c2400c]" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#706052] dark:text-[#ada393] leading-snug">
                    {step.detail}
                  </p>
                </div>
              ))}
            </div>

            {/* Quality Report Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-center font-mono text-xs">
              <div className="rounded-lg border border-[#e9e2d4] dark:border-white/10 p-2.5">
                <div className="text-[10px] uppercase text-[#706052] dark:text-[#ada393]">Brut</div>
                <div className="font-bold text-sm mt-0.5 tabular-nums">
                  {activeDataset.qualityReport.totalRawRows}
                </div>
              </div>
              <div className="rounded-lg border border-[#e9e2d4] dark:border-white/10 p-2.5">
                <div className="text-[10px] uppercase text-[#706052] dark:text-[#ada393]">Nettoyées</div>
                <div className="font-bold text-sm text-[#124c2a] dark:text-[#4da46b] mt-0.5 tabular-nums">
                  {activeDataset.qualityReport.cleanedRowsCount}
                </div>
              </div>
              <div className="rounded-lg border border-[#e9e2d4] dark:border-white/10 p-2.5">
                <div className="text-[10px] uppercase text-[#706052] dark:text-[#ada393]">En-tête ligne</div>
                <div className="font-bold text-sm mt-0.5 tabular-nums">
                  #{activeDataset.qualityReport.headerRowDetected}
                </div>
              </div>
              <div className="rounded-lg border border-[#e9e2d4] dark:border-white/10 p-2.5">
                <div className="text-[10px] uppercase text-[#706052] dark:text-[#ada393]">Doublons suppr.</div>
                <div className="font-bold text-sm text-[#c2400c] dark:text-[#ef6c22] mt-0.5 tabular-nums">
                  {activeDataset.qualityReport.duplicatesRemoved}
                </div>
              </div>
              <div className="rounded-lg border border-[#e9e2d4] dark:border-white/10 p-2.5">
                <div className="text-[10px] uppercase text-[#706052] dark:text-[#ada393]">Normalisées</div>
                <div className="font-bold text-sm mt-0.5 tabular-nums">
                  {activeDataset.qualityReport.cellsNormalized}
                </div>
              </div>
              <div className="rounded-lg border border-[#e9e2d4] dark:border-white/10 p-2.5">
                <div className="text-[10px] uppercase text-[#706052] dark:text-[#ada393]">Vides traitées</div>
                <div className="font-bold text-sm mt-0.5 tabular-nums">
                  {activeDataset.qualityReport.missingValuesHandled}
                </div>
              </div>
            </div>
          </div>

          {/* Sub-navigation inside AI Big Data */}
          <div className="flex flex-wrap items-center gap-2 border-b border-[#e9e2d4] dark:border-white/10 pb-3">
            {(
              [
                { id: 'bi', label: `Pilotage BI (${activeDataset.charts.length} graphiques)` },
                { id: 'pivot', label: 'Tableau croisé & visualisations' },
                { id: 'governance', label: 'Gouvernance & qualité' },
                { id: 'qa', label: `Analyste IA Q&R (${activeDataset.qaHistory.length})` },
                { id: 'table', label: `Données nettoyées (${activeDataset.cleanedRows.length} lignes)` },
                { id: 'schema', label: `Schéma & Règles IA (${activeDataset.columns.length} colonnes)` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  activeSubTab === tab.id
                    ? 'bg-[#24180f] text-[#fefcf4] dark:bg-[#ef6c22] dark:text-[#1a0b05]'
                    : 'bg-[#fcf7e8] dark:bg-[#1e1712] text-[#706052] dark:text-[#ada393] hover:text-[#24180f] dark:hover:text-[#f6f2e7] border border-[#e9e2d4] dark:border-white/10'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* TAB 1: BI DASHBOARD & ANOMALIES */}
          {activeSubTab === 'bi' && (
            <div className="space-y-6">
              {/* Dynamic KPIs */}
              {activeDataset.kpis.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  {activeDataset.kpis.map((kpi, idx) => (
                    <div
                      key={`${kpi.columnKey}-${idx}`}
                      className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5"
                    >
                      <div className="text-xs text-[#706052] dark:text-[#ada393]">{kpi.label}</div>
                      <div className="mt-2 font-mono text-2xl font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                        {kpi.valueFormatted}
                      </div>
                      <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                        {kpi.subtitle}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Dynamic SVG Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {activeDataset.charts.map((chart) => (
                  <DynamicBiChartCard key={chart.id} chart={chart} />
                ))}
              </div>

              {/* AI Anomalies & Diagnostics */}
              {activeDataset.anomalies.length > 0 && (
                <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
                  <h4 className="font-display text-base font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                    Anomalies, Valeurs aberrantes &amp; Signaux détectés par l’IA
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {activeDataset.anomalies.map((anm, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8]/60 dark:bg-[#140e0a] p-3.5 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold">{anm.title}</span>
                          <span
                            className={`font-mono text-[10px] uppercase font-bold ${
                              anm.severity === 'critical'
                                ? 'text-[#c6001e]'
                                : anm.severity === 'warning'
                                  ? 'text-[#c2400c] dark:text-[#ef6c22]'
                                  : 'text-[#124c2a] dark:text-[#4da46b]'
                            }`}
                          >
                            {anm.severity === 'critical'
                              ? 'Critique'
                              : anm.severity === 'warning'
                                ? 'Vigilance'
                                : 'Info'}
                          </span>
                        </div>
                        <p className="text-[#706052] dark:text-[#ada393] leading-relaxed">
                          {anm.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: INTERACTIVE PIVOT TABLES */}
          {activeSubTab === 'pivot' && (
            <div className="space-y-5">
              <section className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <Table2 className="mt-0.5 h-5 w-5 shrink-0 text-[#124c2a] dark:text-[#4da46b]" />
                  <div>
                    <h4 className="font-display text-base font-bold">Studio de tableaux croisés</h4>
                    <p className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                      Croisez vos indicateurs par ligne et par colonne, puis changez la mesure sans relancer l’agent IA.
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <label className="space-y-1 text-xs font-semibold">
                    Lignes
                    <select
                      value={effectiveRowKey}
                      onChange={(event) => setPivotRowKey(event.target.value)}
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 font-normal"
                    >
                      {(categoryColumns.length ? categoryColumns : activeDataset.columns).map((column) => (
                        <option key={column.cleanKey} value={column.cleanKey}>{column.cleanLabel}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs font-semibold">
                    Colonnes (facultatif)
                    <select
                      value={effectiveColumnKey}
                      onChange={(event) => setPivotColumnKey(event.target.value)}
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 font-normal"
                    >
                      <option value="">Sans sous-catégorie</option>
                      {activeDataset.columns
                        .filter((column) => column.cleanKey !== effectiveRowKey)
                        .map((column) => (
                          <option key={column.cleanKey} value={column.cleanKey}>{column.cleanLabel}</option>
                        ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs font-semibold">
                    Mesure
                    <select
                      value={effectiveValueKey}
                      onChange={(event) => setPivotValueKey(event.target.value)}
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 font-normal"
                    >
                      {effectivePivotAggregation === 'count' && <option value="">Nombre de lignes</option>}
                      {pivotValueColumns.map((column) => (
                        <option key={column.cleanKey} value={column.cleanKey}>{column.cleanLabel}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs font-semibold">
                    Calcul
                    <select
                      value={effectivePivotAggregation}
                      onChange={(event) => {
                        const next = event.target.value as PivotAggregation;
                        setPivotAggregation(next);
                        if (next === 'count') setPivotValueKey('');
                      }}
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 font-normal"
                    >
                      <option value="sum">Somme</option>
                      <option value="avg">Moyenne</option>
                      <option value="count">Nombre de lignes</option>
                      <option value="min">Minimum</option>
                      <option value="max">Maximum</option>
                      <option value="distinct_count">Valeurs distinctes</option>
                    </select>
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e9e2d4] dark:border-white/10 pt-4">
                  <span className="text-xs text-[#706052] dark:text-[#ada393]">
                    {pivotResult.rows.length.toLocaleString('fr-FR')} groupes · {activeDataset.cleanedRows.length.toLocaleString('fr-FR')} lignes analysées
                  </span>
                  <div className="flex items-center gap-2">
                    <label htmlFor="pivot-chart-type" className="text-xs font-semibold">Visualisation</label>
                    <select
                      id="pivot-chart-type"
                      value={pivotChartType}
                      onChange={(event) => setPivotChartType(event.target.value as 'bar' | 'line' | 'donut')}
                      className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs"
                    >
                      <option value="bar">Barres</option>
                      <option value="line">Tendance</option>
                      <option value="donut">Répartition</option>
                    </select>
                  </div>
                </div>

                {pivotResult.totalColumnCount > pivotResult.columnLabels.length && (
                  <p className="text-xs text-[#c2400c]">Le tableau croisé affiche les 40 premières sous-catégories sur {pivotResult.totalColumnCount}. Les données nettoyées restent intactes dans l’export.</p>
                )}
                {pivotResult.totalRowCount > pivotResult.rows.length && (
                  <p className="text-xs text-[#c2400c]">Le tableau croisé affiche les 500 premiers groupes sur {pivotResult.totalRowCount} pour rester lisible ; l’export des données nettoyées conserve toutes les lignes analysées.</p>
                )}
                <div className="overflow-x-auto rounded-lg border border-[#e9e2d4] dark:border-white/10">
                  <table className="min-w-full text-xs text-right">
                    <thead className="bg-[#fcf7e8] dark:bg-[#18120e]">
                      <tr>
                        <th className="sticky left-0 bg-[#fcf7e8] dark:bg-[#18120e] px-3 py-2.5 text-left">
                          {activeDataset.columns.find((column) => column.cleanKey === effectiveRowKey)?.originalHeader}
                        </th>
                        {pivotResult.columnLabels.map((label) => (
                          <th key={label} className="whitespace-nowrap px-3 py-2.5">{label}</th>
                        ))}
                        <th className="whitespace-nowrap px-3 py-2.5">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                      {pivotResult.rows.map((row) => (
                        <tr key={row.rowLabel} className="hover:bg-[#fcf7e8]/50 dark:hover:bg-white/[0.02]">
                          <th className="sticky left-0 bg-white dark:bg-[#1e1712] px-3 py-2 text-left font-medium">{row.rowLabel}</th>
                          {row.cells.map((value, index) => (
                            <td key={`${row.rowLabel}-${index}`} className="whitespace-nowrap px-3 py-2 font-mono tabular-nums">
                              {formatPivotValue(value, activeDataset.columns.find((column) => column.cleanKey === effectiveValueKey)?.semanticType === 'currency_amount')}
                            </td>
                          ))}
                          <td className="whitespace-nowrap px-3 py-2 font-mono font-bold tabular-nums">{formatPivotValue(row.total, activeDataset.columns.find((column) => column.cleanKey === effectiveValueKey)?.semanticType === 'currency_amount')}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t-2 border-[#e9e2d4] dark:border-white/15 bg-[#fcf7e8] dark:bg-[#18120e] font-bold">
                      <tr>
                        <th className="sticky left-0 bg-[#fcf7e8] dark:bg-[#18120e] px-3 py-2.5 text-left">Total général</th>
                        {pivotResult.grandTotals.map((value, index) => (
                          <td key={`grand-${index}`} className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums">
                            {formatPivotValue(value, activeDataset.columns.find((column) => column.cleanKey === effectiveValueKey)?.semanticType === 'currency_amount')}
                          </td>
                        ))}
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums">
                          {formatPivotValue(pivotResult.grandTotal, activeDataset.columns.find((column) => column.cleanKey === effectiveValueKey)?.semanticType === 'currency_amount')}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>

              {pivotChart && (
                <div className="grid gap-4 lg:grid-cols-2">
                  <DynamicBiChartCard
                    chart={pivotChart}
                    aggregationLabel={effectivePivotAggregation.replace('_', ' ')}
                  />
                  <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                    <div className="flex items-center gap-2">
                      <FileCheck2 className="h-4 w-4 text-[#124c2a] dark:text-[#4da46b]" />
                      <h4 className="font-display text-sm font-bold">Export analytique Excel</h4>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#706052] dark:text-[#ada393]">
                      L’export crée des feuilles distinctes pour les données nettoyées, le tableau croisé, le tableau de bord, la gouvernance et les sources de graphiques. Les en-têtes d’origine restent dans leur ordre et ne sont pas remplacés par les libellés IA.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        handleExportCleanExcel(activeDataset, pivotResult)
                      }
                      className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#124c2a] px-3.5 py-2 text-xs font-semibold text-white"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Exporter le classeur BI complet
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: DATA GOVERNANCE & QUALITY */}
          {activeSubTab === 'governance' && (
            <div className="space-y-5">
              <section className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="h-6 w-6 text-[#124c2a] dark:text-[#4da46b]" />
                    <div>
                      <h4 className="font-display text-base font-bold">Fiche de gouvernance des données</h4>
                      <p className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                        Profil de complétude, dictionnaire de données, provenance et contrôles qualité.
                      </p>
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 px-4 py-2 text-center">
                    <div className="font-mono text-2xl font-bold text-[#124c2a] dark:text-[#4da46b]">{governanceScore}%</div>
                    <div className="text-[10px] uppercase tracking-wide text-[#706052] dark:text-[#ada393]">Complétude estimée</div>
                  </div>
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    ['Source', `${activeDataset.fileName} · ${activeDataset.sheetName}`],
                    ['En-tête conservé', `Ligne ${activeDataset.qualityReport.headerRowDetected}`],
                    ['Lignes', `${activeDataset.qualityReport.cleanedRowsCount.toLocaleString('fr-FR')} / ${activeDataset.qualityReport.totalRawRows.toLocaleString('fr-FR')}`],
                    ['Signaux qualité', String(activeDataset.anomalies.length)],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg bg-[#fcf7e8] dark:bg-[#140e0a] p-3">
                      <div className="text-[10px] uppercase text-[#706052] dark:text-[#ada393]">{label}</div>
                      <div className="mt-1 break-words text-xs font-semibold">{value}</div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#c2400c] dark:text-[#ef6c22]" />
                  <h4 className="font-display text-sm font-bold">Dictionnaire, complétude et unicité par colonne</h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[#e9e2d4] dark:border-white/10 text-[#706052] dark:text-[#ada393]">
                        <th className="py-2.5 pr-3">En-tête d’origine</th>
                        <th className="py-2.5 pr-3">Type</th>
                        <th className="py-2.5 pr-3 text-right">Vides</th>
                        <th className="py-2.5 pr-3 text-right">Complétude</th>
                        <th className="py-2.5 pr-3 text-right">Uniques</th>
                        <th className="py-2.5 text-right">Règle</th>
                      </tr>
                    </thead>
                    <PaginatedTableBody columnCount={6} resetKey={`${activeDataset.id}-governance`}>
                      {activeDataset.columns.map((column) => {
                        const denominator = Math.max(activeDataset.qualityReport.cleanedRowsCount, 1);
                        const missing = Math.min(column.nullCount, denominator);
                        const completeness = Math.round(((denominator - missing) / denominator) * 100);
                        const badge = renderSemanticBadge(column.semanticType);
                        return (
                          <tr key={column.cleanKey} className="border-b border-[#e9e2d4]/70 dark:border-white/5">
                            <td className="py-2.5 pr-3 font-mono">{column.sourceHeader ?? column.originalHeader}</td>
                            <td className="py-2.5 pr-3">
                              <span className={`inline-block rounded px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>{badge.label}</span>
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono">{column.nullCount}</td>
                            <td className="py-2.5 pr-3 text-right font-mono">{completeness}%</td>
                            <td className="py-2.5 pr-3 text-right font-mono">{column.uniqueCount}</td>
                            <td className="py-2.5 text-right text-[#706052] dark:text-[#ada393]">{column.cleaningRule}</td>
                          </tr>
                        );
                      })}
                    </PaginatedTableBody>
                  </table>
                </div>
              </section>

              <section className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
                <h4 className="font-display text-sm font-bold">Contrôles et actions recommandées</h4>
                {activeDataset.anomalies.length === 0 ? (
                  <p className="text-xs text-[#124c2a] dark:text-[#4da46b]">Aucune anomalie statistique majeure détectée sur cet import. Vérifiez tout de même les règles métier avant publication.</p>
                ) : (
                  <ul className="space-y-2">
                    {activeDataset.anomalies.map((anomaly, index) => (
                      <li key={`${anomaly.title}-${index}`} className="rounded-lg border border-[#e9e2d4] dark:border-white/10 p-3">
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <span className={anomaly.severity === 'critical' ? 'text-[#c6001e]' : anomaly.severity === 'warning' ? 'text-[#c2400c] dark:text-[#ef6c22]' : 'text-[#124c2a] dark:text-[#4da46b]'}>
                            {anomaly.severity === 'critical' ? 'Critique' : anomaly.severity === 'warning' ? 'À vérifier' : 'Information'}
                          </span>
                          <span>{anomaly.title}</span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#706052] dark:text-[#ada393]">{anomaly.detail}</p>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-[11px] leading-relaxed text-[#706052] dark:text-[#ada393]">
                  La détection signale les valeurs à contrôler ; elle ne remplace pas la validation métier. Les en-têtes d’origine sont conservés dans le fichier Excel exporté.
                </p>
              </section>
            </div>
          )}

          {/* TAB 4: AI BI ANALYST Q&A */}
          {activeSubTab === 'qa' && (
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-5">
              <div className="space-y-1">
                <h4 className="font-display text-base font-bold flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                  Interroger vos données nettoyées en langage naturel
                </h4>
                <p className="text-xs text-[#706052] dark:text-[#ada393]">
                  L’agent BI répond exclusivement à partir des données nettoyées et agrégées de <strong>{activeDataset.fileName}</strong>.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  'Quels sont les 3 principaux moteurs ou segments de ce fichier ?',
                  'Y a-t-il des valeurs extrêmes ou des anomalies à corriger en priorité ?',
                  'Fais une synthèse exécutive chiffrée avec recommandations d’action.',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isAsking}
                    onClick={(e) => void handleAskQuestion(e, preset)}
                    className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fcf7e8] dark:bg-[#140e0a] px-3 py-1.5 text-xs hover:border-[#c2400c] cursor-pointer text-left"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <form onSubmit={(e) => void handleAskQuestion(e)} className="flex flex-col sm:flex-row gap-2">
                <input
                  value={qaInput}
                  onChange={(e) => setQaInput(e.target.value)}
                  placeholder="Posez une question sur vos chiffres, tendances, catégories ou écarts..."
                  className="flex-1 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3.5 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  disabled={isAsking || !qaInput.trim()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2.5 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  {isAsking ? 'Analyse IA...' : 'Demander à l’agent'}
                </button>
              </form>

              {activeDataset.qaHistory.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#706052] dark:text-[#ada393]">
                  Aucune question posée pour le moment sur ce fichier.
                </div>
              ) : (
                <div className="space-y-3">
                  {activeDataset.qaHistory.map((qa) => (
                    <div
                      key={qa.id}
                      className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fffcf1] dark:bg-[#140e0a] p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#706052] dark:text-[#ada393]">
                        <span>Question de {qa.askedBy}</span>
                        <span>{qa.askedAt}</span>
                      </div>
                      <div className="text-sm font-bold text-[#c2400c] dark:text-[#ef6c22]">
                        {qa.question}
                      </div>
                      <div className="text-xs sm:text-sm text-[#24180f] dark:text-[#e4ddcf] whitespace-pre-line leading-relaxed">
                        {qa.answer}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CLEANED DATA TABLE */}
          {activeSubTab === 'table' && (
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Table2 className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
                  <h4 className="font-display text-base font-bold">
                    Aperçu des données nettoyées ({filteredRows.length} ligne(s))
                  </h4>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-[#706052] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={tableQuery}
                    onChange={(e) => {
                      setTableQuery(e.target.value);
                      setPage(0);
                    }}
                    placeholder="Filtrer les lignes..."
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] pl-9 pr-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="overflow-x-auto border border-[#e9e2d4] dark:border-white/10 rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] text-[#706052] dark:text-[#ada393]">
                      {activeDataset.columns.map((col) => (
                        <th key={col.cleanKey} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          {col.originalHeader}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                    {visibleRows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-[#fcf7e8]/50 dark:hover:bg-white/[0.02]">
                        {activeDataset.columns.map((col) => {
                          const val = row[col.cleanKey];
                          const isNum = typeof val === 'number';
                          return (
                            <td
                              key={col.cleanKey}
                              className={`px-3 py-2 whitespace-nowrap ${
                                isNum ? 'font-mono tabular-nums text-right' : ''
                              }`}
                            >
                              {val === null || val === undefined || val === '' ? (
                                <span className="text-[#706052]/50">—</span>
                              ) : isNum ? (
                                val.toLocaleString('fr-FR')
                              ) : (
                                String(val)
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#706052] dark:text-[#ada393] font-mono">
                    Page {currentPage + 1} / {totalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentPage === 0}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      className="rounded border border-[#e9e2d4] dark:border-white/15 px-3 py-1 font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      Précédent
                    </button>
                    <button
                      type="button"
                      disabled={currentPage >= totalPages - 1}
                      onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                      className="rounded border border-[#e9e2d4] dark:border-white/15 px-3 py-1 font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      Suivant
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: SCHEMA MAPPING & AI CLEANING RULES */}
          {activeSubTab === 'schema' && (
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                <h4 className="font-display text-base font-bold">
                  Mapping sémantique des en-têtes &amp; Règles appliquées par l’agent
                </h4>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-[#e9e2d4] dark:border-white/10 text-[#706052] dark:text-[#ada393]">
                      <th className="py-2.5 pr-3 font-medium">En-tête d’origine</th>
                      <th className="py-2.5 pr-3 font-medium">Libellé normalisé</th>
                      <th className="py-2.5 pr-3 font-medium">Type IA</th>
                      <th className="py-2.5 pr-3 font-medium">Règle de nettoyage</th>
                      <th className="py-2.5 pr-3 text-right font-medium">Uniques</th>
                      <th className="py-2.5 text-right font-medium">Vides</th>
                    </tr>
                  </thead>
                  <PaginatedTableBody columnCount={6} resetKey={activeDataset.id}>
                    {activeDataset.columns.map((col) => {
                      const badge = renderSemanticBadge(col.semanticType);
                      return (
                        <tr key={col.cleanKey}>
                          <td className="py-2.5 pr-3 font-mono text-[#706052] dark:text-[#ada393]">
                            {col.originalHeader}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold">{col.cleanLabel}</td>
                          <td className="py-2.5 pr-3">
                            <span className={`inline-block rounded px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-[#706052] dark:text-[#ada393]">
                            {col.cleaningRule}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                            {col.uniqueCount}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums">
                            {col.nullCount}
                          </td>
                        </tr>
                      );
                    })}
                  </PaginatedTableBody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

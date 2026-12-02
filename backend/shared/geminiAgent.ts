import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import * as XLSX from 'xlsx';
import type {
  BigDataAgentStep,
  BigDataChartSpec,
  BigDataColumnProfile,
  BigDataDatasetRecord,
  BigDataKpiItem,
} from './store.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.startsWith('YOUR_')) {
    throw new Error(
      'Clé GEMINI_API_KEY non configurée sur le serveur. Veuillez définir GEMINI_API_KEY dans Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface ParsedSpreadsheetGrid {
  sheetName: string;
  availableSheets: string[];
  rows: Array<Array<string | number | boolean | null>>;
  columnsTruncated: boolean;
  maxColumnCount: number;
}

export function parseExcelBuffer(
  base64Content: string,
  fileName: string,
  requestedSheetName?: string
): ParsedSpreadsheetGrid {
  const cleanBase64 = base64Content.includes(',') ? base64Content.split(',')[1] : base64Content;
  const buf = Buffer.from(cleanBase64, 'base64');
  if (!buf || buf.length === 0) {
    throw new Error('Fichier vide ou encodage base64 invalide.');
  }

  const workbook = XLSX.read(buf, {
    type: 'buffer',
    cellDates: false,
    raw: false,
  });

  const availableSheets = workbook.SheetNames || [];
  if (availableSheets.length === 0) {
    throw new Error(`Aucune feuille exploitable détectée dans "${fileName}".`);
  }

  const sheetName =
    requestedSheetName && availableSheets.includes(requestedSheetName)
      ? requestedSheetName
      : availableSheets[0];

  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error(`Feuille "${sheetName}" introuvable.`);
  }

  const rawRows = XLSX.utils.sheet_to_json<Array<string | number | boolean | null>>(sheet, {
    header: 1,
    defval: null,
    raw: false,
  });

  const nonEmptyRows: Array<Array<string | number | boolean | null>> = [];
  let maxCols = 0;
  let columnsTruncated = false;
  const MAX_COLUMNS = 50;

  for (const row of rawRows) {
    if (!Array.isArray(row)) continue;
    let lastNonEmpty = -1;
    for (let c = row.length - 1; c >= 0; c--) {
      const v = row[c];
      if (v !== null && v !== undefined && String(v).trim() !== '') {
        lastNonEmpty = c;
        break;
      }
    }
    if (lastNonEmpty >= 0) {
      if (lastNonEmpty + 1 > MAX_COLUMNS) columnsTruncated = true;
      const trimmedRow = row.slice(0, Math.min(lastNonEmpty + 1, MAX_COLUMNS));
      maxCols = Math.max(maxCols, trimmedRow.length);
      nonEmptyRows.push(trimmedRow);
    }
  }

  if (nonEmptyRows.length < 2 || maxCols === 0) {
    throw new Error(
      `La feuille "${sheetName}" doit contenir au moins une ligne d’en-tête et une ligne de données.`
    );
  }

  const normalizedGrid = nonEmptyRows.map((r) => {
    const padded = r.slice(0, maxCols);
    while (padded.length < maxCols) padded.push(null);
    return padded;
  });

  return {
    sheetName,
    availableSheets,
    rows: normalizedGrid,
    columnsTruncated,
    maxColumnCount: maxCols,
  };
}

function sanitizeSnakeKey(raw: string, index: number, usedKeys: Set<string>): string {
  const ascii = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  let base = ascii || `col_${index + 1}`;
  if (/^\d/.test(base)) base = `c_${base}`;
  let candidate = base;
  let suffix = 2;
  while (usedKeys.has(candidate)) {
    candidate = `${base}_${suffix}`;
    suffix++;
  }
  usedKeys.add(candidate);
  return candidate;
}

function isMissingCell(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  const s = String(val).trim();
  if (!s) return true;
  return /^(n\/a|na|null|none|undefined|-+|—+|#n\/a|#val!|#ref!|#div\/0!)$/i.test(s);
}

function parseSmartNumber(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (isMissingCell(val)) return null;
  let s = String(val).trim();
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  // Remove currency tokens, % sign, and whitespace/nbsp
  s = s
    .replace(/\b(mga|ar|ariary|eur|usd|fcfa|xof|xaf)\b/gi, '')
    .replace(/[€$%]/g, '')
    .replace(/[\s\u00A0\u202F']/g, '');

  if (!s) return null;

  // Handle separators: e.g. "1.250.000,50" vs "1,250,000.50" vs "1250,5" vs "1.250"
  const commaCount = (s.match(/,/g) || []).length;
  const dotCount = (s.match(/\./g) || []).length;

  if (commaCount > 0 && dotCount > 0) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (commaCount === 1 && dotCount === 0) {
    const parts = s.split(',');
    if (parts[1] && parts[1].length === 3 && /^\d+$/.test(parts[0]) && Number(parts[0]) >= 1) {
      // Likely thousands separator like "12,500"
      s = parts.join('');
    } else {
      s = s.replace(',', '.');
    }
  } else if (commaCount > 1 && dotCount === 0) {
    s = s.replace(/,/g, '');
  } else if (dotCount > 1 && commaCount === 0) {
    s = s.replace(/\./g, '');
  } else if (dotCount === 1 && commaCount === 0) {
    const parts = s.split('.');
    if (parts[1] && parts[1].length === 3 && /^\d+$/.test(parts[0]) && parts[0].length <= 3) {
      // Ambiguous in French Excel ("150.000" Ariary) -> treat as thousands separator if 3 trailing digits and >=1
      if (Number(parts[0]) >= 1) {
        s = parts.join('');
      }
    }
  }

  const cleaned = s.replace(/[^0-9.\-+]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '+') return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return null;
  return negative ? -Math.abs(parsed) : parsed;
}

function parseSmartDate(val: unknown): string | null {
  if (isMissingCell(val)) return null;
  const raw = String(val).trim();

  // Excel serial date number (approx years 1968 to 2064)
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    const serial = Number(raw);
    if (serial >= 25000 && serial <= 60000) {
      const utcDays = Math.floor(serial - 25569);
      const dt = new Date(utcDays * 86400 * 1000);
      if (!Number.isNaN(dt.getTime())) {
        return dt.toISOString().slice(0, 10);
      }
    }
  }

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const mm = m.padStart(2, '0');
    const dd = d.padStart(2, '0');
    if (Number(mm) >= 1 && Number(mm) <= 12 && Number(dd) >= 1 && Number(dd) <= 31) {
      return `${y}-${mm}-${dd}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const frMatch = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:\s.*)?$/);
  if (frMatch) {
    const dNum = Number(frMatch[1]);
    const mNum = Number(frMatch[2]);
    let yNum = Number(frMatch[3]);
    if (yNum < 100) yNum += 2000;
    if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
      return `${String(yNum).padStart(4, '0')}-${String(mNum).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
    }
    // Fallback MM/DD/YYYY if first > 12 isn't true but second > 12
    if (dNum >= 1 && dNum <= 12 && mNum >= 1 && mNum <= 31) {
      return `${String(yNum).padStart(4, '0')}-${String(dNum).padStart(2, '0')}-${String(mNum).padStart(2, '0')}`;
    }
  }

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 1970 && parsed.getFullYear() <= 2100) {
    return parsed.toISOString().slice(0, 10);
  }

  return raw;
}

function parseSmartBoolean(val: unknown): boolean | null {
  if (typeof val === 'boolean') return val;
  if (isMissingCell(val)) return null;
  const s = String(val).trim().toLowerCase();
  if (['oui', 'yes', 'true', '1', 'vrai', 'ok', 'actif', 'payé', 'payee'].includes(s)) return true;
  if (['non', 'no', 'false', '0', 'faux', 'inactif', 'impayé'].includes(s)) return false;
  return null;
}

function isNumericLikeCell(val: unknown): boolean {
  if (typeof val === 'number') return Number.isFinite(val);
  if (isMissingCell(val)) return false;
  return /^[\s\d.,()+\-€$%]+$/.test(String(val)) && /\d/.test(String(val));
}

function isSummaryTotalRow(row: Array<string | number | boolean | null>): boolean {
  const totalRe =
    /^(total(\s+g[eé]n[eé]ral)?|sous[-\s]?total|grand\s+total|somme|moyenne\s+g[eé]n[eé]rale)$/i;
  const matches: number[] = [];
  for (let i = 0; i < row.length; i++) {
    const cell = row[i];
    if (cell === null || cell === undefined) continue;
    const s = String(cell).trim();
    if (!s) continue;
    if (totalRe.test(s)) matches.push(i);
  }
  if (matches.length === 0) return false;

  // A single "Total" label sitting in the first column while other descriptive
  // (non-numeric) cells carry real data is a genuine record (e.g. a client
  // literally named "Total"), not a summary row — keep it.
  const onlyFirstColumn = matches.length === 1 && matches[0] === 0;
  if (onlyFirstColumn) {
    const hasOtherTextData = row.some(
      (cell, i) => i !== 0 && !isMissingCell(cell) && !isNumericLikeCell(cell)
    );
    if (hasOtherTextData) return false;
  }
  return true;
}

function formatMetricValue(
  val: number,
  semanticType?: BigDataColumnProfile['semanticType'],
  unitOverride?: 'currency_mga' | 'number' | 'percent'
): string {
  const rounded = Math.abs(val) >= 100 ? Math.round(val) : Number(val.toFixed(2));
  if (unitOverride === 'currency_mga' || semanticType === 'currency_amount') {
    return `${Math.round(val).toLocaleString('fr-FR')} Ar`;
  }
  if (unitOverride === 'percent') {
    return `${rounded.toLocaleString('fr-FR')} %`;
  }
  return rounded.toLocaleString('fr-FR');
}

interface AiSchemaPlan {
  headerRowIndex: number;
  domain: string;
  executiveSummary: string;
  columns: Array<{
    originalIndex: number;
    cleanKey: string;
    cleanLabel: string;
    semanticType: BigDataColumnProfile['semanticType'];
    cleaningRule: string;
  }>;
  recommendedKpis: Array<{
    label: string;
    columnKey: string;
    aggregation: 'sum' | 'avg' | 'count' | 'distinct_count';
    format: 'currency_mga' | 'number' | 'percent';
    subtitle: string;
  }>;
  recommendedCharts: Array<{
    title: string;
    chartType: 'bar' | 'line' | 'donut';
    groupByColumn: string;
    metricColumn: string;
    aggregation: 'sum' | 'avg' | 'count';
    insight: string;
  }>;
  aiObservations: Array<{
    severity: 'info' | 'warning' | 'critical';
    title: string;
    detail: string;
  }>;
}

const VALID_SEMANTIC_TYPES: BigDataColumnProfile['semanticType'][] = [
  'date',
  'currency_amount',
  'numeric_metric',
  'category',
  'entity_name',
  'location',
  'identifier',
  'boolean',
  'text',
];

function inferSemanticType(header: string, sampleValues: unknown[]): BigDataColumnProfile['semanticType'] {
  const h = header
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const nonEmpty = sampleValues.filter((v) => !isMissingCell(v));
  const numericCount = nonEmpty.filter((v) => isNumericLikeCell(v)).length;
  const numericRatio = nonEmpty.length > 0 ? numericCount / nonEmpty.length : 0;

  if (/(date|jour|mois|annee|periode|period|timestamp|le\b|la date)/.test(h)) return 'date';
  if (/(montant|prix|amount|cost|cout|budget|revenu|recette|depense|charge|valeur|salaire|solde|treasury|mga|\bar\b|ariary)/.test(h))
    return 'currency_amount';
  if (/(%|pourcent|percent|taux|rate|marge)/.test(h)) return 'numeric_metric';
  if (/(quantite|quantit|nombre|number|count|\bnb\b|participants|unite|unit|stock|qte)/.test(h)) return 'numeric_metric';
  if (/(matricule|\bid\b|code|ref|reference|numero|num|sk[u]?|cin|nif|stat)/.test(h)) return 'identifier';
  if (/(ville|region|zone|lieu|location|district|pays|country|adresse)/.test(h)) return 'location';
  if (/(oui|non|boolean|actif|paye|payee|valide|statut actif)/.test(h) && numericRatio < 0.5) return 'boolean';

  if (numericRatio >= 0.8) return 'numeric_metric';
  const distinct = new Set(nonEmpty.map((v) => String(v).trim().toLowerCase())).size;
  if (nonEmpty.length > 0 && distinct <= Math.max(2, Math.floor(nonEmpty.length * 0.3))) return 'category';
  if (/(nom|name|client|fournisseur|beneficiaire|employe|projet|title|intitule)/.test(h)) return 'entity_name';
  return 'text';
}

// Deterministic offline profiling plan used when the Gemini API is unavailable
// (missing/invalid key, quota exceeded, 503...). Keeps the local BI engine fully
// functional instead of blocking the whole ingestion.
function buildLocalPlan(rows: Array<Array<string | number | boolean | null>>): AiSchemaPlan {
  const headerRowIndex = 0;
  const headerRow = rows[0] || [];
  const width = headerRow.length;
  const dataSample = rows.slice(1, 31);
  const usedKeys = new Set<string>();

  const columns: AiSchemaPlan['columns'] = [];
  for (let i = 0; i < width; i++) {
    const rawHeader = headerRow[i];
    const origHeader =
      rawHeader !== null && rawHeader !== undefined && String(rawHeader).trim() !== ''
        ? String(rawHeader).trim()
        : `Colonne ${i + 1}`;
    const cleanKey = sanitizeSnakeKey(origHeader, i, usedKeys);
    const sample = dataSample.map((r) => r[i]);
    const semanticType = inferSemanticType(origHeader, sample);
    columns.push({
      originalIndex: i,
      cleanKey,
      cleanLabel: origHeader,
      semanticType,
      cleaningRule: 'Normalisation standard (offline)',
    });
  }

  const recommendedKpis: AiSchemaPlan['recommendedKpis'] = [];
  const numericCols = columns.filter(
    (c) => c.semanticType === 'currency_amount' || c.semanticType === 'numeric_metric'
  );
  for (const col of numericCols.slice(0, 3)) {
    recommendedKpis.push({
      label: `Total ${col.cleanLabel}`,
      columnKey: col.cleanKey,
      aggregation: 'sum',
      format: col.semanticType === 'currency_amount' ? 'currency_mga' : 'number',
      subtitle: 'Somme calculée hors ligne',
    });
  }
  if (recommendedKpis.length === 0 && columns[0]) {
    recommendedKpis.push({
      label: 'Lignes exploitables',
      columnKey: columns[0].cleanKey,
      aggregation: 'count',
      format: 'number',
      subtitle: 'Comptage hors ligne',
    });
  }

  const catCol =
    columns.find((c) => ['category', 'location', 'entity_name'].includes(c.semanticType)) || columns[0];
  const recommendedCharts: AiSchemaPlan['recommendedCharts'] = [];
  if (catCol) {
    const metric = numericCols[0];
    recommendedCharts.push({
      title: metric ? `${metric.cleanLabel} par ${catCol.cleanLabel}` : `Répartition par ${catCol.cleanLabel}`,
      chartType: 'bar',
      groupByColumn: catCol.cleanKey,
      metricColumn: metric ? metric.cleanKey : catCol.cleanKey,
      aggregation: metric ? 'sum' : 'count',
      insight: 'Graphique généré par le moteur statistique local (repli sans IA).',
    });
  }

  return {
    headerRowIndex,
    domain: 'Analyse Multi-Domaines (mode local)',
    executiveSummary: `Fichier analysé par le moteur statistique local (l’agent IA Gemini est indisponible). ${rows.length} lignes non vides, ${width} colonnes typées par heuristique.`,
    columns,
    recommendedKpis,
    recommendedCharts,
    aiObservations: [
      {
        severity: 'info',
        title: 'Mode local (repli sans IA)',
        detail:
          'La clé GEMINI_API_KEY est absente/invalide ou le quota est dépassé. Le nettoyage, les KPI et les graphiques sont calculés de façon déterministe sans appel réseau.',
      },
    ],
  };
}

export async function runAutonomousBigDataAgent(params: {
  fileName: string;
  sheetName: string;
  availableSheets: string[];
  rows: Array<Array<string | number | boolean | null>>;
  uploadedBy: string;
  orgName: string;
  columnsTruncated?: boolean;
  maxColumnCount?: number;
}): Promise<BigDataDatasetRecord> {
  const { fileName, sheetName, availableSheets, rows, uploadedBy, orgName } = params;

  let plan: AiSchemaPlan;
  let usedFallback = false;
  try {
    const ai = getGeminiClient();

  const sampleRowCount = Math.min(rows.length, 30);
  const sampleLines = rows.slice(0, sampleRowCount).map((row, idx) => {
    const formattedCells = row.map((c, colIdx) => {
      const txt = c === null || c === undefined ? '' : String(c).trim().slice(0, 80);
      return `[${colIdx}]=${JSON.stringify(txt)}`;
    });
    return `Row ${idx}: ${formattedCells.join(' | ')}`;
  });

  const prompt = `Tu es un Agent IA autonome expert en Data Engineering, nettoyage de données et Business Intelligence (BI) opérant dans l'ERP MisainaHUB pour l'organisation "${orgName}".

On vient d'importer un fichier tableur brut nommé "${fileName}" (feuille "${sheetName}", ${rows.length} lignes non vides au total).
Les en-têtes peuvent être dans n'importe quelle langue, mal nommés, abrégés, précédés de lignes de titre/logo/banières ou de lignes vides.

Voici les ${sampleRowCount} premières lignes brutes (index de ligne 0-based, index de colonne [0], [1]...) :
${sampleLines.join('\n')}

Ta mission autonome :
1. Identifier l'index exact (0-based) de la véritable ligne d'en-tête ("headerRowIndex"). Si la ligne 0 est un titre décoratif et la ligne 2 contient les colonnes, retourne 2.
2. Identifier le domaine métier (ex: "Ventes & Facturation", "Suivi MEAL & Bénéficiaires", "RH & Paie", "Stocks & Logistique", "Finance & Trésorerie", etc.).
3. Rédiger un résumé exécutif concis en français ("executiveSummary") expliquant ce que contient ce fichier et sa structure.
4. Mapper chaque colonne utile via son index ("originalIndex") vers un identifiant propre snake_case ("cleanKey"), un libellé métier lisible en français ("cleanLabel"), son type sémantique ("semanticType") parmi ['date', 'currency_amount', 'numeric_metric', 'category', 'entity_name', 'location', 'identifier', 'boolean', 'text'], et la règle de nettoyage ("cleaningRule").
5. Proposer jusqu'à 4 KPIs pertinents ("recommendedKpis") utilisant uniquement des "cleanKey" définis ci-dessus.
6. Proposer 2 à 4 graphiques BI pertinents ("recommendedCharts") de type 'bar', 'line' ou 'donut', en choisissant un "groupByColumn" (catégorie, lieu ou date) et un "metricColumn" (numérique/montant, ou même colonne pour 'count').
7. Signaler 1 à 3 observations/anomalies initiales détectées dans l'échantillon ("aiObservations").`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headerRowIndex: { type: Type.INTEGER },
          domain: { type: Type.STRING },
          executiveSummary: { type: Type.STRING },
          columns: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                originalIndex: { type: Type.INTEGER },
                cleanKey: { type: Type.STRING },
                cleanLabel: { type: Type.STRING },
                semanticType: {
                  type: Type.STRING,
                  enum: VALID_SEMANTIC_TYPES,
                },
                cleaningRule: { type: Type.STRING },
              },
              required: ['originalIndex', 'cleanKey', 'cleanLabel', 'semanticType', 'cleaningRule'],
            },
          },
          recommendedKpis: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                columnKey: { type: Type.STRING },
                aggregation: {
                  type: Type.STRING,
                  enum: ['sum', 'avg', 'count', 'distinct_count'],
                },
                format: {
                  type: Type.STRING,
                  enum: ['currency_mga', 'number', 'percent'],
                },
                subtitle: { type: Type.STRING },
              },
              required: ['label', 'columnKey', 'aggregation', 'format', 'subtitle'],
            },
          },
          recommendedCharts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                chartType: {
                  type: Type.STRING,
                  enum: ['bar', 'line', 'donut'],
                },
                groupByColumn: { type: Type.STRING },
                metricColumn: { type: Type.STRING },
                aggregation: {
                  type: Type.STRING,
                  enum: ['sum', 'avg', 'count'],
                },
                insight: { type: Type.STRING },
              },
              required: [
                'title',
                'chartType',
                'groupByColumn',
                'metricColumn',
                'aggregation',
                'insight',
              ],
            },
          },
          aiObservations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                severity: {
                  type: Type.STRING,
                  enum: ['info', 'warning', 'critical'],
                },
                title: { type: Type.STRING },
                detail: { type: Type.STRING },
              },
              required: ['severity', 'title', 'detail'],
            },
          },
        },
        required: [
          'headerRowIndex',
          'domain',
          'executiveSummary',
          'columns',
          'recommendedKpis',
          'recommendedCharts',
          'aiObservations',
        ],
      },
    },
  });

  const rawJsonText = response.text;
  if (!rawJsonText) {
    throw new Error('Réponse vide reçue de Gemini lors de l’analyse du fichier.');
  }
  plan = JSON.parse(rawJsonText) as AiSchemaPlan;
  } catch {
    // Gemini unavailable (no/invalid key, quota, 503...) -> deterministic local engine.
    plan = buildLocalPlan(rows);
    usedFallback = true;
  }

  const maxHeaderIndex = Math.max(0, Math.min(rows.length - 2, Number(plan.headerRowIndex || 0)));
  const headerRow = rows[maxHeaderIndex] || rows[0];
  const width = headerRow.length;

  // Build deterministic reconciled column map covering every header column
  const usedKeys = new Set<string>();
  const aiColByIdx = new Map<number, AiSchemaPlan['columns'][number]>();
  for (const c of plan.columns || []) {
    if (Number.isInteger(c.originalIndex) && c.originalIndex >= 0 && c.originalIndex < width) {
      aiColByIdx.set(c.originalIndex, c);
    }
  }

  const colProfiles: Array<BigDataColumnProfile & { originalIndex: number }> = [];
  const cleanKeyRemap = new Map<string, string>();

  for (let colIdx = 0; colIdx < width; colIdx++) {
    const rawHeaderCell = headerRow[colIdx];
    const sourceHeader =
      rawHeaderCell !== null && rawHeaderCell !== undefined ? String(rawHeaderCell) : null;
    const origHeader =
      sourceHeader !== null && sourceHeader.trim() !== ''
        ? sourceHeader
        : `Colonne ${colIdx + 1}`;

    const aiCol = aiColByIdx.get(colIdx);
    const cleanKey = sanitizeSnakeKey(aiCol?.cleanKey || origHeader, colIdx, usedKeys);
    if (aiCol?.cleanKey) {
      cleanKeyRemap.set(aiCol.cleanKey, cleanKey);
    }

    const semanticType: BigDataColumnProfile['semanticType'] =
      aiCol && VALID_SEMANTIC_TYPES.includes(aiCol.semanticType) ? aiCol.semanticType : 'text';

    colProfiles.push({
      originalIndex: colIdx,
      originalHeader: origHeader,
      sourceHeader,
      cleanKey,
      cleanLabel: aiCol?.cleanLabel?.trim() || origHeader,
      semanticType,
      cleaningRule: aiCol?.cleaningRule?.trim() || 'Normalisation standard & suppression espaces',
      nullCount: 0,
      uniqueCount: 0,
    });
  }

  // Deterministic full-dataset cleaning
  const dataRows = rows.slice(maxHeaderIndex + 1);
  const seenSignatures = new Set<string>();
  const cleanedRows: Array<Record<string, string | number | boolean | null>> = [];

  let skippedEmptyOrTotalRows = 0;
  let duplicatesRemoved = 0;
  let cellsNormalized = 0;
  let missingValuesHandled = 0;

  const uniqueSets = new Map<string, Set<string>>();
  for (const col of colProfiles) {
    uniqueSets.set(col.cleanKey, new Set());
  }

  for (const rawRow of dataRows) {
    const hasAnyValue = rawRow.some((cell) => !isMissingCell(cell));
    if (!hasAnyValue || isSummaryTotalRow(rawRow)) {
      skippedEmptyOrTotalRows++;
      continue;
    }

    const cleanObj: Record<string, string | number | boolean | null> = {};
    let rowChanged = 0;

    for (const col of colProfiles) {
      const rawVal = rawRow[col.originalIndex];
      const rawStr = rawVal === null || rawVal === undefined ? '' : String(rawVal).trim();

      if (isMissingCell(rawVal)) {
        cleanObj[col.cleanKey] = null;
        if (rawStr !== '') {
          missingValuesHandled++;
          cellsNormalized++;
        }
        continue;
      }

      let normalized: string | number | boolean | null = rawStr.replace(/\s+/g, ' ').trim();

      if (col.semanticType === 'currency_amount' || col.semanticType === 'numeric_metric') {
        const num = parseSmartNumber(rawVal);
        if (num !== null) {
          normalized = num;
          if (String(num) !== rawStr) rowChanged++;
        } else {
          normalized = null;
          missingValuesHandled++;
          rowChanged++;
        }
      } else if (col.semanticType === 'date') {
        const dt = parseSmartDate(rawVal);
        normalized = dt;
        if (dt !== rawStr) rowChanged++;
      } else if (col.semanticType === 'boolean') {
        const boolVal = parseSmartBoolean(rawVal);
        if (boolVal !== null) {
          normalized = boolVal;
          rowChanged++;
        }
      } else {
        if (normalized !== String(rawVal)) rowChanged++;
      }

      cleanObj[col.cleanKey] = normalized;
    }

    const sig = JSON.stringify(cleanObj);
    if (seenSignatures.has(sig)) {
      duplicatesRemoved++;
      continue;
    }
    seenSignatures.add(sig);
    cellsNormalized += rowChanged;
    cleanedRows.push(cleanObj);
    for (const col of colProfiles) {
      const value = cleanObj[col.cleanKey];
      if (value === null || value === undefined || value === '') {
        col.nullCount++;
      } else {
        uniqueSets.get(col.cleanKey)!.add(String(value));
      }
    }
  }

  for (const col of colProfiles) {
    col.uniqueCount = uniqueSets.get(col.cleanKey)?.size || 0;
  }

  const finalColumns: BigDataColumnProfile[] = colProfiles.map(({ originalIndex: _idx, ...rest }) => rest);
  const colByKey = new Map(finalColumns.map((c) => [c.cleanKey, c]));

  // Statistical Anomaly Detection (IQR outliers + high missing rate)
  const anomalies: BigDataDatasetRecord['anomalies'] = [...(plan.aiObservations || []).slice(0, 4)];
  for (const col of finalColumns) {
    if (cleanedRows.length > 0 && col.nullCount / cleanedRows.length > 0.25) {
      const pct = Math.round((col.nullCount / cleanedRows.length) * 100);
      anomalies.push({
        severity: pct > 60 ? 'critical' : 'warning',
        title: `Valeurs manquantes sur « ${col.cleanLabel} » (${pct}%)`,
        detail: `${col.nullCount} cellule(s) vide(s) ou invalide(s) sur ${cleanedRows.length} lignes nettoyées.`,
      });
    }

    if (
      (col.semanticType === 'currency_amount' || col.semanticType === 'numeric_metric') &&
      cleanedRows.length >= 6
    ) {
      const nums = cleanedRows
        .map((r) => r[col.cleanKey])
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
        .sort((a, b) => a - b);
      if (nums.length >= 6) {
        const q1 = nums[Math.floor(nums.length * 0.25)];
        const q3 = nums[Math.floor(nums.length * 0.75)];
        const iqr = q3 - q1;
        if (iqr > 0) {
          const upper = q3 + 2.5 * iqr;
          const lower = q1 - 2.5 * iqr;
          const outliers = nums.filter((n) => n > upper || n < lower);
          if (outliers.length > 0) {
            anomalies.push({
              severity: 'info',
              title: `${outliers.length} valeur(s) atypique(s) sur « ${col.cleanLabel} »`,
              detail: `Valeurs extrêmes détectées (max: ${formatMetricValue(nums[nums.length - 1], col.semanticType)}, médiane: ${formatMetricValue(nums[Math.floor(nums.length / 2)], col.semanticType)}).`,
            });
          }
        }
      }
    }
  }

  // Compute KPIs
  const kpis: BigDataKpiItem[] = [];
  for (const recKpi of (plan.recommendedKpis || []).slice(0, 4)) {
    const resolvedKey = cleanKeyRemap.get(recKpi.columnKey) || recKpi.columnKey;
    const col = colByKey.get(resolvedKey);
    if (!col) continue;

    const nonNullVals = cleanedRows
      .map((r) => r[resolvedKey])
      .filter((v) => v !== null && v !== undefined && v !== '');

    let rawValue = 0;
    if (recKpi.aggregation === 'count') {
      rawValue = nonNullVals.length;
    } else if (recKpi.aggregation === 'distinct_count') {
      rawValue = new Set(nonNullVals.map(String)).size;
    } else {
      const nums = nonNullVals.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      if (nums.length === 0) continue;
      const sum = nums.reduce((s, n) => s + n, 0);
      rawValue = recKpi.aggregation === 'avg' ? sum / nums.length : sum;
    }

    kpis.push({
      label: recKpi.label,
      valueFormatted: formatMetricValue(rawValue, col.semanticType, recKpi.format),
      rawValue,
      columnKey: resolvedKey,
      subtitle: recKpi.subtitle,
    });
  }

  // Fallback KPIs if needed
  if (kpis.length === 0) {
    kpis.push({
      label: 'Lignes nettoyées exploitables',
      valueFormatted: cleanedRows.length.toLocaleString('fr-FR'),
      rawValue: cleanedRows.length,
      columnKey: finalColumns[0]?.cleanKey || 'rows',
      subtitle: `${duplicatesRemoved} doublon(s) supprimé(s)`,
    });
    const firstNumCol = finalColumns.find(
      (c) => c.semanticType === 'currency_amount' || c.semanticType === 'numeric_metric'
    );
    if (firstNumCol) {
      const nums = cleanedRows
        .map((r) => r[firstNumCol.cleanKey])
        .filter((v): v is number => typeof v === 'number');
      const total = nums.reduce((s, n) => s + n, 0);
      kpis.push({
        label: `Total ${firstNumCol.cleanLabel}`,
        valueFormatted: formatMetricValue(total, firstNumCol.semanticType),
        rawValue: total,
        columnKey: firstNumCol.cleanKey,
        subtitle: `Moyenne: ${formatMetricValue(nums.length ? total / nums.length : 0, firstNumCol.semanticType)}`,
      });
    }
  }

  // Build Chart Series
  const buildChartSeries = (
    groupByCol: string,
    metricCol: string,
    aggregation: 'sum' | 'avg' | 'count',
    chartType: 'bar' | 'line' | 'donut'
  ): BigDataChartSpec['series'] => {
    const groups = new Map<string, { sum: number; count: number }>();
    const metricProfile = colByKey.get(metricCol);

    for (const row of cleanedRows) {
      const rawGroup = row[groupByCol];
      const groupLabel =
        rawGroup === null || rawGroup === undefined || String(rawGroup).trim() === ''
          ? 'Non renseigné'
          : String(rawGroup).trim();
      const entry = groups.get(groupLabel) || { sum: 0, count: 0 };

      if (aggregation === 'count') {
        entry.sum += 1;
        entry.count += 1;
      } else {
        const val = row[metricCol];
        if (typeof val === 'number' && Number.isFinite(val)) {
          entry.sum += val;
          entry.count += 1;
        }
      }
      groups.set(groupLabel, entry);
    }

    const items = Array.from(groups.entries())
      .filter(([, stats]) => stats.count > 0)
      .map(([label, stats]) => {
        const value =
          aggregation === 'avg' ? stats.sum / stats.count : stats.sum;
        return {
          label,
          value: Number(value.toFixed(2)),
          formattedValue:
            aggregation === 'count'
              ? value.toLocaleString('fr-FR')
              : formatMetricValue(value, metricProfile?.semanticType),
        };
      });

    const groupColProfile = colByKey.get(groupByCol);
    if (chartType === 'line' || groupColProfile?.semanticType === 'date') {
      items.sort((a, b) => a.label.localeCompare(b.label));
      return items.slice(0, 18);
    }

    items.sort((a, b) => b.value - a.value);
    return items.slice(0, chartType === 'donut' ? 6 : 10);
  };

  const charts: BigDataChartSpec[] = [];
  for (let i = 0; i < (plan.recommendedCharts || []).length && charts.length < 4; i++) {
    const rc = plan.recommendedCharts[i];
    const gKey = cleanKeyRemap.get(rc.groupByColumn) || rc.groupByColumn;
    const mKey = cleanKeyRemap.get(rc.metricColumn) || rc.metricColumn;
    if (!colByKey.has(gKey)) continue;
    const effectiveAgg = !colByKey.has(mKey) ? 'count' : rc.aggregation;
    const series = buildChartSeries(gKey, colByKey.has(mKey) ? mKey : gKey, effectiveAgg, rc.chartType);
    if (series.length === 0) continue;

    charts.push({
      id: `chart-${Date.now()}-${i}`,
      title: rc.title,
      chartType: rc.chartType,
      groupByColumn: gKey,
      metricColumn: colByKey.has(mKey) ? mKey : gKey,
      aggregation: effectiveAgg,
      insight: rc.insight,
      series,
    });
  }

  // Fallback chart synthesis if none succeeded
  if (charts.length === 0) {
    const catCol =
      finalColumns.find((c) =>
        ['category', 'location', 'entity_name', 'date'].includes(c.semanticType)
      ) || finalColumns[0];
    const numCol = finalColumns.find(
      (c) => c.semanticType === 'currency_amount' || c.semanticType === 'numeric_metric'
    );
    if (catCol) {
      const series = buildChartSeries(
        catCol.cleanKey,
        numCol ? numCol.cleanKey : catCol.cleanKey,
        numCol ? 'sum' : 'count',
        catCol.semanticType === 'date' ? 'line' : 'bar'
      );
      if (series.length > 0) {
        charts.push({
          id: `chart-fallback-${Date.now()}`,
          title: numCol
            ? `${numCol.cleanLabel} par ${catCol.cleanLabel}`
            : `Répartition par ${catCol.cleanLabel}`,
          chartType: catCol.semanticType === 'date' ? 'line' : 'bar',
          groupByColumn: catCol.cleanKey,
          metricColumn: numCol ? numCol.cleanKey : catCol.cleanKey,
          aggregation: numCol ? 'sum' : 'count',
          insight: 'Visualisation générée automatiquement après normalisation des colonnes.',
          series,
        });
      }
    }
  }

  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const MAX_STORED_ROWS = 1500;
  const rowsTruncated = Math.max(0, cleanedRows.length - MAX_STORED_ROWS);
  if (rowsTruncated > 0) {
    anomalies.push({
      severity: 'warning',
      title: `Troncature de ${rowsTruncated} ligne(s) au-delà de ${MAX_STORED_ROWS}`,
      detail: `Seules les ${MAX_STORED_ROWS} premières lignes nettoyées sont conservées pour l’export et le Q&A. Les ${rowsTruncated} ligne(s) restante(s) ne sont pas exploitables dans cet espace.`,
    });
  }
  if (params.columnsTruncated) {
    anomalies.push({
      severity: 'warning',
      title: 'Colonnes tronquées à 50',
      detail: `Le fichier dépasse 50 colonnes ; seules les 50 premières (${params.maxColumnCount ?? 50} détectées) ont été analysées.`,
    });
  }
  const agentSteps: BigDataAgentStep[] = [
    {
      stepNumber: 1,
      agentPhase: 'Ingestion',
      status: 'completed',
      detail: `Lecture de "${fileName}" (feuille "${sheetName}") · ${rows.length} lignes non vides extraites.`,
    },
    {
      stepNumber: 2,
      agentPhase: 'Profilage IA',
      status: usedFallback ? 'warning' : 'completed',
      detail: usedFallback
        ? `En-tête détecté à la ligne ${maxHeaderIndex + 1} · Domaine : ${plan.domain} · ${finalColumns.length} colonnes typées par le moteur local (repli sans IA).`
        : `En-tête détecté à la ligne ${maxHeaderIndex + 1} · Domaine : ${plan.domain} · ${finalColumns.length} colonnes typées par Gemini.`,
    },
    {
      stepNumber: 3,
      agentPhase: 'Nettoyage & Normalisation',
      status: duplicatesRemoved > 0 || missingValuesHandled > 0 ? 'warning' : 'completed',
      detail: `${cleanedRows.length} lignes propres conservées · ${cellsNormalized} cellules normalisées · ${duplicatesRemoved} doublon(s) & ${skippedEmptyOrTotalRows} ligne(s) vide/total écartée(s).`,
    },
    {
      stepNumber: 4,
      agentPhase: 'Calcul BI & Anomalies',
      status: anomalies.some((a) => a.severity === 'critical') ? 'warning' : 'completed',
      detail: `${kpis.length} KPI(s), ${charts.length} graphique(s) BI et ${anomalies.length} signal(aux) qualité générés.`,
    },
  ];

  return {
    id: `ds-${Date.now()}`,
    fileName,
    sheetName,
    availableSheets,
    domain: plan.domain || 'Analyse Multi-Domaines',
    uploadedAt: nowStr,
    uploadedBy,
    executiveSummary: plan.executiveSummary || `Jeu de données analysé et nettoyé (${cleanedRows.length} lignes).`,
    agentSteps,
    qualityReport: {
      totalRawRows: Math.max(0, rows.length - maxHeaderIndex - 1),
      cleanedRowsCount: cleanedRows.length,
      skippedEmptyOrTotalRows,
      duplicatesRemoved,
      cellsNormalized,
      missingValuesHandled,
      headerRowDetected: maxHeaderIndex + 1,
      rowsTruncated,
    },
    anomalies: anomalies.slice(0, 8),
    columns: finalColumns,
    kpis,
    charts,
    cleanedRows: cleanedRows.slice(0, MAX_STORED_ROWS),
    qaHistory: [],
  };
}

export async function askBigDataDatasetAnalyst(params: {
  dataset: BigDataDatasetRecord;
  question: string;
  orgName: string;
}): Promise<string> {
  const { dataset, question, orgName } = params;

  // Compute exact column stats across all stored cleanedRows so the AI can answer quantitatively
  const colStats = dataset.columns.map((col) => {
    const values = dataset.cleanedRows
      .map((r) => r[col.cleanKey])
      .filter((v) => v !== null && v !== undefined && v !== '');

    if (col.semanticType === 'currency_amount' || col.semanticType === 'numeric_metric') {
      const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      if (nums.length > 0) {
        const sum = nums.reduce((a, b) => a + b, 0);
        const min = Math.min(...nums);
        const max = Math.max(...nums);
        const avg = sum / nums.length;
        return `- ${col.cleanLabel} (${col.cleanKey}, ${col.semanticType}): count=${nums.length}, sum=${Math.round(sum)}, avg=${avg.toFixed(2)}, min=${min}, max=${max}`;
      }
    }

    const freq = new Map<string, number>();
    for (const v of values) {
      const s = String(v);
      freq.set(s, (freq.get(s) || 0) + 1);
    }
    const top5 = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([k, count]) => `${k} (${count})`)
      .join(', ');

    return `- ${col.cleanLabel} (${col.cleanKey}, ${col.semanticType}): ${values.length} non-vides, ${col.uniqueCount} uniques${top5 ? `, top: [${top5}]` : ''}`;
  });

  // Prioritize rows matching keywords from the question
  const keywords = question
    .toLowerCase()
    .split(/[^a-z0-9àâéèêëîïôöùûüç]+/i)
    .filter((w) => w.length >= 3);

  const matchedRows: Array<Record<string, string | number | boolean | null>> = [];
  if (keywords.length > 0) {
    for (const row of dataset.cleanedRows) {
      const joined = Object.values(row).map((v) => String(v ?? '').toLowerCase()).join(' ');
      if (keywords.some((kw) => joined.includes(kw))) {
        matchedRows.push(row);
        if (matchedRows.length >= 25) break;
      }
    }
  }
  const sampleRows = [
    ...matchedRows,
    ...dataset.cleanedRows.slice(0, Math.max(0, 30 - matchedRows.length)),
  ].slice(0, 30);

  const prompt = `Tu es l'Agent IA Analyste BI de MisainaHUB pour "${orgName}".
Tu réponds en français clair, structuré et précis en t'appuyant UNIQUEMENT sur les données nettoyées du fichier "${dataset.fileName}" (feuille "${dataset.sheetName}", domaine : ${dataset.domain}, ${dataset.qualityReport.cleanedRowsCount} lignes nettoyées).

KPIs déjà calculés :
${dataset.kpis.map((k) => `- ${k.label} : ${k.valueFormatted} (${k.subtitle})`).join('\n')}

Profil et statistiques exactes des colonnes :
${colStats.join('\n')}

Échantillon représentatif de lignes nettoyées (JSON) :
${JSON.stringify(sampleRows)}

Question de l'utilisateur :
"${question}"

Consignes :
- Cite des chiffres exacts issus des statistiques/lignes ci-dessus.
- Si la donnée demandée n'existe pas dans ce fichier, dis-le honnêtement sans inventer.
- Termine si pertinent par une courte recommandation opérationnelle ou alerte qualité.`;

  try {
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new Error('L’agent IA n’a pas retourné de réponse.');
    }
    return text;
  } catch {
    // Deterministic local answer when Gemini is unavailable.
    const lines: string[] = [];
    lines.push(
      `Analyse locale (repli sans IA) du fichier "${dataset.fileName}" (${dataset.sheetName}) pour ${orgName}.`
    );
    lines.push('');
    lines.push(`Lignes nettoyées : ${dataset.qualityReport.cleanedRowsCount}.`);
    if (dataset.kpis.length > 0) {
      lines.push('Indicateurs clés :');
      for (const k of dataset.kpis) {
        lines.push(`- ${k.label} : ${k.valueFormatted} (${k.subtitle})`);
      }
    }
    lines.push('');
    lines.push('Statistiques par colonne :');
    lines.push(colStats.join('\n'));
    if (matchedRows.length > 0) {
      lines.push('');
      lines.push(
        `${matchedRows.length} ligne(s) correspondent aux mots-clés de la question (échantillon joint ci-dessus).`
      );
    } else {
      lines.push('');
      lines.push('Aucune ligne ne correspond directement aux mots-clés de la question.');
    }
    lines.push('');
    lines.push(
      'La réponse détaillée en langage naturel nécessite une clé GEMINI_API_KEY valide ; les chiffres ci-dessus restent exacts.'
    );
    return lines.join('\n');
  }
}

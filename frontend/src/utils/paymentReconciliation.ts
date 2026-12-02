export type ReconciliationPaymentMethod =
  | 'MVola'
  | 'Orange Money'
  | 'Airtel Money'
  | 'Virement'
  | 'Espèces';

export interface StatementTransaction {
  rowNumber: number;
  reference: string;
  amountMga: number;
  paymentMethod?: ReconciliationPaymentMethod;
}

export interface PaymentSubmissionForReconciliation {
  id: string;
  amountMga: number;
  paymentMethod: ReconciliationPaymentMethod;
  paymentReference: string;
  status: 'pending' | 'accepted' | 'rejected';
  invoiceNumber: string;
  memberName: string;
}

export interface ReconciliationRow {
  transaction: StatementTransaction;
  status:
    | 'matched'
    | 'unmatched'
    | 'ambiguous'
    | 'amount-mismatch'
    | 'method-mismatch'
    | 'already-processed'
    | 'duplicate';
  submission?: PaymentSubmissionForReconciliation;
}

function parseCsvRows(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const delimiters = [',', ';', '\t'];
  let delimiter = ',';
  let delimiterCount = -1;
  for (const candidate of delimiters) {
    let count = 0;
    let quoted = false;
    for (let index = 0; index < firstLine.length; index += 1) {
      if (firstLine[index] === '"') {
        if (quoted && firstLine[index + 1] === '"') index += 1;
        else quoted = !quoted;
      } else if (!quoted && firstLine[index] === candidate) {
        count += 1;
      }
    }
    if (count > delimiterCount) {
      delimiter = candidate;
      delimiterCount = count;
    }
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && character === delimiter) {
      row.push(field);
      field = '';
    } else if (!quoted && (character === '\n' || character === '\r')) {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      row.push(field);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }
  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row);
  return rows;
}

function normalizeHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizeReference(value: string): string {
  return value.trim().normalize('NFC').replace(/\s+/g, '').toLocaleUpperCase();
}

function parsePaymentMethod(value: string): ReconciliationPaymentMethod | null {
  const normalized = normalizeHeader(value);
  if (!normalized) return null;
  if (normalized === 'mvola' || normalized === 'telma') return 'MVola';
  if (normalized === 'orangemoney' || normalized === 'orange') return 'Orange Money';
  if (normalized === 'airtelmoney' || normalized === 'airtel') return 'Airtel Money';
  if (normalized === 'virement' || normalized === 'banktransfer') return 'Virement';
  if (normalized === 'especes' || normalized === 'cash') return 'Espèces';
  return null;
}

function parseAmountMga(value: string): number | null {
  const digits = value.trim().replace(/[^\d-]/g, '');
  if (!digits || digits === '-') return null;
  const amount = Number(digits);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

export function parsePaymentStatementCsv(text: string): StatementTransaction[] {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ''));
  if (rows.length < 2) {
    throw new Error('Le relevé CSV doit contenir une ligne d’en-tête et au moins une transaction.');
  }

  const headers = rows[0].map(normalizeHeader);
  const referenceIndex = headers.findIndex((header) =>
    ['reference', 'transactionreference', 'paymentreference', 'ref', 'transactionid', 'idtransaction'].includes(header)
  );
  const amountIndex = headers.findIndex((header) =>
    ['amount', 'amountmga', 'montant', 'montantmga', 'paidamount'].includes(header)
  );
  const methodIndex = headers.findIndex((header) =>
    ['operator', 'provider', 'paymentmethod', 'method', 'operateur', 'canal'].includes(header)
  );
  if (referenceIndex < 0 || amountIndex < 0) {
    throw new Error('Colonnes obligatoires introuvables : référence de transaction et montant.');
  }

  return rows.slice(1).map((cells, index) => {
    const reference = cells[referenceIndex]?.trim() || '';
    if (!reference) {
      throw new Error(`Référence absente à la ligne ${index + 2}.`);
    }
    const amountMga = parseAmountMga(cells[amountIndex] || '');
    if (amountMga === null) {
      throw new Error(`Montant MGA invalide à la ligne ${index + 2}.`);
    }
    const methodValue = methodIndex >= 0 ? cells[methodIndex]?.trim() || '' : '';
    const paymentMethod = parsePaymentMethod(methodValue);
    if (methodValue && !paymentMethod) {
      throw new Error(`Opérateur non reconnu à la ligne ${index + 2} : ${methodValue}.`);
    }
    return {
      rowNumber: index + 2,
      reference,
      amountMga,
      ...(paymentMethod ? { paymentMethod } : {}),
    };
  });
}

export function reconcilePaymentStatement(
  transactions: StatementTransaction[],
  submissions: PaymentSubmissionForReconciliation[]
): ReconciliationRow[] {
  const seenReferences = new Set<string>();
  return transactions.map((transaction) => {
    const reference = normalizeReference(transaction.reference);
    if (seenReferences.has(reference)) {
      return { transaction, status: 'duplicate' };
    }
    seenReferences.add(reference);

    const sameReference = submissions.filter(
      (submission) =>
        normalizeReference(submission.paymentReference) === reference
    );
    if (sameReference.length === 0) return { transaction, status: 'unmatched' };
    if (sameReference.length > 1) return { transaction, status: 'ambiguous' };

    const [submission] = sameReference;
    if (submission.amountMga !== transaction.amountMga) {
      return { transaction, status: 'amount-mismatch', submission };
    }
    if (
      transaction.paymentMethod &&
      submission.paymentMethod !== transaction.paymentMethod
    ) {
      return { transaction, status: 'method-mismatch', submission };
    }
    if (submission.status !== 'pending') {
      return { transaction, status: 'already-processed', submission };
    }
    return { transaction, status: 'matched', submission };
  });
}

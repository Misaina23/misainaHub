import { randomUUID } from 'crypto';

const SANDBOX_URL = 'https://devapi.mvola.mg';
const SANDBOX_PAYER_MSISDN = '0343500003';
const SANDBOX_MERCHANT_MSISDN = '0343500004';
const REQUEST_TIMEOUT_MS = 15_000;

interface MvolaParty {
  key: string;
  value: string;
}

export interface SandboxPaymentDetails {
  status: string;
  serverCorrelationId: string;
  objectReference?: string;
  amount?: number;
  currency?: string;
  transactionReference?: string;
  transactionStatus?: string;
  debitParty?: MvolaParty[];
  creditParty?: MvolaParty[];
}

export interface SandboxPaymentRequest {
  reference: string;
  serverCorrelationId: string;
  status: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getCredentials(): { key: string; secret: string } {
  const key = process.env.MVOLA_CONSUMER_KEY?.trim();
  const secret = process.env.MVOLA_CONSUMER_SECRET;
  if (!key || !secret) {
    throw new Error('MVOLA_CONSUMER_KEY et MVOLA_CONSUMER_SECRET ne sont pas configurés.');
  }
  return { key, secret };
}

function getMerchantNumber(): string {
  const merchantNumber = process.env.MVOLA_MERCHANT_MSISDN?.trim() || SANDBOX_MERCHANT_MSISDN;
  if (merchantNumber !== SANDBOX_MERCHANT_MSISDN) {
    throw new Error('Le mode sandbox accepte uniquement le compte marchand de test MVola.');
  }
  return merchantNumber;
}

function getCallbackUrl(): string | undefined {
  const value = process.env.MVOLA_CALLBACK_URL?.trim();
  if (!value) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('MVOLA_CALLBACK_URL doit être une URL HTTPS valide.');
  }
  if (url.protocol !== 'https:') {
    throw new Error('MVOLA_CALLBACK_URL doit utiliser HTTPS.');
  }
  return url.toString();
}

async function readJsonResponse(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    throw new Error(`Réponse MVola non JSON (HTTP ${response.status}).`);
  }
  if (!isRecord(payload)) {
    throw new Error(`Réponse MVola invalide (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    throw new Error(`MVola a refusé la requête (HTTP ${response.status}).`);
  }
  return payload;
}

async function getAccessToken(): Promise<string> {
  const { key, secret } = getCredentials();
  const basicCredentials = Buffer.from(`${key}:${secret}`).toString('base64');
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    scope: 'EXT_INT_MVOLA_SCOPE',
  });
  const response = await fetch(`${SANDBOX_URL}/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicCredentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const payload = await readJsonResponse(response);
  if (typeof payload.access_token !== 'string' || !payload.access_token) {
    throw new Error('MVola n’a pas fourni de jeton d’accès valide.');
  }
  return payload.access_token;
}

function transactionHeaders(
  token: string,
  correlationId: string,
  merchantNumber: string,
  callbackUrl?: string
): Headers {
  const headers = new Headers({
    Authorization: `Bearer ${token}`,
    Version: '1.0',
    'X-CorrelationID': correlationId,
    UserLanguage: 'FR',
    UserAccountIdentifier: `msisdn;${merchantNumber}`,
    PartnerName: process.env.MVOLA_PARTNER_NAME?.trim() || 'MisainaHUB',
    'Cache-Control': 'no-cache',
  });
  if (callbackUrl) headers.set('X-Callback-URL', callbackUrl);
  return headers;
}

export async function initiateSandboxPayment(input: {
  payerPhone: string;
  amountMga: number;
  description: string;
}): Promise<SandboxPaymentRequest> {
  if (input.payerPhone !== SANDBOX_PAYER_MSISDN) {
    throw new Error('Le sandbox MVola accepte uniquement le numéro de paiement de test 0343500003.');
  }
  if (!Number.isSafeInteger(input.amountMga) || input.amountMga < 1) {
    throw new Error('Le montant MVola doit être un entier positif en Ariary.');
  }

  const merchantNumber = getMerchantNumber();
  const accessToken = await getAccessToken();
  const reference = randomUUID();
  const correlationId = randomUUID();
  const callbackUrl = getCallbackUrl();
  const headers = transactionHeaders(accessToken, correlationId, merchantNumber, callbackUrl);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(
    `${SANDBOX_URL}/mvola/mm/transactions/type/merchantpay/1.0.0/`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        amount: input.amountMga,
        currency: 'Ar',
        descriptionText: input.description.slice(0, 50),
        requestDate: new Date().toISOString(),
        debitParty: [{ key: 'msisdn', value: input.payerPhone }],
        creditParty: [{ key: 'msisdn', value: merchantNumber }],
        metadata: [
          { key: 'partnerName', value: process.env.MVOLA_PARTNER_NAME?.trim() || 'MisainaHUB' },
          { key: 'fc', value: 'USD' },
          { key: 'amountFc', value: '1' },
        ],
        requestingOrganisationTransactionReference: reference,
        originalTransactionReference: reference,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }
  );
  const payload = await readJsonResponse(response);
  if (typeof payload.serverCorrelationId !== 'string' || !payload.serverCorrelationId) {
    throw new Error('MVola n’a pas fourni de référence de suivi valide.');
  }
  return {
    reference,
    serverCorrelationId: payload.serverCorrelationId,
    status: typeof payload.status === 'string' ? payload.status : 'pending',
  };
}

function parseParties(value: unknown): MvolaParty[] | null {
  if (!Array.isArray(value)) return null;
  const parties: MvolaParty[] = [];
  for (const candidate of value) {
    if (
      !isRecord(candidate) ||
      typeof candidate.key !== 'string' ||
      typeof candidate.value !== 'string'
    ) {
      return null;
    }
    parties.push({ key: candidate.key, value: candidate.value });
  }
  return parties;
}

export async function getSandboxPaymentDetails(
  serverCorrelationId: string
): Promise<SandboxPaymentDetails> {
  const merchantNumber = getMerchantNumber();
  const accessToken = await getAccessToken();
  const statusResponse = await fetch(
    `${SANDBOX_URL}/mvola/mm/transactions/type/merchantpay/1.0.0/status/${encodeURIComponent(serverCorrelationId)}`,
    {
      headers: transactionHeaders(accessToken, randomUUID(), merchantNumber),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }
  );
  const statusPayload = await readJsonResponse(statusResponse);
  if (
    typeof statusPayload.status !== 'string' ||
    typeof statusPayload.serverCorrelationId !== 'string' ||
    statusPayload.serverCorrelationId !== serverCorrelationId
  ) {
    throw new Error('MVola a retourné un statut de transaction invalide.');
  }
  if (statusPayload.status.toLowerCase() !== 'completed') {
    return {
      status: statusPayload.status,
      serverCorrelationId: statusPayload.serverCorrelationId,
    };
  }
  if (typeof statusPayload.objectReference !== 'string' || !statusPayload.objectReference) {
    throw new Error('MVola n’a pas fourni la référence de transaction à vérifier.');
  }

  const detailsResponse = await fetch(
    `${SANDBOX_URL}/mvola/mm/transactions/type/merchantpay/1.0.0/${encodeURIComponent(statusPayload.objectReference)}`,
    {
      headers: transactionHeaders(accessToken, randomUUID(), merchantNumber),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }
  );
  const detailsPayload = await readJsonResponse(detailsResponse);
  const amount = Number(detailsPayload.amount);
  const debitParty = parseParties(detailsPayload.debitParty);
  const creditParty = parseParties(detailsPayload.creditParty);
  if (
    !Number.isSafeInteger(amount) ||
    typeof detailsPayload.currency !== 'string' ||
    typeof detailsPayload.transactionReference !== 'string' ||
    typeof detailsPayload.transactionStatus !== 'string' ||
    !debitParty ||
    !creditParty
  ) {
    throw new Error('MVola a retourné des détails de transaction incomplets.');
  }

  return {
    status: statusPayload.status,
    serverCorrelationId: statusPayload.serverCorrelationId,
    objectReference: statusPayload.objectReference,
    amount,
    currency: detailsPayload.currency,
    transactionReference: detailsPayload.transactionReference,
    transactionStatus: detailsPayload.transactionStatus,
    debitParty,
    creditParty,
  };
}

export function isVerifiedSandboxPayment(
  payment: SandboxPaymentDetails,
  expected: {
    amountMga: number;
    reference: string;
    serverCorrelationId: string;
    payerPhone: string;
  }
): boolean {
  const isExpectedParty = (parties: MvolaParty[], value: string) =>
    parties.some((party) => party.key === 'msisdn' && party.value === value);
  return (
    payment.status.toLowerCase() === 'completed' &&
    typeof payment.transactionStatus === 'string' &&
    payment.transactionStatus.toLowerCase() === 'completed' &&
    typeof payment.amount === 'number' &&
    typeof payment.currency === 'string' &&
    typeof payment.transactionReference === 'string' &&
    Array.isArray(payment.debitParty) &&
    Array.isArray(payment.creditParty) &&
    payment.serverCorrelationId === expected.serverCorrelationId &&
    payment.amount === expected.amountMga &&
    payment.currency.toLowerCase() === 'ar' &&
    payment.transactionReference === expected.reference &&
    isExpectedParty(payment.debitParty, expected.payerPhone) &&
    isExpectedParty(payment.creditParty, SANDBOX_MERCHANT_MSISDN)
  );
}

export const MVOLA_SANDBOX_PAYER_MSISDN = SANDBOX_PAYER_MSISDN;

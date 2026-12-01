import * as SecureStore from 'expo-secure-store';
import type { MobileErpState, QrPassPayload } from '../types/mobile';

const TOKEN_KEY = 'misainahub_mobile_token';
const BASE_URL_KEY = 'misainahub_mobile_api_url';

export const DEFAULT_API_BASE_URL = 'https://ais-dev-v5d72nqwd2ol7cvvuzuxsy-75678423204.europe-west3.run.app';

export async function getStoredApiUrl(): Promise<string> {
  try {
    const saved = await SecureStore.getItemAsync(BASE_URL_KEY);
    return saved || DEFAULT_API_BASE_URL;
  } catch {
    return DEFAULT_API_BASE_URL;
  }
}

export async function saveApiUrl(url: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(BASE_URL_KEY, url.replace(/\/+$/, ''));
  } catch {
    // ignore
  }
}

export async function getStoredToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function saveToken(token: string | null): Promise<void> {
  try {
    if (!token) {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
    } else {
      await SecureStore.setItemAsync(TOKEN_KEY, token);
    }
  } catch {
    // ignore
  }
}

async function apiRequest<T>(
  baseUrl: string,
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH';
    token?: string | null;
    impersonateMemberId?: string;
    body?: Record<string, unknown>;
  } = {}
): Promise<T> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.impersonateMemberId) {
    headers['x-impersonate-member-id'] = options.impersonateMemberId;
  }

  const res = await fetch(`${cleanBase}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errPayload.error || `Erreur serveur (${res.status})`);
  }
  return (await res.json()) as T;
}

export const mobileApi = {
  login: (baseUrl: string, email: string, password: string) =>
    apiRequest<{ token: string; memberId: string; state: MobileErpState }>(
      baseUrl,
      '/api/v1/auth/login',
      { method: 'POST', body: { email, password } }
    ),

  fetchMe: (baseUrl: string, token: string) =>
    apiRequest<{ memberId: string; state: MobileErpState }>(baseUrl, '/api/v1/auth/me', {
      token,
    }),

  fetchMyQrPass: (baseUrl: string, token: string, impersonateMemberId?: string) =>
    apiRequest<QrPassPayload>(baseUrl, '/api/v1/mobile/my-qr-pass', {
      token,
      impersonateMemberId,
    }),

  mutate: (
    baseUrl: string,
    token: string,
    path: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>,
    impersonateMemberId?: string
  ) =>
    apiRequest<MobileErpState>(baseUrl, path, {
      method,
      token,
      impersonateMemberId,
      body,
    }),
};

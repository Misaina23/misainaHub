import { useCallback, useEffect, useState } from 'react';
import { MhubIntroOverlay } from './components/BrandLogos';
import { MobileAppView } from './components/MobileAppView';
import type { ErpModuleKey, ErpStatePayload } from './types/erp';

const TOKEN_STORAGE_KEY = 'misainahub_session_token';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [showIntro, setShowIntro] = useState<boolean>(true);

  const [authToken, setAuthToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [realMemberId, setRealMemberId] = useState<string>('');
  const [activeMemberId, setActiveMemberId] = useState<string>('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [erpState, setErpState] = useState<ErpStatePayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const clearSessionState = useCallback(() => {
    setAuthToken(null);
    setRealMemberId('');
    setActiveMemberId('');
    setErpState(null);
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const fetchSessionAndState = useCallback(
    async (tokenOverride?: string | null) => {
      const token = tokenOverride !== undefined ? tokenOverride : authToken;
      if (!token) {
        setErpState(null);
        return;
      }
      setError(null);
      try {
        const meRes = await fetch('/api/v1/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (meRes.status === 401) {
          clearSessionState();
          return;
        }
        if (!meRes.ok) {
          throw new Error(`Erreur serveur (${meRes.status})`);
        }
        const meJson = (await meRes.json()) as { memberId: string; state: ErpStatePayload };
        setErpState(meJson.state);
        setRealMemberId(meJson.memberId);
        setActiveMemberId((prev) => prev || meJson.memberId);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Impossible de contacter la passerelle MisainaHUB.'
        );
      }
    },
    [authToken, clearSessionState]
  );

  useEffect(() => {
    if (authToken) {
      void fetchSessionAndState(authToken);
    }
  }, [authToken, fetchSessionAndState]);

  const handleApiMutate = useCallback(
    async (url: string, method: 'POST' | 'PATCH', body: Record<string, unknown>) => {
      if (!authToken) {
        throw new Error('Session expirée. Veuillez vous reconnecter.');
      }
      setError(null);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      };
      if (activeMemberId && activeMemberId !== realMemberId) {
        headers['x-impersonate-member-id'] = activeMemberId;
      }
      const res = await fetch(url, {
        method,
        headers,
        body: JSON.stringify(body),
      });
      if (res.status === 401) {
        clearSessionState();
        throw new Error('Session expirée.');
      }
      if (!res.ok) {
        const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
        const msg = errPayload.error || `Erreur API (${res.status})`;
        setError(msg);
        throw new Error(msg);
      }
      const payload = (await res.json()) as
        | ErpStatePayload
        | { state?: ErpStatePayload };
      const nextState =
        payload && 'state' in payload && payload.state && payload.state.id
          ? payload.state
          : (payload as ErpStatePayload);
      if (nextState && nextState.id) {
        setErpState(nextState);
      } else {
        await fetchSessionAndState(authToken);
      }
    },
    [authToken, activeMemberId, realMemberId, clearSessionState, fetchSessionAndState]
  );

  const applyAuthenticatedSession = (payload: {
    token: string;
    memberId: string;
    state: ErpStatePayload;
  }) => {
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, payload.token);
    } catch {
      // ignore storage errors
    }
    setAuthToken(payload.token);
    setRealMemberId(payload.memberId);
    setActiveMemberId(payload.memberId);
    setErpState(payload.state);
    setAuthError(null);
  };

  const handleLogin = async (payload: { email: string; password: string }) => {
    setAuthError(null);
    const res = await fetch('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setAuthError(err.error || 'Identifiants incorrects.');
      return;
    }
    const data = (await res.json()) as {
      token: string;
      memberId: string;
      state: ErpStatePayload;
    };
    applyAuthenticatedSession(data);
  };

  const handleCreateWorkspace = async (payload: {
    companyName: string;
    ownerName: string;
    ownerEmail: string;
    ownerPassword: string;
    structureType:
      | 'PME'
      | 'Grande entreprise'
      | 'Startup'
      | 'Établissement public'
      | 'ONG'
      | 'Association'
      | 'Indépendant';
    city: string;
    enabledModules: ErpModuleKey[];
  }) => {
    setAuthError(null);
    const res = await fetch('/api/v1/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setAuthError(err.error || 'Création impossible.');
      return;
    }
    const data = (await res.json()) as {
      token: string;
      memberId: string;
      state: ErpStatePayload;
    };
    let finalState = data.state;
    const empRes = await fetch('/api/v1/hr/employees', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.token}`,
      },
      body: JSON.stringify({
        fullName: payload.ownerName.trim(),
        department: 'Direction Générale',
        jobTitle: 'Collaborateur / Responsable',
        contractType: payload.structureType === 'Établissement public' ? 'Fonctionnaire' : 'CDI',
        grossSalaryMga: 1500000,
        dependents: 0,
      }),
    }).catch(() => null);
    if (empRes && empRes.ok) {
      finalState = (await empRes.json()) as ErpStatePayload;
    }
    applyAuthenticatedSession({ ...data, state: finalState });
  };

  const handleLogout = async () => {
    const token = authToken;
    clearSessionState();
    if (token) {
      await fetch('/api/v1/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }
  };

  const isAuthenticated = Boolean(authToken && erpState);

  return (
    <>
      <MhubIntroOverlay
        visible={showIntro}
        onComplete={() => setShowIntro(false)}
        subtitle="Mobile Employé · Sécurité · Terrain"
      />
      <MobileAppView
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onReplayIntro={() => setShowIntro(true)}
        isAuthenticated={isAuthenticated}
        authToken={authToken}
        erpState={erpState}
        realMemberId={realMemberId}
        activeMemberId={activeMemberId}
        onChangeMemberId={setActiveMemberId}
        authError={authError}
        onClearAuthError={() => setAuthError(null)}
        onLogin={handleLogin}
        onCreateWorkspace={handleCreateWorkspace}
        onLogout={() => void handleLogout()}
        onApiMutate={handleApiMutate}
        apiError={error}
      />
    </>
  );
}

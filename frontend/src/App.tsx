import { useCallback, useEffect, useState } from 'react';
import { MhubIntroOverlay } from './components/BrandLogos';
import { LandingPage } from './components/LandingPage';
import { CompanyAuthModal } from './components/CompanyAuthModal';
import { ErpWorkspace, type WorkspaceSection } from './components/ErpWorkspace';
import type { ErpModuleKey, ErpStatePayload, HealthPayload } from './types/erp';

const TOKEN_STORAGE_KEY = 'misainahub_session_token';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [showIntro, setShowIntro] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<'landing' | 'erp'>('landing');
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('dashboard');

  const [authToken, setAuthToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [realMemberId, setRealMemberId] = useState<string>('');
  const [activeMemberId, setActiveMemberId] = useState<string>('');
  const [portalOpen, setPortalOpen] = useState<boolean>(false);
  const [portalMode, setPortalMode] = useState<'login' | 'register'>('login');
  const [authError, setAuthError] = useState<string | null>(null);

  const [erpState, setErpState] = useState<ErpStatePayload | null>(null);
  const [healthState, setHealthState] = useState<HealthPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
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
    setViewMode('landing');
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
      setLoading(true);
      setError(null);
      try {
        const [meRes, healthRes] = await Promise.all([
          fetch('/api/v1/auth/me', {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch('/api/v1/health'),
        ]);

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

        if (healthRes.ok) {
          const healthJson = (await healthRes.json()) as HealthPayload;
          setHealthState(healthJson);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Impossible de contacter la passerelle MisainaHUB.'
        );
      } finally {
        setLoading(false);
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
        setPortalMode('login');
        setPortalOpen(true);
        return;
      }
      setError(null);
      try {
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
          setPortalMode('login');
          setPortalOpen(true);
          return;
        }
        if (!res.ok) {
          const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errPayload.error || `Erreur API (${res.status})`);
        }
        const payload = (await res.json()) as
          | ErpStatePayload
          | { state?: ErpStatePayload; datasetId?: string; answer?: string };
        const nextState =
          payload && 'state' in payload && payload.state && payload.state.id
            ? payload.state
            : (payload as ErpStatePayload);
        if (nextState && nextState.id) {
          setErpState(nextState);
        } else {
          await fetchSessionAndState(authToken);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur lors de la mise à jour.');
      }
    },
    [authToken, activeMemberId, realMemberId, clearSessionState, fetchSessionAndState]
  );

  const handleEnterErp = (initialModule?: string) => {
    if (!authToken) {
      setPortalMode('login');
      setPortalOpen(true);
      return;
    }
    if (
      initialModule === 'dashboard' ||
      initialModule === 'hr' ||
      initialModule === 'sales' ||
      initialModule === 'inventory' ||
      initialModule === 'projects' ||
      initialModule === 'finance' ||
      initialModule === 'bigdata' ||
      initialModule === 'documents' ||
      initialModule === 'entraide' ||
      initialModule === 'permissions' ||
      initialModule === 'architecture'
    ) {
      setActiveSection(initialModule);
    }
    setViewMode('erp');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!erpState?.enabledModules) return;
    const moduleSectionMap: Partial<Record<WorkspaceSection, ErpModuleKey>> = {
      hr: 'hr',
      sales: 'sales',
      inventory: 'inventory',
      projects: 'projects',
      finance: 'finance',
      bigdata: 'bigdata',
      documents: 'documents',
      entraide: 'entraide',
    };
    const requiredMod = moduleSectionMap[activeSection];
    if (requiredMod && !erpState.enabledModules.includes(requiredMod)) {
      setActiveSection('dashboard');
    }
  }, [erpState, activeSection]);

  const handleOpenOrgPortal = (mode: 'login' | 'register') => {
    setAuthError(null);
    setPortalMode(mode);
    setPortalOpen(true);
  };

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
    setActiveSection('dashboard');
    setPortalOpen(false);
    setViewMode('erp');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    nif?: string;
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
    applyAuthenticatedSession(data);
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

  const handleSelectPlan = (plan: 'gratuit' | 'pro' | 'premium') => {
    void handleApiMutate('/api/v1/organization/plan', 'PATCH', { plan });
  };

  const handleClearAuthError = useCallback(() => setAuthError(null), []);

  const isAuthenticated = Boolean(authToken && erpState);

  return (
    <>
      <MhubIntroOverlay visible={showIntro} onComplete={() => setShowIntro(false)} />

      <CompanyAuthModal
        open={portalOpen}
        initialMode={portalMode}
        authError={authError}
        onClearError={handleClearAuthError}
        onClose={() => setPortalOpen(false)}
        onLogin={handleLogin}
        onCreateWorkspace={handleCreateWorkspace}
      />

      {viewMode === 'landing' || !isAuthenticated ? (
        <LandingPage
          theme={theme}
          isAuthenticated={isAuthenticated}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onEnterErp={handleEnterErp}
          onOpenOrgPortal={handleOpenOrgPortal}
          onReplayIntro={() => setShowIntro(true)}
          onSelectPlan={handleSelectPlan}
        />
      ) : (
        <ErpWorkspace
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onExitErp={() => {
            setViewMode('landing');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onLogout={() => void handleLogout()}
          activeSection={activeSection}
          onChangeSection={setActiveSection}
          erpState={erpState}
          realMemberId={realMemberId}
          activeMemberId={activeMemberId}
          onChangeMemberId={setActiveMemberId}
          healthState={healthState}
          loading={loading}
          error={error}
          onRefresh={() => fetchSessionAndState(authToken)}
          onApiMutate={handleApiMutate}
        />
      )}
    </>
  );
}

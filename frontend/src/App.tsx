import { useCallback, useEffect, useState } from 'react';
import { CompanyAuthModal } from './components/CompanyAuthModal';
import { ErpWorkspace, type WorkspaceSection } from './components/ErpWorkspace';
import { LandingPage } from './components/LandingPage';
import { MhubIntroOverlay } from './components/BrandLogos';
import { apiUrl } from './api';
import type { ErpModuleKey, ErpStatePayload, HealthPayload } from './types/erp';
import type { StructureType } from './data/modules';
import type { PlatformPlanId } from '../../shared/platformPlans.ts';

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
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [selectedPlan, setSelectedPlan] = useState<PlatformPlanId>('essentiel');
  const [showWorkspace, setShowWorkspace] = useState(false);
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('dashboard');
  const [erpState, setErpState] = useState<ErpStatePayload | null>(null);
  const [healthState, setHealthState] = useState<HealthPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const clearSessionState = useCallback(() => {
    setAuthToken(null);
    setRealMemberId('');
    setActiveMemberId('');
    setErpState(null);
    setShowWorkspace(false);
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // Storage may be disabled by the browser.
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
        const meRes = await fetch(apiUrl('/api/v1/auth/me'), {
          headers: { Authorization: 'Bearer ' + token },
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
        setShowWorkspace(true);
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
    if (authToken) void fetchSessionAndState(authToken);
  }, [authToken, fetchSessionAndState]);

  const fetchHealth = useCallback(async () => {
    try {
      const response = await fetch(apiUrl('/api/v1/health'));
      if (!response.ok) throw new Error(`Erreur santé API (${response.status})`);
      setHealthState((await response.json()) as HealthPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'État de la passerelle indisponible.');
    }
  }, []);

  const enterWorkspace = useCallback(
    (initialModule?: string) => {
      const sections: WorkspaceSection[] = [
        'dashboard',
        'hr',
        'sales',
        'rentals',
        'inventory',
        'projects',
        'finance',
        'bigdata',
        'documents',
        'entraide',
        'permissions',
        'architecture',
        'platform-admin',
      ];
      if (initialModule && sections.includes(initialModule as WorkspaceSection)) {
        setActiveSection(initialModule as WorkspaceSection);
      }
      if (!authToken || !erpState) {
        setAuthModalMode('login');
        setAuthModalOpen(true);
        return;
      }
      setShowWorkspace(true);
      void fetchHealth();
    },
    [authToken, erpState, fetchHealth]
  );

  const handleApiMutate = useCallback(
    async (
      url: string,
      method: 'POST' | 'PATCH' | 'DELETE',
      body: Record<string, unknown>
    ) => {
      if (!authToken) throw new Error('Session expirée. Veuillez vous reconnecter.');
      setError(null);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + authToken,
      };
      const response = await fetch(apiUrl(url), {
        method,
        headers,
        body: method === 'DELETE' ? undefined : JSON.stringify(body),
      });
      if (response.status === 401) {
        clearSessionState();
        throw new Error('Session expirée.');
      }
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        const message = payload.error || `Erreur API (${response.status})`;
        setError(message);
        throw new Error(message);
      }
      const payload = (await response.json()) as ErpStatePayload | { state?: ErpStatePayload };
      const nextState =
        payload && 'state' in payload && payload.state?.id
          ? payload.state
          : (payload as ErpStatePayload);
      if (nextState?.id) setErpState(nextState);
      else await fetchSessionAndState(authToken);
    },
    [authToken, clearSessionState, fetchSessionAndState]
  );

  const applyAuthenticatedSession = (payload: {
    token: string;
    memberId: string;
    state: ErpStatePayload;
  }) => {
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, payload.token);
    } catch {
      // The session remains active for this tab if storage is unavailable.
    }
    setAuthToken(payload.token);
    setRealMemberId(payload.memberId);
    setActiveMemberId(payload.memberId);
    setErpState(payload.state);
    setAuthError(null);
    setAuthNotice(null);
    setAuthModalOpen(false);
    setShowWorkspace(true);
    void fetchHealth();
  };

  const handleLogin = async (payload: { email: string; password: string }) => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      const response = await fetch(apiUrl('/api/v1/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const result = (await response.json().catch(() => ({}))) as { error?: string };
        setAuthError(result.error || 'Identifiants incorrects.');
        return;
      }
      applyAuthenticatedSession(
        (await response.json()) as { token: string; memberId: string; state: ErpStatePayload }
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Connexion impossible.');
    }
  };

  const handleCreateWorkspace = async (payload: {
    companyName: string;
    ownerName: string;
    ownerEmail: string;
    ownerPassword: string;
    structureType: StructureType;
    city: string;
    nif?: string;
    enabledModules: ErpModuleKey[];
    plan: PlatformPlanId;
  }) => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      const response = await fetch(apiUrl('/api/v1/organizations'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const result = (await response.json().catch(() => ({}))) as { error?: string };
        setAuthError(result.error || 'Création impossible.');
        return;
      }
      const result = (await response.json()) as { message?: string; paymentReference?: string };
      setAuthNotice(
        result.paymentReference
          ? `${result.message || 'Demande envoyée.'} Référence MVola : ${result.paymentReference}`
          : result.message || 'Votre demande a été envoyée pour validation.'
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Création impossible.');
    }
  };

  const handleLogout = async () => {
    const token = authToken;
    clearSessionState();
    if (token) {
      await fetch(apiUrl('/api/v1/auth/logout'), {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
      }).catch(() => undefined);
    }
  };

  const isAuthenticated = Boolean(authToken && erpState);
  const openAuth = (mode: 'login' | 'register') => {
    setAuthModalMode(mode);
    setAuthError(null);
    setAuthNotice(null);
    setAuthModalOpen(true);
  };
  const clearAuthMessages = useCallback(() => {
    setAuthError(null);
    setAuthNotice(null);
  }, []);

  return (
    <>
      <MhubIntroOverlay
        visible={showIntro}
        onComplete={() => setShowIntro(false)}
        subtitle="ERP complet · Entreprises · ONG · Associations"
      />
      {isAuthenticated && showWorkspace ? (
        <ErpWorkspace
          theme={theme}
          authToken={authToken || ''}
          onToggleTheme={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
          onExitErp={() => setShowWorkspace(false)}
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
          onRefresh={async () => {
            await Promise.all([fetchSessionAndState(), fetchHealth()]);
          }}
          onDismissError={() => setError(null)}
          onApiMutate={handleApiMutate}
        />
      ) : (
        <LandingPage
          theme={theme}
          isAuthenticated={isAuthenticated}
          onToggleTheme={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
          onEnterErp={enterWorkspace}
          onOpenOrgPortal={openAuth}
          onReplayIntro={() => setShowIntro(true)}
          onSelectPlan={(plan) => {
            setSelectedPlan(plan);
            openAuth('register');
          }}
        />
      )}
      <CompanyAuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        initialPlan={selectedPlan}
        authError={authError}
        authNotice={authNotice}
        onClearError={clearAuthMessages}
        onClose={() => setAuthModalOpen(false)}
        onLogin={handleLogin}
        onCreateWorkspace={handleCreateWorkspace}
      />
    </>
  );
}

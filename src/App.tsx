import { useCallback, useEffect, useState } from 'react';
import { MhubIntroOverlay } from '../frontend/src/components/BrandLogos';
import { LandingPage } from '../frontend/src/components/LandingPage';
import { CompanyAuthModal } from '../frontend/src/components/CompanyAuthModal';
import { ErpWorkspace, type WorkspaceSection } from '../frontend/src/components/ErpWorkspace';
import type {
  ErpStatePayload,
  HealthPayload,
  OrganizationDirectoryItem,
} from '../frontend/src/types/erp';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [showIntro, setShowIntro] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<'landing' | 'erp'>('landing');
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('dashboard');

  const [organizations, setOrganizations] = useState<OrganizationDirectoryItem[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<string>('org-madatech');
  const [activeMemberId, setActiveMemberId] = useState<string>('mem-1');
  const [portalOpen, setPortalOpen] = useState<boolean>(false);
  const [portalMode, setPortalMode] = useState<'login' | 'register'>('login');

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

  const fetchErpData = useCallback(
    async (orgOverride?: string) => {
      const targetOrgId = orgOverride || activeOrgId;
      setLoading(true);
      setError(null);
      try {
        const [orgsRes, stateRes, healthRes] = await Promise.all([
          fetch('/api/v1/organizations'),
          fetch(`/api/v1/erp/state?orgId=${encodeURIComponent(targetOrgId)}`, {
            headers: { 'x-organization-id': targetOrgId },
          }),
          fetch('/api/v1/health'),
        ]);

        if (orgsRes.ok) {
          const orgsJson = (await orgsRes.json()) as OrganizationDirectoryItem[];
          setOrganizations(orgsJson);
        }

        if (!stateRes.ok) {
          throw new Error(`Erreur serveur (${stateRes.status})`);
        }
        const stateJson = (await stateRes.json()) as ErpStatePayload;
        setErpState(stateJson);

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
    [activeOrgId]
  );

  useEffect(() => {
    void fetchErpData();
  }, [fetchErpData]);

  const handleApiMutate = useCallback(
    async (url: string, method: 'POST' | 'PATCH', body: Record<string, unknown>) => {
      setError(null);
      try {
        const res = await fetch(url, {
          method,
          headers: {
            'Content-Type': 'application/json',
            'x-organization-id': activeOrgId,
            'x-member-id': activeMemberId,
          },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errPayload.error || `Erreur API (${res.status})`);
        }
        await fetchErpData(activeOrgId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur lors de la mise à jour.');
      }
    },
    [activeOrgId, activeMemberId, fetchErpData]
  );

  const handleEnterErp = (initialModule?: string) => {
    if (
      initialModule === 'dashboard' ||
      initialModule === 'hr' ||
      initialModule === 'sales' ||
      initialModule === 'inventory' ||
      initialModule === 'projects' ||
      initialModule === 'finance' ||
      initialModule === 'bigdata' ||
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
    const moduleSectionMap: Partial<Record<WorkspaceSection, import('../frontend/src/types/erp').ErpModuleKey>> = {
      hr: 'hr',
      sales: 'sales',
      inventory: 'inventory',
      projects: 'projects',
      finance: 'finance',
      bigdata: 'bigdata',
    };
    const requiredMod = moduleSectionMap[activeSection];
    if (requiredMod && !erpState.enabledModules.includes(requiredMod)) {
      setActiveSection('dashboard');
    }
  }, [erpState, activeSection]);

  const handleOpenOrgPortal = (mode: 'login' | 'register') => {
    setPortalMode(mode);
    setPortalOpen(true);
  };

  const handleSelectWorkspace = async (orgId: string, memberId?: string) => {
    setActiveOrgId(orgId);
    const chosenOrg = organizations.find((o) => o.id === orgId);
    const nextMember = memberId || chosenOrg?.members[0]?.id || '';
    setActiveMemberId(nextMember);
    setActiveSection('dashboard');
    setPortalOpen(false);
    await fetchErpData(orgId);
    handleEnterErp('dashboard');
  };

  const handleCreateWorkspace = async (payload: {
    companyName: string;
    ownerName: string;
    ownerEmail: string;
    structureType: 'PME' | 'Grande entreprise' | 'Startup' | 'ONG' | 'Association' | 'Indépendant';
    city: string;
    nif?: string;
    enabledModules: import('../frontend/src/types/erp').ErpModuleKey[];
  }) => {
    const res = await fetch('/api/v1/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setError(err.error || 'Création impossible.');
      return;
    }
    const created = (await res.json()) as ErpStatePayload;
    setActiveOrgId(created.id);
    setActiveMemberId(created.members[0]?.id || '');
    setPortalOpen(false);
    await fetchErpData(created.id);
    handleEnterErp('dashboard');
  };

  const handleSelectPlan = (plan: 'gratuit' | 'pro' | 'premium') => {
    void handleApiMutate('/api/v1/organization/plan', 'PATCH', { plan });
  };

  return (
    <>
      <MhubIntroOverlay visible={showIntro} onComplete={() => setShowIntro(false)} />

      <CompanyAuthModal
        open={portalOpen}
        initialMode={portalMode}
        organizations={organizations}
        onClose={() => setPortalOpen(false)}
        onSelectWorkspace={(orgId, memberId) => void handleSelectWorkspace(orgId, memberId)}
        onCreateWorkspace={handleCreateWorkspace}
      />

      {viewMode === 'landing' ? (
        <LandingPage
          theme={theme}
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
          activeSection={activeSection}
          onChangeSection={setActiveSection}
          erpState={erpState}
          organizations={organizations}
          activeMemberId={activeMemberId}
          onChangeMemberId={setActiveMemberId}
          onOpenOrgPortal={handleOpenOrgPortal}
          healthState={healthState}
          loading={loading}
          error={error}
          onRefresh={() => fetchErpData(activeOrgId)}
          onApiMutate={handleApiMutate}
        />
      )}
    </>
  );
}

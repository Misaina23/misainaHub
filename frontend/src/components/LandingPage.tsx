import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Container,
  Database,
  Moon,
  Play,
  Search,
  Server,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { DevMisainaLogo, MhubLogo } from './BrandLogos';
import {
  BUSINESS_DOMAINS,
  COMPARISON_ROWS,
  FAQ_ITEMS,
  PRICING_PLANS,
  TARGET_PROFILES,
} from '../data/domains';
import { calculateMadagascarPayrollClient, formatMga } from '../utils/madagascarTax';

interface LandingPageProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onEnterErp: (initialModule?: string) => void;
  onOpenOrgPortal: (mode: 'login' | 'register') => void;
  onReplayIntro: () => void;
  onSelectPlan: (plan: 'gratuit' | 'pro' | 'premium') => void;
}

type PreviewTab = 'dashboard' | 'payroll' | 'mobile_money' | 'docker';

export const LandingPage: React.FC<LandingPageProps> = ({
  theme,
  onToggleTheme,
  onEnterErp,
  onOpenOrgPortal,
  onReplayIntro,
  onSelectPlan,
}) => {
  const [previewTab, setPreviewTab] = useState<PreviewTab>('dashboard');
  const [simGross, setSimGross] = useState<number>(1_850_000);
  const [simDeps, setSimDeps] = useState<number>(2);
  const [domainSearch, setDomainSearch] = useState<string>('');
  const [selectedDomainId, setSelectedDomainId] = useState<string>(BUSINESS_DOMAINS[0].id);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [teamImgFailed, setTeamImgFailed] = useState(false);

  const simResult = useMemo(
    () => calculateMadagascarPayrollClient(simGross, simDeps),
    [simGross, simDeps]
  );

  const filteredDomains = useMemo(() => {
    const q = domainSearch.trim().toLowerCase();
    if (!q) return BUSINESS_DOMAINS;
    return BUSINESS_DOMAINS.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.summary.toLowerCase().includes(q) ||
        d.modules.some((m) => m.toLowerCase().includes(q))
    );
  }, [domainSearch]);

  const activeDomain =
    BUSINESS_DOMAINS.find((d) => d.id === selectedDomainId) || BUSINESS_DOMAINS[0];

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#fffcf1] dark:bg-[#140e0a] text-[#24180f] dark:text-[#f6f2e7]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#e9e2d4] dark:border-white/10 bg-[#fffcf1]/90 dark:bg-[#140e0a]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Brand wordmark */}
          <a
            href="#top"
            className="rounded-md focus-visible:outline-2 focus-visible:outline-[#c2400c] whitespace-nowrap shrink-0"
            aria-label="MisainaHUB, accueil"
          >
            <MhubLogo size={32} />
          </a>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#706052] dark:text-[#ada393]">
            <a
              href="#fonctionnalites"
              className="hover:text-[#24180f] dark:hover:text-[#f6f2e7] transition-colors whitespace-nowrap shrink-0"
            >
              Fonctionnalités
            </a>
            <a
              href="#domaines"
              className="hover:text-[#24180f] dark:hover:text-[#f6f2e7] transition-colors whitespace-nowrap shrink-0"
            >
              12 Domaines
            </a>
            <a
              href="#simulateur"
              className="hover:text-[#24180f] dark:hover:text-[#f6f2e7] transition-colors whitespace-nowrap shrink-0"
            >
              Simulateur Paie
            </a>
            <a
              href="#architecture"
              className="hover:text-[#24180f] dark:hover:text-[#f6f2e7] transition-colors whitespace-nowrap shrink-0"
            >
              Architecture
            </a>
            <a
              href="#tarifs"
              className="hover:text-[#24180f] dark:hover:text-[#f6f2e7] transition-colors whitespace-nowrap shrink-0"
            >
              Tarifs
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onOpenOrgPortal('login')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs sm:text-sm font-semibold text-[#fefcf4] dark:text-[#1a0b05] hover:bg-[#a63509] dark:hover:bg-[#f48241] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Accéder à l’ERP
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="mh-aurora relative border-b border-[#e9e2d4] dark:border-white/10">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-12 pb-14 lg:pt-16 lg:pb-16">
            {/* Utility toolbar below header: Theme + Intro Replay */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-8 text-xs text-[#706052] dark:text-[#ada393]">
              <div className="flex flex-wrap items-center gap-2">
                <span>Madagascar · Ariary (MGA)</span>
                <span aria-hidden="true">·</span>
                <span>CNaPS, OSTIE, FMFP &amp; IRSA conformes</span>
                <span aria-hidden="true">·</span>
                <span>Développé par DevMisaina</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onReplayIntro}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#e9e2d4] dark:border-white/15 bg-white/70 dark:bg-[#1e1712] px-2.5 py-1.5 font-medium text-[#24180f] dark:text-[#f6f2e7] hover:border-[#c2400c] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5 text-[#c2400c] dark:text-[#ef6c22]" />
                  Rejouer l’animation MHUB
                </button>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label="Basculer le thème clair ou sombre"
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#e9e2d4] dark:border-white/15 bg-white/70 dark:bg-[#1e1712] px-2.5 py-1.5 font-medium text-[#24180f] dark:text-[#f6f2e7] hover:border-[#c2400c] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  {theme === 'dark' ? 'Clair' : 'Sombre'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              {/* Left Proposition */}
              <div className="lg:col-span-6 flex flex-col justify-between gap-6">
                <div className="space-y-5">
                  <p className="text-sm font-medium text-[#124c2a] dark:text-[#4da46b]">
                    RH, ventes, achats, finance et pilotage réunis
                  </p>
                  <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-[#24180f] dark:text-[#f6f2e7] leading-[1.08] [text-wrap:balance]">
                    Pilotez toute votre entreprise depuis{' '}
                    <span className="text-[#c2400c] dark:text-[#ef6c22]">une seule plateforme</span>.
                  </h1>
                  <p className="text-base sm:text-lg text-[#706052] dark:text-[#ada393] leading-relaxed max-w-xl">
                    MisainaHUB centralise vos équipes, bulletins de paie IRSA, facturation en Ariary,
                    encaissements Mobile Money, stocks multi-entrepôts et projets Kanban sur une
                    architecture microservices PostgreSQL &amp; Docker.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenOrgPortal('login')}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-6 py-3 text-sm font-semibold text-[#fefcf4] dark:text-[#1a0b05] hover:bg-[#a63509] dark:hover:bg-[#f48241] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Accéder à mon espace
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenOrgPortal('register')}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-5 py-3 text-sm font-semibold text-[#24180f] dark:text-[#f6f2e7] hover:bg-[#f6f2e7] dark:hover:bg-[#2a221d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Créer un compte pour mon entreprise
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#706052] dark:text-[#ada393]">
                    <span>Essai Premium 7 jours offerts</span>
                    <span aria-hidden="true">·</span>
                    <span>MVola, Orange &amp; Airtel Money</span>
                    <span aria-hidden="true">·</span>
                    <span>Sans carte bancaire</span>
                  </div>
                </div>
              </div>

              {/* Right Interactive ERP Live Preview */}
              <div className="lg:col-span-6 flex flex-col rounded-xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] px-4 py-3">
                  <span className="font-mono text-xs font-medium text-[#706052] dark:text-[#ada393]">
                    MadaTech Distribution SARL · Aperçu interactif
                  </span>
                  <div className="flex items-center gap-1 rounded-lg bg-[#f6f2e7] dark:bg-[#2a221d] p-1">
                    {(
                      [
                        { id: 'dashboard', label: 'Pilotage' },
                        { id: 'payroll', label: 'Paie IRSA' },
                        { id: 'mobile_money', label: 'Mobile Money' },
                        { id: 'docker', label: 'Docker' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setPreviewTab(t.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          previewTab === t.id
                            ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7]'
                            : 'text-[#706052] dark:text-[#ada393] hover:text-[#24180f] dark:hover:text-[#f6f2e7]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-5">
                  {previewTab === 'dashboard' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-3 gap-3">
                        <div className="rounded-lg bg-[#fffcf1] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/10 p-3">
                          <div className="text-xs text-[#706052] dark:text-[#ada393]">Effectif actif</div>
                          <div className="mt-1 font-mono text-xl font-semibold tabular-nums">248</div>
                        </div>
                        <div className="rounded-lg bg-[#fffcf1] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/10 p-3">
                          <div className="text-xs text-[#706052] dark:text-[#ada393]">Ventes / mois</div>
                          <div className="mt-1 font-mono text-xl font-semibold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                            +18,4 %
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#fffcf1] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/10 p-3">
                          <div className="text-xs text-[#706052] dark:text-[#ada393]">Trésorerie</div>
                          <div className="mt-1 font-mono text-xl font-semibold tabular-nums">14,8 M Ar</div>
                        </div>
                      </div>

                      <div className="relative h-44 rounded-lg overflow-hidden border border-[#e9e2d4] dark:border-white/10">
                        {!heroImgFailed ? (
                          <img
                            src="/src/assets/images/misainahub_workspace_hero_1796133449843.jpg"
                            alt="Équipe utilisant MisainaHUB ERP dans des bureaux à Antananarivo"
                            referrerPolicy="no-referrer"
                            onError={() => setHeroImgFailed(true)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-[#f6f2e7] dark:bg-[#2a221d] flex items-center justify-center text-sm text-[#706052]">
                            Espace de travail MisainaHUB Antananarivo
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex items-end p-4">
                          <div className="text-white text-xs sm:text-sm flex flex-wrap items-center justify-between w-full gap-2">
                            <span className="font-medium">
                              Antananarivo · Tamatave · Antsirabe synchronisés
                            </span>
                            <button
                              type="button"
                              onClick={() => onEnterErp('dashboard')}
                              className="underline underline-offset-4 font-semibold hover:text-[#ef6c22] cursor-pointer"
                            >
                              Ouvrir le cockpit
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === 'payroll' && (
                    <div className="space-y-3 text-sm">
                      <div className="flex items-center justify-between border-b border-[#e9e2d4] dark:border-white/10 pb-2">
                        <span className="font-semibold">Bulletin type — Responsable Commercial</span>
                        <span className="font-mono text-xs text-[#706052] dark:text-[#ada393]">
                          Décembre 2026
                        </span>
                      </div>
                      <div className="space-y-2 font-mono text-xs">
                        <div className="flex justify-between">
                          <span>Salaire Brut</span>
                          <span className="tabular-nums font-semibold">1 850 000 Ar</span>
                        </div>
                        <div className="flex justify-between text-[#706052] dark:text-[#ada393]">
                          <span>CNaPS Salarié (1%)</span>
                          <span className="tabular-nums">- 18 500 Ar</span>
                        </div>
                        <div className="flex justify-between text-[#706052] dark:text-[#ada393]">
                          <span>OSTIE Salarié (1%)</span>
                          <span className="tabular-nums">- 18 500 Ar</span>
                        </div>
                        <div className="flex justify-between text-[#706052] dark:text-[#ada393]">
                          <span>IRSA (3 personnes à charge)</span>
                          <span className="tabular-nums">- 256 600 Ar</span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-[#e9e2d4] dark:border-white/10 text-sm font-bold text-[#124c2a] dark:text-[#4da46b]">
                          <span>Net à payer</span>
                          <span className="tabular-nums">1 556 400 Ar</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEnterErp('hr')}
                        className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 py-2 text-xs font-semibold hover:bg-[#f6f2e7] dark:hover:bg-[#2a221d] transition-colors cursor-pointer"
                      >
                        Gérer la paie dans l’ERP →
                      </button>
                    </div>
                  )}

                  {previewTab === 'mobile_money' && (
                    <div className="space-y-3 text-xs">
                      <div className="font-semibold text-sm">Derniers encaissements rapprochés</div>
                      <div className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                        <div className="py-2.5 flex items-center justify-between">
                          <div>
                            <div className="font-medium text-[#24180f] dark:text-[#f6f2e7]">
                              Groupe Filatex Tana
                            </div>
                            <div className="text-[#706052] dark:text-[#ada393]">
                              MVola · Réf MV-9823410
                            </div>
                          </div>
                          <span className="font-mono font-semibold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                            + 5 400 000 Ar
                          </span>
                        </div>
                        <div className="py-2.5 flex items-center justify-between">
                          <div>
                            <div className="font-medium text-[#24180f] dark:text-[#f6f2e7]">
                              Boulangerie Tsara Ivandry
                            </div>
                            <div className="text-[#706052] dark:text-[#ada393]">
                              Orange Money · Réf OM-4419082
                            </div>
                          </div>
                          <span className="font-mono font-semibold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                            + 1 500 000 Ar
                          </span>
                        </div>
                        <div className="py-2.5 flex items-center justify-between">
                          <div>
                            <div className="font-medium text-[#24180f] dark:text-[#f6f2e7]">
                              Coopérative Vakinankaratra
                            </div>
                            <div className="text-[#706052] dark:text-[#ada393]">
                              Airtel Money · En relance
                            </div>
                          </div>
                          <span className="font-mono font-semibold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
                            1 068 000 Ar
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === 'docker' && (
                    <div className="space-y-3 text-xs font-mono">
                      <div className="text-[#706052] dark:text-[#ada393] font-sans text-sm font-semibold">
                        Topologie Conteneurs &amp; PostgreSQL 16
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          ['postgres:16-alpine', '5432'],
                          ['api-gateway', '3000'],
                          ['auth-service', '4001'],
                          ['hr-payroll-service', '4002'],
                          ['sales-crm-service', '4003'],
                          ['inventory-service', '4004'],
                        ].map(([name, port]) => (
                          <div
                            key={name}
                            className="flex items-center justify-between rounded-md border border-[#e9e2d4] dark:border-white/10 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 py-2"
                          >
                            <span className="truncate">{name}</span>
                            <span className="text-[#124c2a] dark:text-[#4da46b]">:{port}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Full-width 4-Column KPI Strip */}
            <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-[#e9e2d4] dark:border-white/10 pt-8">
              <div>
                <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">12</div>
                <div className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
                  Domaines métier couverts
                </div>
              </div>
              <div>
                <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">135+</div>
                <div className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
                  Modules intégrés sur une base unique
                </div>
              </div>
              <div>
                <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">7 jours</div>
                <div className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
                  De formule Premium offerts
                </div>
              </div>
              <div>
                <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums text-[#c2400c] dark:text-[#ef6c22]">
                  0 Ar
                </div>
                <div className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
                  Pour démarrer sans carte bancaire
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Value Propositions + Target Audiences */}
        <section id="fonctionnalites" className="py-16 border-b border-[#e9e2d4] dark:border-white/10">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-sm font-semibold text-[#c2400c] dark:text-[#ef6c22]">
                Tout ce qu’il faut, au même endroit
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance]">
                Une base unique, des modules cohérents, une expérience homogène.
              </h2>
              <p className="text-sm sm:text-base text-[#706052] dark:text-[#ada393]">
                Activez uniquement les modules dont vous avez besoin aujourd’hui et étendez votre ERP à
                mesure que votre structure grandit à Madagascar.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {TARGET_PROFILES.map((profile) => (
                <div
                  key={profile.title}
                  className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-6 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <h3 className="font-display text-lg font-bold">{profile.title}</h3>
                    <p className="text-sm text-[#706052] dark:text-[#ada393] leading-relaxed">
                      {profile.description}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-[#e9e2d4] dark:border-white/10 text-xs font-medium text-[#124c2a] dark:text-[#4da46b]">
                    {profile.scope}
                  </div>
                </div>
              ))}
              <div className="rounded-xl border border-[#c2400c]/30 dark:border-[#ef6c22]/40 bg-[#ffecde]/40 dark:bg-[#422518]/40 p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <h3 className="font-display text-lg font-bold">Prêt à tester en conditions réelles ?</h3>
                  <p className="text-sm text-[#706052] dark:text-[#ada393] leading-relaxed">
                    Accédez immédiatement au bac à sable MisainaHUB pré-rempli avec des données
                    malgaches en Ariary et testez chaque module.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterErp('dashboard')}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2.5 text-sm font-semibold text-[#fefcf4] dark:text-[#1a0b05] hover:bg-[#a63509] transition-colors cursor-pointer"
                >
                  Lancer l’espace ERP
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Live Madagascar Payroll Simulator */}
        <section id="simulateur" className="py-16 border-b border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8]/60 dark:bg-[#18120e]/60">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5 space-y-5">
                <p className="text-sm font-semibold text-[#124c2a] dark:text-[#4da46b]">
                  Conçu pour Madagascar
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance]">
                  Calculez CNaPS, OSTIE, FMFP et IRSA en temps réel.
                </h2>
                <p className="text-sm sm:text-base text-[#706052] dark:text-[#ada393] leading-relaxed">
                  Les règles fiscales et sociales malgaches sont intégrées au cœur du microservice de paie :
                  plafond CNaPS, cotisations santé OSTIE, formation professionnelle FMFP et tranches
                  progressives IRSA.
                </p>

                <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4">
                  <div>
                    <div className="flex justify-between text-sm font-medium mb-2">
                      <label htmlFor="sim-gross">Salaire brut mensuel (MGA)</label>
                      <span className="font-mono font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
                        {formatMga(simGross)}
                      </span>
                    </div>
                    <input
                      id="sim-gross"
                      type="range"
                      min={300000}
                      max={6000000}
                      step={50000}
                      value={simGross}
                      onChange={(e) => setSimGross(Number(e.target.value))}
                      className="w-full accent-[#c2400c]"
                    />
                    <div className="mt-2 flex gap-2">
                      {[450_000, 1_200_000, 2_500_000, 4_000_000].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setSimGross(preset)}
                          className="rounded-md border border-[#e9e2d4] dark:border-white/15 px-2.5 py-1 text-xs font-mono hover:border-[#c2400c] transition-colors cursor-pointer"
                        >
                          {(preset / 1000).toLocaleString('fr-FR')}k
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-sm font-medium mb-2">
                      <label htmlFor="sim-deps">Personnes à charge (2 000 Ar / pers.)</label>
                      <span className="font-mono font-semibold tabular-nums">{simDeps}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {[0, 1, 2, 3, 4, 5].map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setSimDeps(count)}
                          className={`px-3 py-1.5 rounded-md text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                            simDeps === count
                              ? 'bg-[#24180f] text-[#fffcf1] dark:bg-[#f6f2e7] dark:text-[#140e0a] border-transparent'
                              : 'border-[#e9e2d4] dark:border-white/15 hover:border-[#c2400c]'
                          }`}
                        >
                          {count}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e9e2d4] dark:border-white/10 pb-4">
                  <div>
                    <div className="text-xs text-[#706052] dark:text-[#ada393]">Salaire net à payer</div>
                    <div className="font-mono text-2xl sm:text-3xl font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                      {formatMga(simResult.netPayableMga)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-[#706052] dark:text-[#ada393]">Coût total employeur</div>
                    <div className="font-mono text-lg font-semibold tabular-nums">
                      {formatMga(simResult.totalEmployerCostMga)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
                  <div className="rounded-lg bg-[#fffcf1] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/10 p-4 space-y-2">
                    <div className="font-sans font-semibold text-sm mb-2">Retenues salariales</div>
                    <div className="flex justify-between">
                      <span>CNaPS (1% plafonné)</span>
                      <span className="tabular-nums">{formatMga(simResult.cnapsEmployeeMga)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>OSTIE Santé (1%)</span>
                      <span className="tabular-nums">{formatMga(simResult.ostieEmployeeMga)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Base imposable IRSA</span>
                      <span className="tabular-nums">{formatMga(simResult.taxableBaseMga)}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-[#c2400c] dark:text-[#ef6c22]">
                      <span>IRSA net retenu</span>
                      <span className="tabular-nums">{formatMga(simResult.irsaNetMga)}</span>
                    </div>
                  </div>

                  <div className="rounded-lg bg-[#fffcf1] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/10 p-4 space-y-2">
                    <div className="font-sans font-semibold text-sm mb-2">Cotisations patronales</div>
                    <div className="flex justify-between">
                      <span>CNaPS Employeur (13%)</span>
                      <span className="tabular-nums">{formatMga(simResult.cnapsEmployerMga)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>OSTIE Employeur (5%)</span>
                      <span className="tabular-nums">{formatMga(simResult.ostieEmployerMga)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>FMFP Formation (1%)</span>
                      <span className="tabular-nums">{formatMga(simResult.fmfpEmployerMga)}</span>
                    </div>
                    <div className="flex justify-between font-semibold">
                      <span>Réduction charges fam.</span>
                      <span className="tabular-nums">- {formatMga(simResult.dependentsReductionMga)}</span>
                    </div>
                  </div>
                </div>

                {/* IRSA Progressive Brackets */}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[#e9e2d4] dark:border-white/10 text-[#706052] dark:text-[#ada393]">
                        <th className="py-2 font-medium">Tranche IRSA</th>
                        <th className="py-2 font-medium text-right">Taux</th>
                        <th className="py-2 font-medium text-right">Fraction</th>
                        <th className="py-2 font-medium text-right">Impôt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e9e2d4] dark:divide-white/10 font-mono">
                      {simResult.brackets.map((b) => (
                        <tr key={b.label}>
                          <td className="py-1.5 font-sans">{b.label}</td>
                          <td className="py-1.5 text-right tabular-nums">{b.ratePercent} %</td>
                          <td className="py-1.5 text-right tabular-nums">{formatMga(b.taxableSliceMga)}</td>
                          <td className="py-1.5 text-right tabular-nums font-medium">{formatMga(b.taxMga)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 12 Business Domains Explorer */}
        <section id="domaines" className="py-16 border-b border-[#e9e2d4] dark:border-white/10">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <p className="text-sm font-semibold text-[#c2400c] dark:text-[#ef6c22]">
                  Des services pour chaque métier
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                  12 domaines couvrant de l’embauche à la clôture comptable.
                </h2>
              </div>
              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#706052]" />
                <input
                  type="search"
                  value={domainSearch}
                  onChange={(e) => setDomainSearch(e.target.value)}
                  placeholder="Rechercher un module (IRSA, MVola...)"
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] pl-9 pr-3 py-2 text-sm focus:outline-2 focus:outline-[#c2400c]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredDomains.map((domain) => {
                const isSelected = domain.id === activeDomain.id;
                return (
                  <button
                    key={domain.id}
                    type="button"
                    onClick={() => setSelectedDomainId(domain.id)}
                    className={`text-left rounded-xl border p-5 transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                      isSelected
                        ? 'border-[#c2400c] dark:border-[#ef6c22] bg-white dark:bg-[#1e1712]'
                        : 'border-[#e9e2d4] dark:border-white/10 bg-white/70 dark:bg-[#1e1712]/70 hover:border-[#c2400c]/50'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-[#706052] dark:text-[#ada393]">
                        <span className="font-mono font-semibold">{domain.number}.</span>
                        <span className="font-mono">{domain.moduleCount} modules</span>
                      </div>
                      <h3 className="font-display text-base font-bold">{domain.name}</h3>
                      <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393] leading-relaxed">
                        {domain.summary}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-[#e9e2d4] dark:border-white/10 font-mono text-[11px] text-[#124c2a] dark:text-[#4da46b]">
                      Service : {domain.microservice}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Domain Detail Strip */}
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <div className="text-xs font-mono text-[#706052] dark:text-[#ada393]">
                  Domaine {activeDomain.number} · {activeDomain.moduleCount} modules · {activeDomain.microservice}
                </div>
                <h3 className="font-display text-xl font-bold">{activeDomain.name}</h3>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-[#24180f] dark:text-[#f6f2e7]">
                  {activeDomain.modules.map((mod) => (
                    <span key={mod} className="inline-flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-[#124c2a] dark:text-[#4da46b]" />
                      {mod}
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onEnterErp('dashboard')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#24180f] dark:bg-[#f6f2e7] px-5 py-2.5 text-sm font-semibold text-[#fffcf1] dark:text-[#140e0a] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tester ce domaine dans l’ERP
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* Sans outil vs Avec MisainaHUB */}
        <section className="py-16 border-b border-[#e9e2d4] dark:border-white/10">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                Ce qui change concrètement avec MisainaHUB
              </h2>
              <p className="text-sm sm:text-base text-[#706052] dark:text-[#ada393]">
                Moins de ressaisie, moins d’erreurs de paie ou de TVA, plus de visibilité sur votre trésorerie.
              </p>
            </div>

            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] overflow-hidden">
              <div className="grid grid-cols-1 md:grid-cols-2 border-b border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] text-sm font-bold">
                <div className="px-5 py-3.5 text-[#706052] dark:text-[#ada393]">Sans outil intégré</div>
                <div className="px-5 py-3.5 text-[#124c2a] dark:text-[#4da46b]">Avec MisainaHUB</div>
              </div>
              <div className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                {COMPARISON_ROWS.map((row) => (
                  <div key={row.without} className="grid grid-cols-1 md:grid-cols-2 text-sm">
                    <div className="px-5 py-3.5 flex items-start gap-2.5 text-[#706052] dark:text-[#ada393]">
                      <X className="w-4 h-4 mt-0.5 shrink-0 text-[#c6001e]" />
                      <span>{row.without}</span>
                    </div>
                    <div className="px-5 py-3.5 flex items-start gap-2.5 font-medium">
                      <Check className="w-4 h-4 mt-0.5 shrink-0 text-[#124c2a] dark:text-[#4da46b]" />
                      <span>{row.withMhub}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Architecture Microservices PostgreSQL + Docker */}
        <section id="architecture" className="py-16 border-b border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8]/60 dark:bg-[#18120e]/60">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-4">
                <p className="text-sm font-semibold text-[#c2400c] dark:text-[#ef6c22]">
                  Ingénierie DevMisaina (DM)
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance]">
                  Architecture microservices robuste sous PostgreSQL 16 et Docker.
                </h2>
                <p className="text-sm sm:text-base text-[#706052] dark:text-[#ada393] leading-relaxed">
                  Contrairement aux progiciels monolithiques difficiles à faire évoluer, MisainaHUB
                  sépare frontend, passerelle API, services métier et schémas PostgreSQL dans des
                  conteneurs Docker isolés et prêts pour la production.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-sm">
                  <div className="flex items-start gap-3 rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-3.5">
                    <Database className="w-5 h-5 text-[#c2400c] dark:text-[#ef6c22] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">PostgreSQL 16 Multi-Schémas</div>
                      <div className="text-xs text-[#706052] dark:text-[#ada393]">
                        auth_svc, hr_svc, sales_svc, inventory_svc, finance_svc
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-3.5">
                    <Container className="w-5 h-5 text-[#124c2a] dark:text-[#4da46b] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">Docker Compose Orchestré</div>
                      <div className="text-xs text-[#706052] dark:text-[#ada393]">
                        Nginx frontend + Gateway + 5 microservices + Redis
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-3.5">
                    <ShieldCheck className="w-5 h-5 text-[#c2400c] dark:text-[#ef6c22] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">RBAC &amp; Journal d’audit</div>
                      <div className="text-xs text-[#706052] dark:text-[#ada393]">
                        Principe du moindre privilège par ressource et action
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-3.5">
                    <Server className="w-5 h-5 text-[#124c2a] dark:text-[#4da46b] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">Déploiement souverain</div>
                      <div className="text-xs text-[#706052] dark:text-[#ada393]">
                        Cloud public ou serveur local sur site d’entreprise
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 space-y-4">
                <div className="rounded-xl overflow-hidden border border-[#e9e2d4] dark:border-white/10 aspect-[4/3]">
                  {!teamImgFailed ? (
                    <img
                      src="/src/assets/images/misainahub_team_collab_1796133450854.jpg"
                      alt="Équipe d'ingénierie et de finance malgache travaillant sur MisainaHUB"
                      referrerPolicy="no-referrer"
                      onError={() => setTeamImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-[#f6f2e7] dark:bg-[#2a221d] flex items-center justify-center text-sm text-[#706052]">
                      Équipe DevMisaina &amp; Finance
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="tarifs" className="py-16 border-b border-[#e9e2d4] dark:border-white/10">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <p className="text-sm font-semibold text-[#124c2a] dark:text-[#4da46b]">
                  7 jours Premium offerts à l’inscription
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                  Des formules simples en Ariary, sans engagement.
                </h2>
                <p className="text-sm text-[#706052] dark:text-[#ada393]">
                  Paiement par MVola, Orange Money, Airtel Money, virement bancaire ou espèces.
                </p>
              </div>

              <div className="inline-flex items-center gap-1 rounded-lg bg-[#f6f2e7] dark:bg-[#2a221d] p-1 self-start">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    billingCycle === 'monthly'
                      ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7]'
                      : 'text-[#706052] dark:text-[#ada393]'
                  }`}
                >
                  Mensuel
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    billingCycle === 'annual'
                      ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7]'
                      : 'text-[#706052] dark:text-[#ada393]'
                  }`}
                >
                  Annuel (-20%)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
              {PRICING_PLANS.map((plan) => {
                const price = billingCycle === 'monthly' ? plan.monthlyMga : plan.annualMga;
                return (
                  <div
                    key={plan.id}
                    className={`rounded-xl border p-6 flex flex-col justify-between gap-6 ${
                      plan.highlighted
                        ? 'border-[#c2400c] dark:border-[#ef6c22] bg-white dark:bg-[#1e1712]'
                        : 'border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712]'
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-xl font-bold">{plan.name}</h3>
                        <span className="text-xs font-medium text-[#706052] dark:text-[#ada393]">
                          {plan.limitLabel}
                        </span>
                      </div>
                      <p className="text-sm text-[#706052] dark:text-[#ada393]">{plan.audience}</p>
                      <div className="pt-2">
                        <span className="font-display text-3xl font-extrabold tabular-nums">
                          {formatMga(price)}
                        </span>
                        <span className="text-xs text-[#706052] dark:text-[#ada393]"> / mois</span>
                      </div>
                      <ul className="space-y-2.5 pt-3 border-t border-[#e9e2d4] dark:border-white/10 text-sm">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check className="w-4 h-4 mt-0.5 shrink-0 text-[#124c2a] dark:text-[#4da46b]" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onSelectPlan(plan.id);
                        onEnterErp('dashboard');
                      }}
                      className={`w-full rounded-lg py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                        plan.highlighted
                          ? 'bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] hover:bg-[#a63509]'
                          : 'border border-[#e9e2d4] dark:border-white/15 hover:bg-[#f6f2e7] dark:hover:bg-[#2a221d]'
                      }`}
                    >
                      {plan.cta}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="py-16 border-b border-[#e9e2d4] dark:border-white/10">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 space-y-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-center">
              Questions fréquentes sur MisainaHUB
            </h2>
            <div className="divide-y divide-[#e9e2d4] dark:divide-white/10 border-y border-[#e9e2d4] dark:border-white/10">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full py-4 flex items-center justify-between gap-4 text-left font-medium text-sm sm:text-base cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-4 text-sm text-[#706052] dark:text-[#ada393] leading-relaxed">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer with DevMisaina DM Animated Logo */}
      <footer className="bg-[#fcf7e8] dark:bg-[#0f0a07] py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-3">
            <MhubLogo size={30} />
            <p className="text-xs text-[#706052] dark:text-[#ada393] max-w-sm">
              Plateforme ERP tout-en-un pour les entreprises de Madagascar : paie conforme, RH, ventes,
              achats, comptabilité et microservices Docker.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-[#706052] dark:text-[#ada393]">
            <a href="#fonctionnalites" className="hover:text-[#24180f] dark:hover:text-[#f6f2e7]">
              Fonctionnalités
            </a>
            <a href="#domaines" className="hover:text-[#24180f] dark:hover:text-[#f6f2e7]">
              12 Domaines
            </a>
            <a href="#architecture" className="hover:text-[#24180f] dark:hover:text-[#f6f2e7]">
              Architecture Docker
            </a>
            <button
              type="button"
              onClick={() => onEnterErp('architecture')}
              className="hover:text-[#24180f] dark:hover:text-[#f6f2e7] cursor-pointer"
            >
              Microservices
            </button>
          </div>

          <div className="flex flex-col items-start md:items-end gap-2">
            <DevMisainaLogo size={32} />
            <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
              © 2026 MisainaHUB · Développé par DevMisaina
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Eye, EyeOff, Lock, Mail, ShieldCheck, X } from 'lucide-react';
import { DevMisainaLogo, MhubLogo } from './BrandLogos';
import {
  DEFAULT_MODULES_FOR_STRUCTURE,
  SELECTABLE_ERP_MODULES,
  type StructureType,
} from '../data/modules';
import type { ErpModuleKey } from '../types/erp';
import {
  getPlatformPlan,
  isModuleAvailableForPlan,
  PLATFORM_PLANS,
  type PlatformPlanId,
} from '../../../shared/platformPlans.ts';
import { formatMga } from '../utils/madagascarTax';

interface CompanyAuthModalProps {
  open: boolean;
  initialMode: 'login' | 'register';
  initialPlan: PlatformPlanId;
  authError?: string | null;
  authNotice?: string | null;
  onClearError?: () => void;
  onClose: () => void;
  onLogin: (payload: { email: string; password: string }) => Promise<void>;
  onCreateWorkspace: (payload: {
    companyName: string;
    ownerName: string;
    ownerEmail: string;
    ownerPassword: string;
    structureType: StructureType;
    city: string;
    nif?: string;
    enabledModules: ErpModuleKey[];
    plan: PlatformPlanId;
  }) => Promise<void>;
}

const STRUCTURE_TYPES: StructureType[] = [
  'PME',
  'Grande entreprise',
  'Startup',
  'Établissement public',
  'Indépendant',
  'ONG',
  'Association',
];

export const CompanyAuthModal: React.FC<CompanyAuthModalProps> = ({
  open,
  initialMode,
  initialPlan,
  authError,
  authNotice,
  onClearError,
  onClose,
  onLogin,
  onCreateWorkspace,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [submitting, setSubmitting] = useState(false);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Registration form fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [structureType, setStructureType] = useState<StructureType>('PME');
  const [city, setCity] = useState('Antananarivo');
  const [nif, setNif] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<PlatformPlanId>(initialPlan);
  const [email, setEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [selectedModules, setSelectedModules] = useState<ErpModuleKey[]>(
    DEFAULT_MODULES_FOR_STRUCTURE.PME
  );

  useEffect(() => {
    setMode(initialMode);
    setSelectedPlan(initialPlan);
    setSelectedModules((current) =>
      current.filter((moduleKey) => isModuleAvailableForPlan(initialPlan, moduleKey))
    );
    onClearError?.();
  }, [initialMode, initialPlan, open, onClearError]);

  if (!open) return null;

  const handleModeSwitch = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    onClearError?.();
  };

  const handleStructureChange = (nextType: StructureType) => {
    setStructureType(nextType);
    setSelectedModules(
      DEFAULT_MODULES_FOR_STRUCTURE[nextType].filter((moduleKey) =>
        isModuleAvailableForPlan(selectedPlan, moduleKey)
      )
    );
  };

  const handlePlanChange = (nextPlan: PlatformPlanId) => {
    setSelectedPlan(nextPlan);
    setSelectedModules((current) =>
      current.filter((moduleKey) => isModuleAvailableForPlan(nextPlan, moduleKey))
    );
  };

  const toggleModule = (key: ErpModuleKey) => {
    if (!isModuleAvailableForPlan(selectedPlan, key)) return;
    setSelectedModules((prev) =>
      prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key]
    );
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim() || !loginPassword) return;
    setSubmitting(true);
    try {
      await onLogin({
        email: loginEmail.trim(),
        password: loginPassword,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !companyName.trim() ||
      !firstName.trim() ||
      !email.trim() ||
      ownerPassword.length < 6
    ) return;
    setSubmitting(true);
    try {
      await onCreateWorkspace({
        companyName: companyName.trim(),
        ownerName: `${firstName.trim()} ${lastName.trim()}`.trim(),
        ownerEmail: email.trim(),
        ownerPassword,
        structureType,
        city: city.trim() || 'Antananarivo',
        nif: nif.trim(),
        enabledModules: selectedModules,
        plan: selectedPlan,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Connexion et inscription MisainaHUB"
    >
      <div className="w-full max-w-5xl rounded-2xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] overflow-hidden grid grid-cols-1 lg:grid-cols-12 my-auto">
        {/* Left Brand Panel */}
        <div className="lg:col-span-5 bg-[#fcf7e8] dark:bg-[#1e1712] border-b lg:border-b-0 lg:border-r border-[#e9e2d4] dark:border-white/10 p-6 sm:p-8 flex flex-col justify-between gap-8">
          <div className="space-y-6">
            <MhubLogo size={38} />
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#24180f] dark:text-[#f6f2e7]">
                {mode === 'login'
                  ? 'Connectez-vous à votre espace privé.'
                  : 'Créez votre ERP sur mesure.'}
              </h2>
              <p className="text-sm text-[#706052] dark:text-[#ada393] leading-relaxed">
                Chaque organisation dispose d’un espace isolé. Aucune donnée d’entreprise n’est
                accessible sans authentification.
              </p>
            </div>

            <ul className="space-y-3 text-xs sm:text-sm text-[#24180f] dark:text-[#f6f2e7]">
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-[#124c2a] dark:text-[#4da46b]" />
                <span>Isolation multi-entreprises stricte et authentification par session</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 mt-0.5 shrink-0 text-[#c2400c] dark:text-[#ef6c22]" />
                <span>Menu dynamique : seuls vos modules sélectionnés s’affichent</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 mt-0.5 shrink-0 text-[#124c2a] dark:text-[#4da46b]" />
                <span>Permissions RBAC granulaires par rôle et collaborateur</span>
              </li>
            </ul>
          </div>

          <div className="pt-4 border-t border-[#e9e2d4] dark:border-white/10 flex items-center justify-between">
            <DevMisainaLogo size={26} />
            <span className="font-mono text-[11px] text-[#706052] dark:text-[#ada393]">
              Madagascar · MGA
            </span>
          </div>
        </div>

        {/* Right Interactive Form */}
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6 max-h-[88vh] overflow-y-auto">
          <div className="flex items-center justify-between gap-4">
            <div className="inline-flex items-center gap-1 rounded-lg bg-[#f6f2e7] dark:bg-[#2a221d] p-1">
              <button
                type="button"
                onClick={() => handleModeSwitch('login')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7]'
                    : 'text-[#706052] dark:text-[#ada393]'
                }`}
              >
                Connexion
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('register')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7]'
                    : 'text-[#706052] dark:text-[#ada393]'
                }`}
              >
                Créer mon compte
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-[#f6f2e7] dark:hover:bg-[#2a221d] text-[#706052] cursor-pointer"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {authError && (
            <div
              role="alert"
              className="rounded-lg border border-[#c6001e]/40 bg-[#c6001e]/10 px-4 py-2.5 text-xs font-medium text-[#c6001e]"
            >
              {authError}
            </div>
          )}
          {authNotice && (
            <div
              role="status"
              className="rounded-lg border border-green-600/30 bg-green-600/10 px-4 py-2.5 text-xs font-medium text-green-800 dark:text-green-300"
            >
              {authNotice}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-5 my-auto py-2">
              <div className="flex items-center justify-between border-b border-[#e9e2d4] dark:border-white/10 pb-4">
                <div>
                  <h3 className="font-display text-xl font-bold">Connexion MisainaHUB</h3>
                  <p className="text-xs text-[#706052] dark:text-[#ada393] mt-0.5">
                    Entrez vos identifiants professionnels pour ouvrir votre espace.
                  </p>
                </div>
                <MhubLogo size={32} showText={false} />
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="mhub-login-email" className="block text-xs font-semibold mb-1.5">
                    E-mail professionnel
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#706052]" />
                    <input
                      id="mhub-login-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="nom@organisation.mg"
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] pl-9 pr-3 py-2.5 text-sm focus:outline-2 focus:outline-[#c2400c]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="mhub-login-password" className="block text-xs font-semibold mb-1.5">
                    Mot de passe
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#706052]" />
                    <input
                      id="mhub-login-password"
                      type={showLoginPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] pl-9 pr-10 py-2.5 text-sm focus:outline-2 focus:outline-[#c2400c]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#706052] hover:text-[#24180f] dark:hover:text-[#f6f2e7] cursor-pointer"
                      aria-label="Afficher ou masquer le mot de passe"
                    >
                      {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] py-3 text-sm font-semibold text-[#fefcf4] dark:text-[#1a0b05] hover:bg-[#a63509] transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Vérification en cours...' : 'Se connecter à mon espace'}
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="pt-2 text-center text-xs text-[#706052] dark:text-[#ada393]">
                Pas encore d’espace ?{' '}
                <button
                  type="button"
                  onClick={() => handleModeSwitch('register')}
                  className="font-semibold text-[#c2400c] dark:text-[#ef6c22] hover:underline cursor-pointer"
                >
                  Créer un compte entreprise ou association
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold">
                  Créer un compte pour mon entreprise
                </h3>
                <p className="text-xs text-[#706052] dark:text-[#ada393]">
                  Votre espace démarre vierge avec uniquement les modules choisis ci-dessous.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Prénom</label>
                  <input
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="ex: Andry"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Nom</label>
                  <input
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="ex: Rakoto"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <fieldset className="sm:col-span-2 space-y-1.5">
                <legend className="block text-xs font-semibold mb-1">Forfait mensuel</legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {PLATFORM_PLANS.map((plan) => {
                    const checked = selectedPlan === plan.id;
                    return (
                      <label
                        key={plan.id}
                        className={`rounded-lg border p-3 cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#c2400c] dark:focus-within:ring-[#ef6c22] ${
                          checked
                            ? 'border-[#c2400c] bg-[#fff1e8] dark:border-[#ef6c22] dark:bg-[#351d13]'
                            : 'border-[#e9e2d4] bg-white dark:border-white/15 dark:bg-[#1e1712]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="registration-plan"
                          value={plan.id}
                          checked={checked}
                          onChange={() => handlePlanChange(plan.id)}
                          className="sr-only"
                        />
                        <span className="block text-sm font-bold">{plan.name}</span>
                        <span className="mt-1 block font-mono text-sm font-semibold text-[#c2400c] dark:text-[#ef6c22]">
                          {formatMga(plan.monthlyMga)} / mois
                        </span>
                        <span className="mt-1 block text-[11px] leading-snug text-[#706052] dark:text-[#ada393]">
                          {plan.serviceLevel}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#706052] dark:text-[#ada393]">
                  Documents et Big Data BI sont inclus à partir du forfait Pro.
                </p>
              </fieldset>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Nom de l’entreprise ou association
                  </label>
                  <input
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="ex: Association Miaradia"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">E-mail professionnel</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="contact@organisation.mg"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Mot de passe (min. 6 caractères)
                  </label>
                  <div className="relative">
                    <input
                      required
                      minLength={6}
                      type={showRegisterPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={ownerPassword}
                      onChange={(e) => setOwnerPassword(e.target.value)}
                      placeholder="Mot de passe sécurisé"
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] pl-3 pr-9 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegisterPassword((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#706052] cursor-pointer"
                      aria-label="Afficher ou masquer le mot de passe"
                    >
                      {showRegisterPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Type de structure</label>
                  <select
                    value={structureType}
                    onChange={(e) => handleStructureChange(e.target.value as StructureType)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-2 text-sm"
                  >
                    {STRUCTURE_TYPES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Ville</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Antananarivo"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">NIF (optionnel)</label>
                  <input
                    value={nif}
                    onChange={(e) => setNif(e.target.value)}
                    placeholder="300..."
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              {/* Modular Selection Grid */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">
                    Modules à activer dans votre menu ({selectedModules.length}/
                    {SELECTABLE_ERP_MODULES.filter((module) =>
                      isModuleAvailableForPlan(selectedPlan, module.key)
                    ).length})
                  </span>
                  <span className="text-[11px] text-[#706052] dark:text-[#ada393]">
                    Pré-sélection selon {structureType}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {SELECTABLE_ERP_MODULES.map((mod) => {
                    const checked = selectedModules.includes(mod.key);
                    const availableOnPlan = isModuleAvailableForPlan(selectedPlan, mod.key);
                    return (
                      <label
                        key={mod.key}
                        className={`flex items-start gap-2.5 rounded-lg border p-3 transition-colors ${
                          availableOnPlan ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                        } ${
                          checked
                            ? 'border-[#c2400c] dark:border-[#ef6c22] bg-white dark:bg-[#1e1712]'
                            : 'border-[#e9e2d4] dark:border-white/10 bg-white/40 dark:bg-[#1e1712]/40 opacity-75'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!availableOnPlan}
                          onChange={() => toggleModule(mod.key)}
                          className="mt-0.5 h-4 w-4 accent-[#c2400c] shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold">{mod.label}</div>
                          <div className="text-[11px] text-[#706052] dark:text-[#ada393] leading-snug">
                            {mod.description}
                          </div>
                          {!availableOnPlan && (
                            <div className="mt-1 text-[10px] font-semibold text-[#c2400c] dark:text-[#ef6c22]">
                              Inclus dans Pro et Premium
                            </div>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#c2400c] py-3 text-sm font-semibold text-white hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? 'Initialisation du paiement MVola...'
                  : `Payer ${formatMga(getPlatformPlan(selectedPlan).monthlyMga)} et envoyer la demande`}
                <ArrowRight className="w-4 h-4" />
              </button>
              <p className="text-[11px] text-center text-[#706052] dark:text-[#ada393]">
                Le paiement sandbox reste en attente de vérification par le propriétaire MisainaHUB.
                Les membres sont illimités et les domaines sélectionnés ne sont pas facturés en supplément.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

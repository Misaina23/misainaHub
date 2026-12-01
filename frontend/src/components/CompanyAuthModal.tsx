import React, { useEffect, useState } from 'react';
import { ArrowRight, Building2, Check, Lock, ShieldCheck, Users, X } from 'lucide-react';
import { DevMisainaLogo, MhubLogo } from './BrandLogos';
import {
  DEFAULT_MODULES_FOR_STRUCTURE,
  SELECTABLE_ERP_MODULES,
  type StructureType,
} from '../data/modules';
import type { ErpModuleKey, OrganizationDirectoryItem } from '../types/erp';

interface CompanyAuthModalProps {
  open: boolean;
  initialMode: 'login' | 'register';
  organizations: OrganizationDirectoryItem[];
  onClose: () => void;
  onSelectWorkspace: (orgId: string, memberId?: string) => void;
  onCreateWorkspace: (payload: {
    companyName: string;
    ownerName: string;
    ownerEmail: string;
    structureType: StructureType;
    city: string;
    nif?: string;
    enabledModules: ErpModuleKey[];
  }) => Promise<void>;
}

const STRUCTURE_TYPES: StructureType[] = [
  'PME',
  'Grande entreprise',
  'Startup',
  'Indépendant',
  'ONG',
  'Association',
];

export const CompanyAuthModal: React.FC<CompanyAuthModalProps> = ({
  open,
  initialMode,
  organizations,
  onClose,
  onSelectWorkspace,
  onCreateWorkspace,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [selectedOrgId, setSelectedOrgId] = useState<string>(organizations[0]?.id || '');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');

  // Registration form fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [structureType, setStructureType] = useState<StructureType>('PME');
  const [city, setCity] = useState('Antananarivo');
  const [nif, setNif] = useState('');
  const [email, setEmail] = useState('');
  const [selectedModules, setSelectedModules] = useState<ErpModuleKey[]>(
    DEFAULT_MODULES_FOR_STRUCTURE.PME
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, open]);

  if (!open) return null;

  const activeOrg =
    organizations.find((o) => o.id === selectedOrgId) || organizations[0];
  const activeMembers = activeOrg?.members || [];
  const chosenMemberId =
    selectedMemberId && activeMembers.some((m) => m.id === selectedMemberId)
      ? selectedMemberId
      : activeMembers[0]?.id;

  const handleStructureChange = (nextType: StructureType) => {
    setStructureType(nextType);
    setSelectedModules(DEFAULT_MODULES_FOR_STRUCTURE[nextType]);
  };

  const toggleModule = (key: ErpModuleKey) => {
    setSelectedModules((prev) =>
      prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key]
    );
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() || !firstName.trim() || !email.trim()) return;
    setSubmitting(true);
    try {
      await onCreateWorkspace({
        companyName: companyName.trim(),
        ownerName: `${firstName.trim()} ${lastName.trim()}`.trim(),
        ownerEmail: email.trim(),
        structureType,
        city: city.trim() || 'Antananarivo',
        nif: nif.trim(),
        enabledModules: selectedModules,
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
      aria-label="Portail d'accès aux espaces entreprise MisainaHUB"
    >
      <div className="w-full max-w-5xl rounded-2xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] overflow-hidden grid grid-cols-1 lg:grid-cols-12 my-auto">
        {/* Left Brand Panel */}
        <div className="lg:col-span-5 bg-[#fcf7e8] dark:bg-[#1e1712] border-b lg:border-b-0 lg:border-r border-[#e9e2d4] dark:border-white/10 p-6 sm:p-8 flex flex-col justify-between gap-8">
          <div className="space-y-6">
            <MhubLogo size={34} />
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#24180f] dark:text-[#f6f2e7]">
                {mode === 'login'
                  ? 'Toute votre entreprise, un espace isolé.'
                  : 'Créez votre ERP sur mesure.'}
              </h2>
              <p className="text-sm text-[#706052] dark:text-[#ada393] leading-relaxed">
                Choisissez exactement les modules adaptés à votre structure : une association ou ONG
                peut désactiver les ventes et ne garder que RH, Projets, Finance et Big Data.
              </p>
            </div>

            <ul className="space-y-3 text-xs sm:text-sm text-[#24180f] dark:text-[#f6f2e7]">
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-[#124c2a] dark:text-[#4da46b]" />
                <span>Isolation stricte des données et menu dynamique par structure</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 mt-0.5 shrink-0 text-[#c2400c] dark:text-[#ef6c22]" />
                <span>Droits granulaires par rôle : lecture, création, modification, suppression, approbation</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 mt-0.5 shrink-0 text-[#124c2a] dark:text-[#4da46b]" />
                <span>Volet Big Data &amp; Prévisions 90j intégré nativement</span>
              </li>
            </ul>
          </div>

          <div className="pt-4 border-t border-[#e9e2d4] dark:border-white/10 flex items-center justify-between">
            <DevMisainaLogo size={26} />
            <span className="font-mono text-[11px] text-[#706052] dark:text-[#ada393]">
              Madagascar
            </span>
          </div>
        </div>

        {/* Right Interactive Form */}
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6 max-h-[88vh] overflow-y-auto">
          <div className="flex items-center justify-between gap-4">
            <div className="inline-flex items-center gap-1 rounded-lg bg-[#f6f2e7] dark:bg-[#2a221d] p-1">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7]'
                    : 'text-[#706052] dark:text-[#ada393]'
                }`}
              >
                Se connecter à un espace
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7]'
                    : 'text-[#706052] dark:text-[#ada393]'
                }`}
              >
                Créer mon entreprise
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

          {mode === 'login' ? (
            <div className="space-y-5">
              <div>
                <h3 className="font-display text-lg font-bold">Choisir l’espace entreprise</h3>
                <p className="text-xs text-[#706052] dark:text-[#ada393]">
                  Comparez par exemple MadaTech (PME complète) et Association Fanantenana (sans module Ventes).
                </p>
              </div>

              <div className="space-y-2.5">
                {organizations.map((org) => {
                  const selected = org.id === activeOrg?.id;
                  return (
                    <button
                      key={org.id}
                      type="button"
                      onClick={() => {
                        setSelectedOrgId(org.id);
                        setSelectedMemberId(org.members[0]?.id || '');
                      }}
                      className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer flex items-center justify-between gap-4 ${
                        selected
                          ? 'border-[#c2400c] dark:border-[#ef6c22] bg-white dark:bg-[#1e1712]'
                          : 'border-[#e9e2d4] dark:border-white/10 bg-white/60 dark:bg-[#1e1712]/50 hover:border-[#c2400c]/50'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="font-semibold text-sm flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22] shrink-0" />
                          <span className="truncate">{org.name}</span>
                        </div>
                        <div className="text-xs text-[#706052] dark:text-[#ada393]">
                          {org.structureType} · {org.city} · {(org.enabledModules || []).length} modules actifs · {org.membersCount} membres
                        </div>
                      </div>
                      <span className="font-mono text-[11px] font-semibold uppercase text-[#124c2a] dark:text-[#4da46b] shrink-0">
                        {org.plan}
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeOrg && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#706052]" />
                    Se connecter en tant que collaborateur (test RBAC)
                  </label>
                  <select
                    value={chosenMemberId || ''}
                    onChange={(e) => setSelectedMemberId(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2.5 text-sm"
                  >
                    {activeMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName} — {m.roleName} ({m.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={() => activeOrg && onSelectWorkspace(activeOrg.id, chosenMemberId)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] py-3 text-sm font-semibold text-[#fefcf4] dark:text-[#1a0b05] hover:bg-[#a63509] transition-colors cursor-pointer"
              >
                Ouvrir l’espace {activeOrg?.name}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold">
                  Créer un compte pour mon entreprise
                </h3>
                <p className="text-xs text-[#706052] dark:text-[#ada393]">
                  Sélectionnez votre structure et les modules à afficher dans votre menu latéral.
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                    Modules à activer dans votre menu ({selectedModules.length}/{SELECTABLE_ERP_MODULES.length})
                  </span>
                  <span className="text-[11px] text-[#706052] dark:text-[#ada393]">
                    Pré-sélection selon {structureType}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {SELECTABLE_ERP_MODULES.map((mod) => {
                    const checked = selectedModules.includes(mod.key);
                    return (
                      <label
                        key={mod.key}
                        className={`flex items-start gap-2.5 rounded-lg border p-3 cursor-pointer transition-colors ${
                          checked
                            ? 'border-[#c2400c] dark:border-[#ef6c22] bg-white dark:bg-[#1e1712]'
                            : 'border-[#e9e2d4] dark:border-white/10 bg-white/40 dark:bg-[#1e1712]/40 opacity-75'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleModule(mod.key)}
                          className="mt-0.5 h-4 w-4 accent-[#c2400c] shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold">{mod.label}</div>
                          <div className="text-[11px] text-[#706052] dark:text-[#ada393] leading-snug">
                            {mod.description}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#124c2a] py-3 text-sm font-semibold text-white hover:opacity-95 transition-opacity cursor-pointer"
              >
                {submitting
                  ? 'Création de l’espace sur mesure...'
                  : `Créer l’espace (${selectedModules.length} modules actifs)`}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

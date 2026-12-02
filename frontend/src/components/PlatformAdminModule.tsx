import React, { useCallback, useEffect, useState } from 'react';
import { Archive, Check, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { SELECTABLE_ERP_MODULES } from '../data/modules';
import type { ErpModuleKey } from '../types/erp';
import { apiUrl } from '../api';
import { PLATFORM_PLANS, type PlatformPlanId } from '../../../shared/platformPlans.ts';

interface PlatformOrganization {
  id: string;
  name: string;
  structureType: string;
  city: string;
  ownerEmail: string;
  createdAt: string;
  status: 'pending' | 'active' | 'suspended' | 'rejected' | 'archived';
  plan: PlatformPlanId;
  subscriptionStatus: 'trial' | 'pending' | 'paid' | 'overdue';
  subscriptionAmountMga: number;
  subscriptionExpiresAt: string;
  paymentReference: string;
  paymentPhone: string;
  mvolaStatus: string;
  paymentCorrelationId: string;
  adminNote: string;
  enabledModules: ErpModuleKey[];
  memberCount: number;
}

const API = apiUrl('/api/v1/platform/organizations');

export const PlatformAdminModule: React.FC<{ authToken: string }> = ({ authToken }) => {
  const [organizations, setOrganizations] = useState<PlatformOrganization[]>([]);
  const [subscriptionAlerts, setSubscriptionAlerts] = useState<PlatformOrganization[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadOrganizations = useCallback(async () => {
    setError('');
    const response = await fetch(API, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const payload = (await response.json()) as
      | { organizations: PlatformOrganization[]; subscriptionAlerts: PlatformOrganization[] }
      | { error: string };
    if (!response.ok || !('organizations' in payload)) {
      throw new Error('error' in payload ? payload.error : 'Chargement des organisations impossible.');
    }
    setOrganizations(payload.organizations);
    setSubscriptionAlerts(payload.subscriptionAlerts);
  }, [authToken]);

  useEffect(() => {
    void loadOrganizations().catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Chargement impossible.');
    });
  }, [loadOrganizations]);

  const patchOrganization = async (id: string, patch: Record<string, unknown>) => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${API}/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(patch),
      });
      const payload = (await response.json()) as { organization?: PlatformOrganization; error?: string };
      if (!response.ok || !payload.organization) {
        throw new Error(payload.error || 'Modification impossible.');
      }
      await loadOrganizations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Modification impossible.');
    } finally {
      setBusy(false);
    }
  };

  const checkMvolaPayment = async (id: string) => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${API}/${encodeURIComponent(id)}/mvola-check`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      const payload = (await response.json()) as
        | { organization: PlatformOrganization }
        | { error: string };
      if (!response.ok || !('organization' in payload)) {
        throw new Error('error' in payload ? payload.error : 'Vérification MVola impossible.');
      }
      await loadOrganizations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Vérification MVola impossible.');
    } finally {
      setBusy(false);
    }
  };

  const archiveOrganization = async (org: PlatformOrganization) => {
    if (!window.confirm(`Archiver l’espace « ${org.name} » ? Sa connexion sera coupée, ses données conservées.`)) {
      return;
    }
    await patchOrganization(org.id, {
      status: 'archived',
      adminNote: 'Espace archivé depuis la gestion de la plateforme.',
    });
  };

  const deleteOrganization = async (org: PlatformOrganization) => {
    const confirmedName = window.prompt(
      `Cette action efface définitivement toutes les données de « ${org.name} ».\nPour confirmer, saisis exactement le nom de l’organisation.`
    );
    if (confirmedName !== org.name) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${API}/${encodeURIComponent(org.id)}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ confirmName: confirmedName }),
      });
      const payload = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || 'Suppression impossible.');
      }
      setOrganizations((current) => current.filter((item) => item.id !== org.id));
      setSubscriptionAlerts((current) => current.filter((item) => item.id !== org.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible.');
    } finally {
      setBusy(false);
    }
  };

  const updateLocalOrganization = (
    id: string,
    patch: Partial<PlatformOrganization>
  ) => {
    setOrganizations((current) =>
      current.map((org) => (org.id === id ? { ...org, ...patch } : org))
    );
  };

  const pendingCount = organizations.filter((org) => org.status === 'pending').length;
  const activeCount = organizations.filter((org) => org.status === 'active').length;
  const paymentCount = organizations.filter(
    (org) => org.subscriptionStatus === 'pending' || org.subscriptionStatus === 'overdue'
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-[#c2400c] dark:text-[#ef6c22]" />
            <h2 className="font-display text-xl font-bold">Administration de MisainaHUB</h2>
          </div>
          <p className="mt-1 text-sm text-[#706052] dark:text-[#ada393]">
            Valide les espaces et gère leurs offres depuis ton entreprise. Tu n’accèdes pas à leurs données ERP.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void loadOrganizations().catch((err: unknown) =>
            setError(err instanceof Error ? err.message : 'Actualisation impossible.')
          )}
          className="inline-flex items-center gap-2 rounded-lg border border-[#e9e2d4] dark:border-white/15 px-3 py-2 text-sm disabled:opacity-60"
        >
          <RefreshCw className="h-4 w-4" /> Actualiser
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ['Demandes en attente', pendingCount],
          ['Espaces actifs', activeCount],
          ['Paiements à vérifier', paymentCount],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
            <p className="text-sm text-[#706052] dark:text-[#ada393]">{label}</p>
            <p className="mt-1 text-2xl font-bold">{value}</p>
          </div>
        ))}
      </div>

      {subscriptionAlerts.length > 0 && (
        <section
          role="status"
          className="rounded-xl border border-amber-400 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"
        >
          <h3 className="font-semibold">Échéances à suivre ce mois-ci</h3>
          <ul className="mt-2 list-inside list-disc">
            {subscriptionAlerts.map((org) => (
              <li key={org.id}>
                {org.name} · échéance {org.subscriptionExpiresAt}
              </li>
            ))}
          </ul>
        </section>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {organizations.length === 0 && !error && (
        <p className="rounded-xl border border-[#e9e2d4] dark:border-white/10 p-8 text-center text-[#706052] dark:text-[#ada393]">
          Aucune demande d’organisation pour le moment.
        </p>
      )}

      {organizations.map((org) => (
        <article key={org.id} className="space-y-5 rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold">{org.name}</h3>
                <span className="rounded-full bg-[#fcf7e8] dark:bg-[#2a221d] px-2.5 py-1 text-xs">{org.status}</span>
              </div>
              <p className="text-sm text-[#706052] dark:text-[#ada393]">
                {org.structureType} · {org.city} · {org.ownerEmail} · {org.memberCount} utilisateur(s)
              </p>
              <p className="text-xs text-[#706052] dark:text-[#ada393]">Demande du {org.createdAt}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {org.status !== 'active' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void patchOrganization(org.id, { status: 'active' })}
                  className="inline-flex items-center gap-1 rounded-lg bg-green-700 px-3 py-2 text-sm text-white disabled:opacity-60"
                >
                  <Check className="h-4 w-4" />
                  {org.status === 'pending' ? 'Valider' : 'Réactiver'}
                </button>
              )}
              {org.status === 'active' && (
                <button type="button" disabled={busy} onClick={() => void patchOrganization(org.id, { status: 'suspended' })} className="rounded-lg border border-amber-500 px-3 py-2 text-sm text-amber-700 disabled:opacity-60">Suspendre</button>
              )}
              {org.status === 'pending' && (
                <button type="button" disabled={busy} onClick={() => void patchOrganization(org.id, { status: 'rejected' })} className="rounded-lg border border-red-300 px-3 py-2 text-sm text-red-700 disabled:opacity-60">Refuser</button>
              )}
              {org.status !== 'archived' && (
                <button type="button" disabled={busy} onClick={() => void archiveOrganization(org)} className="inline-flex items-center gap-1 rounded-lg border border-amber-400 px-3 py-2 text-sm text-amber-700 disabled:opacity-60">
                  <Archive className="h-4 w-4" /> Archiver
                </button>
              )}
              <button type="button" disabled={busy} onClick={() => void deleteOrganization(org)} className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-3 py-2 text-sm text-red-700 disabled:opacity-60">
                <Trash2 className="h-4 w-4" /> Effacer
              </button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <label className="text-sm">Offre
              <select value={org.plan} onChange={(event) => void patchOrganization(org.id, { plan: event.target.value })} className="mt-1 w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-transparent px-3 py-2">
                {PLATFORM_PLANS.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name} · {plan.monthlyMga.toLocaleString('fr-FR')} Ar/mois
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">Paiement
              <select value={org.subscriptionStatus} onChange={(event) => void patchOrganization(org.id, { subscriptionStatus: event.target.value })} className="mt-1 w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-transparent px-3 py-2">
                <option value="pending">En attente</option><option value="paid">Payé</option><option value="overdue">En retard</option>
              </select>
            </label>
            <label className="text-sm">Montant plateforme (MGA)
              <input type="number" min="1" value={org.subscriptionAmountMga} onChange={(event) => updateLocalOrganization(org.id, { subscriptionAmountMga: Number(event.target.value) })} onBlur={() => void patchOrganization(org.id, { subscriptionAmountMga: org.subscriptionAmountMga })} className="mt-1 w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-transparent px-3 py-2" />
            </label>
            <label className="text-sm">Échéance
              <input type="date" value={org.subscriptionExpiresAt} onChange={(event) => updateLocalOrganization(org.id, { subscriptionExpiresAt: event.target.value })} onBlur={() => void patchOrganization(org.id, { subscriptionExpiresAt: org.subscriptionExpiresAt })} className="mt-1 w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-transparent px-3 py-2" />
            </label>
            <label className="text-sm">Référence du paiement
              <input value={org.paymentReference} onChange={(event) => updateLocalOrganization(org.id, { paymentReference: event.target.value })} onBlur={() => void patchOrganization(org.id, { paymentReference: org.paymentReference })} className="mt-1 w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-transparent px-3 py-2" />
            </label>
            <label className="text-sm">Téléphone MVola
              <input readOnly value={org.paymentPhone} className="mt-1 w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-transparent px-3 py-2" />
            </label>
            <label className="text-sm">Note interne
              <input value={org.adminNote} onChange={(event) => updateLocalOrganization(org.id, { adminNote: event.target.value })} onBlur={() => void patchOrganization(org.id, { adminNote: org.adminNote })} className="mt-1 w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-transparent px-3 py-2" />
            </label>
          </div>

          {org.paymentCorrelationId && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e9e2d4] dark:border-white/10 p-3 text-sm">
              <span>
                Statut MVola : <strong>{org.mvolaStatus || 'pending'}</strong>
                {org.paymentCorrelationId && (
                  <span className="ml-2 text-xs text-[#706052] dark:text-[#ada393]">
                    Suivi {org.paymentCorrelationId}
                  </span>
                )}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void checkMvolaPayment(org.id)}
                className="rounded-lg border border-[#c2400c] px-3 py-2 text-xs font-semibold text-[#c2400c] disabled:opacity-60"
              >
                Vérifier auprès de MVola
              </button>
            </div>
          )}

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Modules autorisés</legend>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {SELECTABLE_ERP_MODULES.map((module) => (
                <label key={module.key} className="flex items-center gap-2 rounded-lg border border-[#e9e2d4] dark:border-white/10 p-2 text-xs">
                  <input
                    type="checkbox"
                    checked={org.enabledModules.includes(module.key)}
                    disabled={busy}
                    onChange={(event) => void patchOrganization(org.id, {
                      enabledModules: event.target.checked
                        ? [...org.enabledModules, module.key]
                        : org.enabledModules.filter((key) => key !== module.key),
                    })}
                  />
                  {module.label}
                </label>
              ))}
            </div>
          </fieldset>
        </article>
      ))}
    </div>
  );
};

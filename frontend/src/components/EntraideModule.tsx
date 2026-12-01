import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  GraduationCap,
  HeartHandshake,
  Lock,
  PackageCheck,
  Plus,
  Truck,
  UserPlus,
  Wallet,
} from 'lucide-react';
import type { EntraideDistribution, ErpStatePayload } from '../types/erp';
import { formatCompactMga, formatMga } from '../utils/madagascarTax';

interface EntraideModuleProps {
  erpState: ErpStatePayload;
  canCreate: boolean;
  canUpdate: boolean;
  canApprove: boolean;
  busyAction: string | null;
  onRunAction: (
    key: string,
    url: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>
  ) => Promise<void>;
}

export const EntraideModule: React.FC<EntraideModuleProps> = ({
  erpState,
  canCreate,
  canUpdate,
  canApprove,
  busyAction,
  onRunAction,
}) => {
  const [showTrainingForm, setShowTrainingForm] = useState(false);
  const [trnTitle, setTrnTitle] = useState('');
  const [trnCategory, setTrnCategory] = useState('Renforcement de capacités');
  const [trnTrainer, setTrnTrainer] = useState('');
  const [trnLocation, setTrnLocation] = useState(erpState.city || 'Antananarivo');
  const [trnDate, setTrnDate] = useState('2026-12-15');
  const [trnCapacity, setTrnCapacity] = useState('30');
  const [trnIsPaid, setTrnIsPaid] = useState(true);
  const [trnFeeMga, setTrnFeeMga] = useState('50000');

  // Enrollment state per training
  const [enrollingTrainingId, setEnrollingTrainingId] = useState<string | null>(null);
  const [partName, setPartName] = useState('');
  const [partPhone, setPartPhone] = useState('+261 34 ');
  const [partMethod, setPartMethod] = useState<'MVola' | 'Orange Money' | 'Airtel Money' | 'Virement' | 'Espèces'>('MVola');

  // Distribution form state
  const [showDistForm, setShowDistForm] = useState(false);
  const [distItem, setDistItem] = useState('');
  const [distCategory, setDistCategory] = useState('Soutien communautaire');
  const [distBeneficiary, setDistBeneficiary] = useState('');
  const [distRegion, setDistRegion] = useState(erpState.city || 'Antananarivo');
  const [distQty, setDistQty] = useState('50');
  const [distUnit, setDistUnit] = useState('kits');
  const [distUnitVal, setDistUnitVal] = useState('25000');

  const stats = useMemo(() => {
    const trainings = erpState.trainings || [];
    const distributions = erpState.distributions || [];
    const paidTrainings = trainings.filter((t) => t.isPaid).length;
    const totalEnrollments = trainings.reduce((acc, t) => acc + t.enrollments.length, 0);
    const financeLinkedRevenue = trainings.reduce(
      (acc, t) => acc + t.enrollments.reduce((s, e) => s + e.amountPaidMga, 0),
      0
    );
    const totalDistributedUnits = distributions.reduce(
      (acc, d) => acc + d.quantityDistributed,
      0
    );
    return {
      totalTrainings: trainings.length,
      paidTrainings,
      totalEnrollments,
      financeLinkedRevenue,
      totalDistributions: distributions.length,
      totalDistributedUnits,
    };
  }, [erpState.trainings, erpState.distributions]);

  const handleCreateTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trnTitle.trim()) return;
    await onRunAction('add-training', '/api/v1/entraide/trainings', 'POST', {
      title: trnTitle.trim(),
      category: trnCategory.trim(),
      trainer: trnTrainer.trim(),
      sessionDate: trnDate,
      location: trnLocation.trim(),
      capacity: Number(trnCapacity),
      isPaid: trnIsPaid,
      feeMga: trnIsPaid ? Number(trnFeeMga) : 0,
    });
    setTrnTitle('');
    setTrnTrainer('');
    setShowTrainingForm(false);
  };

  const handleEnrollParticipant = async (e: React.FormEvent, trainingId: string) => {
    e.preventDefault();
    if (!partName.trim()) return;
    await onRunAction(`enroll-${trainingId}`, `/api/v1/entraide/trainings/${trainingId}/enroll`, 'POST', {
      participantName: partName.trim(),
      phone: partPhone.trim(),
      paymentMethod: partMethod,
    });
    setPartName('');
    setEnrollingTrainingId(null);
  };

  const handleCreateDistribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!distItem.trim() || !distBeneficiary.trim()) return;
    await onRunAction('add-dist', '/api/v1/entraide/distributions', 'POST', {
      itemName: distItem.trim(),
      category: distCategory.trim(),
      beneficiaryGroup: distBeneficiary.trim(),
      region: distRegion.trim(),
      quantityDistributed: Number(distQty),
      unitLabel: distUnit.trim() || 'unités',
      unitValueMga: Number(distUnitVal),
    });
    setDistItem('');
    setDistBeneficiary('');
    setShowDistForm(false);
  };

  const advanceDistribution = (dist: EntraideDistribution) => {
    const nextStatus =
      dist.status === 'Planifiée' ? 'En cours' : 'Distribuée';
    void onRunAction(`dist-${dist.id}`, `/api/v1/entraide/distributions/${dist.id}/status`, 'PATCH', {
      status: nextStatus,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">
            Entraide — Formations (Gratuites / Payantes) &amp; Distributions
          </h2>
          <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
            Les inscriptions aux formations payantes génèrent automatiquement une recette et facture Ariary reliée au module Finance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canCreate ? (
            <>
              <button
                type="button"
                onClick={() => setShowTrainingForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-3.5 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Nouvelle formation
              </button>
              <button
                type="button"
                onClick={() => setShowDistForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3.5 py-2 text-xs font-semibold hover:border-[#c2400c] cursor-pointer whitespace-nowrap"
              >
                <Truck className="w-3.5 h-3.5" />
                Nouvelle distribution
              </button>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#706052]">
              <Lock className="w-3.5 h-3.5" /> Lecture seule
            </span>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
          <div className="text-xs text-[#706052] dark:text-[#ada393]">Sessions de formation</div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
            {stats.totalTrainings}
          </div>
          <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
            {stats.paidTrainings} payante(s) · {stats.totalTrainings - stats.paidTrainings} gratuite(s)
          </div>
        </div>

        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
          <div className="text-xs text-[#706052] dark:text-[#ada393]">Participants inscrits</div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
            {stats.totalEnrollments}
          </div>
          <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
            Suivi par cohorte &amp; lieu
          </div>
        </div>

        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
          <div className="text-xs text-[#706052] dark:text-[#ada393]">
            Recettes liées Finance
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
            {formatCompactMga(stats.financeLinkedRevenue)}
          </div>
          <div className="mt-1 text-xs text-[#124c2a] dark:text-[#4da46b] inline-flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5" /> Synchronisé comptabilité Ariary
          </div>
        </div>

        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
          <div className="text-xs text-[#706052] dark:text-[#ada393]">Distributions &amp; Aides</div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
            {stats.totalDistributedUnits.toLocaleString('fr-FR')} unités
          </div>
          <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
            {stats.totalDistributions} opération(s) suivie(s)
          </div>
        </div>
      </div>

      {/* Create Training Form */}
      {showTrainingForm && canCreate && (
        <form
          onSubmit={handleCreateTraining}
          className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
        >
          <h3 className="font-display text-sm font-bold">Créer une session de formation Entraide</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium mb-1">Titre de la formation</label>
              <input
                required
                value={trnTitle}
                onChange={(e) => setTrnTitle(e.target.value)}
                placeholder="ex: Initiation comptabilité & gestion coopérative"
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Formateur</label>
              <input
                value={trnTrainer}
                onChange={(e) => setTrnTrainer(e.target.value)}
                placeholder="Nom du formateur"
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Lieu</label>
              <input
                value={trnLocation}
                onChange={(e) => setTrnLocation(e.target.value)}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium mb-1">Catégorie</label>
              <input
                value={trnCategory}
                onChange={(e) => setTrnCategory(e.target.value)}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Date session</label>
              <input
                type="date"
                value={trnDate}
                onChange={(e) => setTrnDate(e.target.value)}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tarification</label>
              <select
                value={trnIsPaid ? 'paid' : 'free'}
                onChange={(e) => setTrnIsPaid(e.target.value === 'paid')}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                <option value="paid">Payante (liée à Finance)</option>
                <option value="free">Gratuite (0 Ar)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                {trnIsPaid ? 'Frais d’inscription (MGA)' : 'Places max'}
              </label>
              {trnIsPaid ? (
                <input
                  type="number"
                  min={1000}
                  value={trnFeeMga}
                  onChange={(e) => setTrnFeeMga(e.target.value)}
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                />
              ) : (
                <input
                  type="number"
                  min={5}
                  value={trnCapacity}
                  onChange={(e) => setTrnCapacity(e.target.value)}
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                />
              )}
            </div>
            <button
              type="submit"
              disabled={busyAction === 'add-training'}
              className="rounded-lg bg-[#124c2a] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
            >
              Publier la formation
            </button>
          </div>
        </form>
      )}

      {/* Create Distribution Form */}
      {showDistForm && canCreate && (
        <form
          onSubmit={handleCreateDistribution}
          className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
        >
          <h3 className="font-display text-sm font-bold">Planifier une distribution Entraide</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium mb-1">Lots / Articles distribués</label>
              <input
                required
                value={distItem}
                onChange={(e) => setDistItem(e.target.value)}
                placeholder="ex: Paniers alimentaires & Semences agricoles"
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Groupe bénéficiaire</label>
              <input
                required
                value={distBeneficiary}
                onChange={(e) => setDistBeneficiary(e.target.value)}
                placeholder="ex: 45 familles Fokontany Sud"
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Région / Commune</label>
              <input
                value={distRegion}
                onChange={(e) => setDistRegion(e.target.value)}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Catégorie</label>
              <input
                value={distCategory}
                onChange={(e) => setDistCategory(e.target.value)}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Quantité &amp; Unité</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={distQty}
                  onChange={(e) => setDistQty(e.target.value)}
                  className="w-20 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2 py-2 text-sm font-mono"
                />
                <input
                  value={distUnit}
                  onChange={(e) => setDistUnit(e.target.value)}
                  placeholder="kits"
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Valeur unitaire (MGA)</label>
              <input
                type="number"
                min={0}
                value={distUnitVal}
                onChange={(e) => setDistUnitVal(e.target.value)}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={busyAction === 'add-dist'}
              className="rounded-lg bg-[#124c2a] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
            >
              Enregistrer la distribution
            </button>
          </div>
        </form>
      )}

      {/* Formations List */}
      <div className="space-y-4">
        <h3 className="font-display text-base font-bold flex items-center gap-2">
          <GraduationCap className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
          Catalogue des Formations ({(erpState.trainings || []).length})
        </h3>

        {(erpState.trainings || []).length === 0 ? (
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center text-sm text-[#706052] dark:text-[#ada393]">
            Aucune formation enregistrée dans l’espace {erpState.name}. Cliquez sur « Nouvelle formation » pour démarrer.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(erpState.trainings || []).map((trn) => (
              <div
                key={trn.id}
                className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs text-[#706052] dark:text-[#ada393]">
                      {trn.category} · {trn.sessionDate} · {trn.location}
                    </div>
                    <h4 className="font-display text-base font-bold">{trn.title}</h4>
                    <div className="text-xs text-[#706052] dark:text-[#ada393]">
                      Formateur : {trn.trainer} · {trn.enrollments.length}/{trn.capacity} inscrits
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`font-mono text-sm font-bold tabular-nums ${
                        trn.isPaid
                          ? 'text-[#124c2a] dark:text-[#4da46b]'
                          : 'text-[#706052] dark:text-[#ada393]'
                      }`}
                    >
                      {trn.isPaid ? formatMga(trn.feeMga) : 'Gratuite'}
                    </div>
                    <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                      {trn.isPaid ? 'Facturation Finance auto' : 'Sans frais'}
                    </div>
                  </div>
                </div>

                {/* Enrolled Participants */}
                {trn.enrollments.length > 0 && (
                  <div className="divide-y divide-[#e9e2d4] dark:divide-white/10 border-t border-[#e9e2d4] dark:border-white/10 text-xs">
                    {trn.enrollments.slice(0, 4).map((enr) => (
                      <div key={enr.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold">{enr.participantName}</span>
                          <span className="text-[#706052] dark:text-[#ada393]"> · {enr.phone}</span>
                        </div>
                        <div className="font-mono text-[11px] text-right">
                          {enr.amountPaidMga > 0 ? (
                            <span className="text-[#124c2a] dark:text-[#4da46b] font-semibold">
                              {formatMga(enr.amountPaidMga)} · {enr.paymentMethod}
                              {enr.linkedInvoiceNumber ? ` (${enr.linkedInvoiceNumber})` : ''}
                            </span>
                          ) : (
                            <span className="text-[#706052]">Gratuit</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Enroll Form or Button */}
                {canUpdate &&
                  (enrollingTrainingId === trn.id ? (
                    <form
                      onSubmit={(e) => void handleEnrollParticipant(e, trn.id)}
                      className="rounded-lg bg-[#fffcf1] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/10 p-3 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          required
                          value={partName}
                          onChange={(e) => setPartName(e.target.value)}
                          placeholder="Nom du participant"
                          className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-1.5 text-xs"
                        />
                        <input
                          value={partPhone}
                          onChange={(e) => setPartPhone(e.target.value)}
                          placeholder="Téléphone"
                          className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {trn.isPaid ? (
                          <select
                            value={partMethod}
                            onChange={(e) => setPartMethod(e.target.value as typeof partMethod)}
                            className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-1.5 text-xs"
                          >
                            <option value="MVola">MVola (Finance auto)</option>
                            <option value="Orange Money">Orange Money (Finance auto)</option>
                            <option value="Airtel Money">Airtel Money (Finance auto)</option>
                            <option value="Espèces">Espèces (Finance auto)</option>
                            <option value="Virement">Virement (Finance auto)</option>
                          </select>
                        ) : (
                          <span className="text-xs text-[#706052]">Inscription gratuite (0 Ar)</span>
                        )}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEnrollingTrainingId(null)}
                            className="rounded border border-[#e9e2d4] dark:border-white/15 px-2.5 py-1 text-xs cursor-pointer"
                          >
                            Annuler
                          </button>
                          <button
                            type="submit"
                            disabled={busyAction === `enroll-${trn.id}`}
                            className="rounded bg-[#124c2a] text-white px-3 py-1 text-xs font-semibold cursor-pointer"
                          >
                            {trn.isPaid ? 'Inscrire & Encaisser' : 'Valider inscription'}
                          </button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEnrollingTrainingId(trn.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 px-3 py-1.5 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {trn.isPaid
                        ? `Inscrire un participant (${formatMga(trn.feeMga)} → Finance)`
                        : 'Inscrire un participant (Gratuit)'}
                    </button>
                  ))}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Distributions Table */}
      <div className="space-y-4">
        <h3 className="font-display text-base font-bold flex items-center gap-2">
          <HeartHandshake className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
          Suivi des Distributions &amp; Dotations ({(erpState.distributions || []).length})
        </h3>

        {(erpState.distributions || []).length === 0 ? (
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center text-sm text-[#706052] dark:text-[#ada393]">
            Aucune distribution enregistrée pour le moment.
          </div>
        ) : (
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left">
              <thead>
                <tr className="border-b border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] text-[#706052] dark:text-[#ada393]">
                  <th className="px-4 py-3 font-medium">Référence</th>
                  <th className="px-4 py-3 font-medium">Lots &amp; Catégorie</th>
                  <th className="px-4 py-3 font-medium">Bénéficiaire · Région</th>
                  <th className="px-4 py-3 font-medium text-right">Quantité</th>
                  <th className="px-4 py-3 font-medium text-right">Valeur totale</th>
                  <th className="px-4 py-3 font-medium text-right">État / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                {(erpState.distributions || []).map((dist) => (
                  <tr key={dist.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{dist.reference}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{dist.itemName}</div>
                      <div className="text-xs text-[#706052] dark:text-[#ada393]">
                        {dist.category} · {dist.distributionDate}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium">{dist.beneficiaryGroup}</div>
                      <div className="text-[#706052] dark:text-[#ada393]">{dist.region}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {dist.quantityDistributed} {dist.unitLabel}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {formatMga(dist.quantityDistributed * dist.unitValueMga)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {dist.status === 'Distribuée' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#124c2a] dark:text-[#4da46b]">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Distribuée
                        </span>
                      ) : canApprove ? (
                        <button
                          type="button"
                          disabled={busyAction === `dist-${dist.id}`}
                          onClick={() => advanceDistribution(dist)}
                          className="inline-flex items-center gap-1 rounded border border-[#e9e2d4] dark:border-white/15 px-2.5 py-1 text-xs font-semibold hover:border-[#c2400c] cursor-pointer whitespace-nowrap"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          {dist.status === 'Planifiée' ? 'Lancer remise' : 'Clôturer remise'}
                        </button>
                      ) : (
                        <span className="text-xs text-[#706052]">{dist.status}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

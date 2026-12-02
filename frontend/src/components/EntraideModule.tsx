import React, { useMemo, useState } from 'react';
import { PaginatedTableBody } from './PaginatedTableBody';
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
import type {
  EntraideDistribution,
  EntraideDistributionType,
  EntraideEnrollment,
  ErpStatePayload,
} from '../types/erp';
import { formatCompactMga, formatMga } from '../utils/madagascarTax';

const DISTRIBUTION_TYPES: EntraideDistributionType[] = [
  'Don cash (Transfert monétaire)',
  'AGR (Activité Génératrice de Revenus)',
  'Articles scolaires',
  'Semences & Intrants agricoles',
  'Aide alimentaire',
  'Kit Santé / WASH',
  'Autre dotation',
];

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
  const [trnTrainerEmpId, setTrnTrainerEmpId] = useState('');
  const [trnLocation, setTrnLocation] = useState(erpState.city || 'Antananarivo');
  const [trnDate, setTrnDate] = useState('2026-12-15');
  const [trnCapacity, setTrnCapacity] = useState('30');
  const [trnIsPaid, setTrnIsPaid] = useState(true);
  const [trnFeeMga, setTrnFeeMga] = useState('50000');
  const [trnProjectId, setTrnProjectId] = useState('');
  const [trnProject, setTrnProject] = useState('');
  const [trnActivityId, setTrnActivityId] = useState('');
  const [trnMealId, setTrnMealId] = useState('');
  const [trnAutoMeal, setTrnAutoMeal] = useState(true);

  // Enrollment state per training
  const [enrollingTrainingId, setEnrollingTrainingId] = useState<string | null>(null);
  const [partType, setPartType] = useState<NonNullable<EntraideEnrollment['participantType']>>(
    'Bénéficiaire externe'
  );
  const [partEmployeeId, setPartEmployeeId] = useState('');
  const [partName, setPartName] = useState('');
  const [partLocality, setPartLocality] = useState('');
  const [partPhone, setPartPhone] = useState('+261 34 ');
  const [partMethod, setPartMethod] = useState<'MVola' | 'Orange Money' | 'Airtel Money' | 'Virement' | 'Espèces'>('MVola');
  const [partPaymentRef, setPartPaymentRef] = useState('');

  // Distribution / Donation form state
  const [showDistForm, setShowDistForm] = useState(false);
  const [distType, setDistType] = useState<EntraideDistributionType>('Don cash (Transfert monétaire)');
  const [distItem, setDistItem] = useState('');
  const [distCategory, setDistCategory] = useState('Soutien communautaire / RSE');
  const [distBeneficiary, setDistBeneficiary] = useState('');
  const [distRegion, setDistRegion] = useState(erpState.city || 'Antananarivo');
  const [distQty, setDistQty] = useState('50');
  const [distUnit, setDistUnit] = useState('kits');
  const [distUnitVal, setDistUnitVal] = useState('25000');
  const [distProjectId, setDistProjectId] = useState('');
  const [distProject, setDistProject] = useState('');
  const [distActivityId, setDistActivityId] = useState('');
  const [distFundingId, setDistFundingId] = useState('');
  const [distMealId, setDistMealId] = useState('');
  const [distAutoMeal, setDistAutoMeal] = useState(true);
  const [distRespEmpId, setDistRespEmpId] = useState('');
  const [distPayMethod, setDistPayMethod] = useState<NonNullable<EntraideDistribution['paymentMethod']>>('MVola');
  const [distPayRef, setDistPayRef] = useState('');

  const mealProjects = erpState.mealProjects || [];
  const mealActivities = erpState.mealActivities || [];

  const trnFilteredActivities = useMemo(
    () =>
      trnProjectId
        ? mealActivities.filter((a) => a.projectId === trnProjectId)
        : mealActivities,
    [mealActivities, trnProjectId]
  );

  const distFilteredActivities = useMemo(
    () =>
      distProjectId
        ? mealActivities.filter((a) => a.projectId === distProjectId)
        : mealActivities,
    [mealActivities, distProjectId]
  );

  const knownProjects = useMemo(() => {
    const set = new Set<string>();
    mealProjects.forEach((p) => set.add(p.title));
    (erpState.mealIndicators || []).forEach((m) => set.add(m.projectName));
    (erpState.tasks || []).forEach((t) => set.add(t.projectName));
    (erpState.fundingSources || []).forEach((f) => {
      if (f.projectName) set.add(f.projectName);
    });
    (erpState.trainings || []).forEach((t) => {
      if (t.projectName) set.add(t.projectName);
    });
    (erpState.distributions || []).forEach((d) => {
      if (d.projectName) set.add(d.projectName);
    });
    return Array.from(set);
  }, [
    mealProjects,
    erpState.mealIndicators,
    erpState.tasks,
    erpState.fundingSources,
    erpState.trainings,
    erpState.distributions,
  ]);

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
      trainer: trnTrainer.trim() || undefined,
      trainerEmployeeId: trnTrainerEmpId || undefined,
      sessionDate: trnDate,
      location: trnLocation.trim(),
      capacity: Number(trnCapacity),
      isPaid: trnIsPaid,
      feeMga: trnIsPaid ? Number(trnFeeMga) : 0,
      projectId: trnProjectId || undefined,
      projectName: trnProject.trim() || undefined,
      activityId: trnActivityId || undefined,
      mealIndicatorId: trnMealId || undefined,
      autoSyncMeal: trnMealId ? trnAutoMeal : false,
    });
    setTrnTitle('');
    setTrnTrainer('');
    setTrnTrainerEmpId('');
    setTrnProjectId('');
    setTrnProject('');
    setTrnActivityId('');
    setTrnMealId('');
    setShowTrainingForm(false);
  };

  const handleEnrollParticipant = async (e: React.FormEvent, trainingId: string) => {
    e.preventDefault();
    if (!partName.trim() && !partEmployeeId) return;
    await onRunAction(`enroll-${trainingId}`, `/api/v1/entraide/trainings/${trainingId}/enroll`, 'POST', {
      participantName: partName.trim(),
      participantType: partType,
      employeeId: partType === 'Employé / Personnel RH' ? partEmployeeId || undefined : undefined,
      locality: partLocality.trim() || undefined,
      phone: partPhone.trim(),
      paymentMethod: partMethod,
      paymentReference: partPaymentRef.trim() || undefined,
    });
    setPartName('');
    setPartEmployeeId('');
    setPartLocality('');
    setPartPaymentRef('');
    setEnrollingTrainingId(null);
  };

  const handleCreateDistribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!distItem.trim() || !distBeneficiary.trim()) return;
    await onRunAction('add-dist', '/api/v1/entraide/distributions', 'POST', {
      distributionType: distType,
      itemName: distItem.trim(),
      category: distCategory.trim(),
      beneficiaryGroup: distBeneficiary.trim(),
      region: distRegion.trim(),
      quantityDistributed: Number(distQty),
      unitLabel: distUnit.trim() || 'unités',
      unitValueMga: Number(distUnitVal),
      responsibleEmployeeId: distRespEmpId || undefined,
      projectId: distProjectId || undefined,
      projectName: distProject.trim() || undefined,
      activityId: distActivityId || undefined,
      mealIndicatorId: distMealId || undefined,
      autoSyncMeal: distMealId ? distAutoMeal : false,
      fundingSourceId: distFundingId || undefined,
      paymentMethod: distPayMethod,
      paymentReference: distPayRef.trim() || undefined,
    });
    setDistItem('');
    setDistBeneficiary('');
    setDistProjectId('');
    setDistProject('');
    setDistActivityId('');
    setDistPayRef('');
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
      <datalist id="misainahub-entraide-projects">
        {knownProjects.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">
            Formations &amp; Dons / Entraide (Entreprise, Public &amp; ONG)
          </h2>
          <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
            Organisez des formations gratuites ou payantes et des dons/dotations (RSE entreprise, aides publiques ou programmes ONG) reliés aux Projets, MEAL et Finance.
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
                Nouveau don / dotation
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
          <h3 className="font-display text-sm font-bold">
            Créer une session de formation (Entreprise, Secteur public ou ONG)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium mb-1">Titre de la formation</label>
              <input
                required
                value={trnTitle}
                onChange={(e) => setTrnTitle(e.target.value)}
                placeholder="ex: Sécurité au travail / Gestion publique / Coopérative"
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Formateur (RH ou externe)</label>
              {erpState.employees.length > 0 ? (
                <select
                  value={trnTrainerEmpId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setTrnTrainerEmpId(id);
                    const emp = erpState.employees.find((em) => em.id === id);
                    if (emp) setTrnTrainer(emp.fullName);
                  }}
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm mb-1.5"
                >
                  <option value="">Formateur externe / Saisie libre</option>
                  {erpState.employees.map((em) => (
                    <option key={em.id} value={em.id}>
                      {em.matricule} · {em.fullName}
                    </option>
                  ))}
                </select>
              ) : null}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Projet structuré (MEAL)</label>
              {mealProjects.length > 0 ? (
                <select
                  value={trnProjectId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setTrnProjectId(pid);
                    setTrnActivityId('');
                    const prj = mealProjects.find((p) => p.id === pid);
                    if (prj) setTrnProject(prj.title);
                  }}
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                >
                  <option value="">-- Projet libre / Sans --</option>
                  {mealProjects.map((prj) => (
                    <option key={prj.id} value={prj.id}>
                      {prj.code} · {prj.title}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  list="misainahub-entraide-projects"
                  value={trnProject}
                  onChange={(e) => setTrnProject(e.target.value)}
                  placeholder="ex: Programme Formation 2026"
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                />
              )}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Activité (ACT-01, 02...)</label>
              <select
                value={trnActivityId}
                onChange={(e) => {
                  const aid = e.target.value;
                  setTrnActivityId(aid);
                  const act = mealActivities.find((a) => a.id === aid);
                  if (act) {
                    setTrnProjectId(act.projectId);
                    setTrnProject(act.projectName);
                    if (act.indicatorId && !trnMealId) {
                      setTrnMealId(act.indicatorId);
                    }
                  }
                }}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                <option value="">-- Sans activité --</option>
                {trnFilteredActivities.map((act) => (
                  <option key={act.id} value={act.id}>
                    {act.code} · {act.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Indicateur MEAL (optionnel)</label>
              <select
                value={trnMealId}
                onChange={(e) => {
                  const id = e.target.value;
                  setTrnMealId(id);
                  const ind = (erpState.mealIndicators || []).find((m) => m.id === id);
                  if (ind && !trnProject) setTrnProject(ind.projectName);
                }}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                <option value="">Sans synchronisation MEAL</option>
                {(erpState.mealIndicators || []).map((ind) => (
                  <option key={ind.id} value={ind.id}>
                    {ind.code} · {ind.title} ({ind.projectName})
                  </option>
                ))}
              </select>
            </div>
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
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium mb-1">Tarification</label>
              <select
                value={trnIsPaid ? 'paid' : 'free'}
                onChange={(e) => setTrnIsPaid(e.target.value === 'paid')}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                <option value="paid">Payante (liée à Finance &amp; Projet)</option>
                <option value="free">Gratuite (0 Ar · Publique / Interne)</option>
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
            {trnMealId ? (
              <label className="inline-flex items-center gap-2 text-xs font-medium pb-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={trnAutoMeal}
                  onChange={(e) => setTrnAutoMeal(e.target.checked)}
                />
                Incrémenter l’indicateur MEAL à chaque certifié
              </label>
            ) : (
              <div />
            )}
            <button
              type="submit"
              disabled={busyAction === 'add-training'}
              className="rounded-lg bg-[#c2400c] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
            >
              Publier la formation
            </button>
          </div>
        </form>
      )}

      {/* Create Distribution / Donation Form */}
      {showDistForm && canCreate && (
        <form
          onSubmit={handleCreateDistribution}
          className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
        >
          <h3 className="font-display text-sm font-bold">
            Planifier un don, une dotation RSE / publique ou une distribution
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Type d’opération</label>
              <select
                value={distType}
                onChange={(e) => {
                  const nextType = e.target.value as EntraideDistributionType;
                  setDistType(nextType);
                  if (nextType === 'Don cash (Transfert monétaire)' && distPayMethod === 'Nature') {
                    setDistPayMethod('MVola');
                  }
                }}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                {DISTRIBUTION_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {dt}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium mb-1">Objet / Lots / Dotation</label>
              <input
                required
                value={distItem}
                onChange={(e) => setDistItem(e.target.value)}
                placeholder="ex: Bourse scolaire / Don RSE / Kits agricoles"
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Bénéficiaire (Personne, École, Entreprise, Commune)</label>
              <input
                required
                value={distBeneficiary}
                onChange={(e) => setDistBeneficiary(e.target.value)}
                placeholder="ex: EPP Ambohipo / 30 familles"
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Projet structuré (MEAL)</label>
              {mealProjects.length > 0 ? (
                <select
                  value={distProjectId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setDistProjectId(pid);
                    setDistActivityId('');
                    const prj = mealProjects.find((p) => p.id === pid);
                    if (prj) setDistProject(prj.title);
                  }}
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                >
                  <option value="">-- Projet libre / Sans --</option>
                  {mealProjects.map((prj) => (
                    <option key={prj.id} value={prj.id}>
                      {prj.code} · {prj.title}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  list="misainahub-entraide-projects"
                  value={distProject}
                  onChange={(e) => setDistProject(e.target.value)}
                  placeholder="ex: Action RSE / Programme Social"
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                />
              )}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Activité (ACT-01, 02...)</label>
              <select
                value={distActivityId}
                onChange={(e) => {
                  const aid = e.target.value;
                  setDistActivityId(aid);
                  const act = mealActivities.find((a) => a.id === aid);
                  if (act) {
                    setDistProjectId(act.projectId);
                    setDistProject(act.projectName);
                    if (act.indicatorId && !distMealId) {
                      setDistMealId(act.indicatorId);
                    }
                  }
                }}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                <option value="">-- Sans activité --</option>
                {distFilteredActivities.map((act) => (
                  <option key={act.id} value={act.id}>
                    {act.code} · {act.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Financement / Budget affecté</label>
              <select
                value={distFundingId}
                onChange={(e) => {
                  const id = e.target.value;
                  setDistFundingId(id);
                  const fund = (erpState.fundingSources || []).find((f) => f.id === id);
                  if (fund?.projectName && !distProject) setDistProject(fund.projectName);
                }}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                <option value="">Budget courant / Fonds propres</option>
                {(erpState.fundingSources || []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.reference} · {f.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Indicateur MEAL (optionnel)</label>
              <select
                value={distMealId}
                onChange={(e) => {
                  const id = e.target.value;
                  setDistMealId(id);
                  const ind = (erpState.mealIndicators || []).find((m) => m.id === id);
                  if (ind && !distProject) setDistProject(ind.projectName);
                }}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                <option value="">Sans lien MEAL</option>
                {(erpState.mealIndicators || []).map((ind) => (
                  <option key={ind.id} value={ind.id}>
                    {ind.code} · {ind.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Responsable RH (optionnel)</label>
              <select
                value={distRespEmpId}
                onChange={(e) => setDistRespEmpId(e.target.value)}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                <option value="">Responsable non spécifié</option>
                {erpState.employees.map((em) => (
                  <option key={em.id} value={em.id}>
                    {em.matricule} · {em.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium mb-1">Région / Commune</label>
              <input
                value={distRegion}
                onChange={(e) => setDistRegion(e.target.value)}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Quantité &amp; Unité</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={1}
                  value={distQty}
                  onChange={(e) => setDistQty(e.target.value)}
                  className="w-16 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2 py-2 text-sm font-mono"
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
              <label className="block text-xs font-medium mb-1">Valeur unit. (MGA)</label>
              <input
                type="number"
                min={0}
                value={distUnitVal}
                onChange={(e) => setDistUnitVal(e.target.value)}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Canal (Nature / Paiement)</label>
              <select
                value={distPayMethod}
                onChange={(e) =>
                  setDistPayMethod(
                    e.target.value as NonNullable<EntraideDistribution['paymentMethod']>
                  )
                }
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 py-2 text-sm"
              >
                <option value="MVola">MVola (Finance auto)</option>
                <option value="Orange Money">Orange Money (Finance auto)</option>
                <option value="Airtel Money">Airtel Money (Finance auto)</option>
                <option value="Virement">Virement (Finance auto)</option>
                <option value="Espèces">Espèces (Finance auto)</option>
                <option value="Nature">En nature (Matériel)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Réf. SMS / Bordereau</label>
              <input
                type="text"
                maxLength={64}
                value={distPayRef}
                onChange={(e) => setDistPayRef(e.target.value)}
                placeholder="Optionnel"
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={busyAction === 'add-dist'}
              className="rounded-lg bg-[#c2400c] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
            >
              Enregistrer
            </button>
          </div>
          {distMealId && (
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={distAutoMeal}
                onChange={(e) => setDistAutoMeal(e.target.checked)}
              />
              Incrémenter l’indicateur MEAL dès la clôture de la remise
            </label>
          )}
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
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#706052] dark:text-[#ada393]">
                      <span>{trn.category} · {trn.sessionDate} · {trn.location}</span>
                      {trn.projectName && (
                        <span className="rounded bg-[#124c2a]/10 dark:bg-[#4da46b]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#124c2a] dark:text-[#4da46b]">
                          Projet : {trn.projectName}
                        </span>
                      )}
                      {trn.activityCode && (
                        <span className="rounded bg-[#c2400c]/12 dark:bg-[#ef6c22]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#c2400c] dark:text-[#ef6c22]">
                          {trn.activityCode}
                        </span>
                      )}
                      {trn.mealIndicatorCode && (
                        <span className="rounded border border-[#e9e2d4] dark:border-white/15 px-1.5 py-0.5 font-mono text-[10px]">
                          MEAL : {trn.mealIndicatorCode}
                        </span>
                      )}
                    </div>
                    <h4 className="font-display text-base font-bold">{trn.title}</h4>
                    <div className="text-xs text-[#706052] dark:text-[#ada393]">
                      Formateur : {trn.trainer}
                      {trn.trainerMatricule ? ` (${trn.trainerMatricule})` : ''} · {trn.enrollments.length}/{trn.capacity} inscrits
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
                    {trn.enrollments.slice(0, 6).map((enr) => (
                      <div key={enr.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold">{enr.participantName}</span>
                          {enr.employeeMatricule && (
                            <span className="ml-1 font-mono text-[10px] text-[#706052]">
                              ({enr.employeeMatricule})
                            </span>
                          )}
                          <span className="text-[#706052] dark:text-[#ada393]">
                            {' '}· {enr.participantType || 'Participant'} · {enr.phone}
                            {enr.locality ? ` · ${enr.locality}` : ''}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-right">
                          {enr.amountPaidMga > 0 ? (
                            <span className="text-[#124c2a] dark:text-[#4da46b] font-semibold">
                              {formatMga(enr.amountPaidMga)} · {enr.paymentMethod}
                              {enr.paymentReference ? ` · ${enr.paymentReference}` : ''}
                              {enr.linkedInvoiceNumber ? ` (${enr.linkedInvoiceNumber})` : ''}
                            </span>
                          ) : (
                            <span className="text-[#706052]">Gratuit</span>
                          )}
                          {enr.attendanceStatus === 'Présent / Certifié' ? (
                            <span className="rounded bg-[#124c2a]/15 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[#124c2a] dark:text-[#4da46b]">
                              Certifié
                            </span>
                          ) : canUpdate ? (
                            <button
                              type="button"
                              disabled={busyAction === `cert-${enr.id}`}
                              onClick={() =>
                                void onRunAction(
                                  `cert-${enr.id}`,
                                  `/api/v1/entraide/trainings/${trn.id}/enrollments/${enr.id}`,
                                  'PATCH',
                                  { attendanceStatus: 'Présent / Certifié' }
                                )
                              }
                              className="rounded border border-[#e9e2d4] dark:border-white/15 px-1.5 py-0.5 font-sans text-[10px] font-semibold hover:border-[#124c2a] cursor-pointer"
                            >
                              Certifier présent
                            </button>
                          ) : null}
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
                        <select
                          value={partType}
                          onChange={(e) => {
                            const nextType = e.target.value as NonNullable<
                              EntraideEnrollment['participantType']
                            >;
                            setPartType(nextType);
                            if (nextType !== 'Employé / Personnel RH') setPartEmployeeId('');
                          }}
                          className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-1.5 text-xs"
                        >
                          <option value="Bénéficiaire externe">Bénéficiaire / Public externe</option>
                          <option value="Employé / Personnel RH">Employé / Personnel RH</option>
                          <option value="Partenaire local">Partenaire / Entreprise</option>
                        </select>
                        {partType === 'Employé / Personnel RH' && erpState.employees.length > 0 ? (
                          <select
                            value={partEmployeeId}
                            onChange={(e) => {
                              const empId = e.target.value;
                              setPartEmployeeId(empId);
                              const found = erpState.employees.find((em) => em.id === empId);
                              if (found) setPartName(found.fullName);
                            }}
                            className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-1.5 text-xs"
                          >
                            <option value="">Sélectionner un employé RH...</option>
                            {erpState.employees.map((em) => (
                              <option key={em.id} value={em.id}>
                                {em.matricule} · {em.fullName}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            value={partLocality}
                            onChange={(e) => setPartLocality(e.target.value)}
                            placeholder="Localité / Organisation (optionnel)"
                            className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-1.5 text-xs"
                          />
                        )}
                      </div>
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
                          <div className="flex flex-wrap items-center gap-2">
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
                            <input
                              type="text"
                              maxLength={64}
                              value={partPaymentRef}
                              onChange={(e) => setPartPaymentRef(e.target.value)}
                              placeholder="Réf. SMS / Reçu (optionnel)"
                              className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2.5 py-1.5 text-xs font-mono"
                            />
                          </div>
                        ) : (
                          <span className="text-xs text-[#706052]">Inscription gratuite (0 Ar)</span>
                        )}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEnrollingTrainingId(null);
                              setPartPaymentRef('');
                            }}
                            className="rounded border border-[#e9e2d4] dark:border-white/15 px-2.5 py-1 text-xs cursor-pointer"
                          >
                            Annuler
                          </button>
                          <button
                            type="submit"
                            disabled={busyAction === `enroll-${trn.id}`}
                            className="rounded bg-[#c2400c] text-white px-3 py-1 text-xs font-semibold cursor-pointer"
                          >
                            {trn.isPaid ? 'Inscrire & Encaisser' : 'Valider inscription'}
                          </button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEnrollingTrainingId(trn.id);
                        setPartPaymentRef('');
                      }}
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
          Suivi des Dons, Dotations RSE/Publiques &amp; Distributions ({(erpState.distributions || []).length})
        </h3>

        {(erpState.distributions || []).length === 0 ? (
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center text-sm text-[#706052] dark:text-[#ada393]">
            Aucun don ou distribution enregistré pour le moment.
          </div>
        ) : (
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left">
              <thead>
                <tr className="border-b border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e] text-[#706052] dark:text-[#ada393]">
                  <th className="px-4 py-3 font-medium">Référence</th>
                  <th className="px-4 py-3 font-medium">Opération &amp; Projet</th>
                  <th className="px-4 py-3 font-medium">Bénéficiaire · Canal</th>
                  <th className="px-4 py-3 font-medium text-right">Quantité</th>
                  <th className="px-4 py-3 font-medium text-right">Valeur totale</th>
                  <th className="px-4 py-3 font-medium text-right">État / Action</th>
                </tr>
              </thead>
              <PaginatedTableBody columnCount={6} resetKey={erpState.distributions?.length ?? 0}>
                {(erpState.distributions || []).map((dist) => (
                  <tr key={dist.id}>
                    <td className="px-4 py-3 font-mono font-semibold">
                      <div>{dist.reference}</div>
                      {dist.linkedExpenseRef && (
                        <div className="text-[10px] text-[#124c2a] dark:text-[#4da46b]">
                          Finance : {dist.linkedExpenseRef}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{dist.itemName}</div>
                      <div className="text-xs text-[#706052] dark:text-[#ada393]">
                        {dist.distributionType || dist.category} · {dist.distributionDate}
                      </div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {dist.projectName && (
                          <span className="rounded bg-[#124c2a]/10 dark:bg-[#4da46b]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#124c2a] dark:text-[#4da46b]">
                            {dist.projectName}
                          </span>
                        )}
                        {dist.activityCode && (
                          <span className="rounded bg-[#c2400c]/12 dark:bg-[#ef6c22]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#c2400c] dark:text-[#ef6c22]">
                            {dist.activityCode}
                          </span>
                        )}
                        {dist.mealIndicatorCode && (
                          <span className="rounded border border-[#e9e2d4] dark:border-white/15 px-1.5 py-0.5 font-mono text-[10px]">
                            MEAL : {dist.mealIndicatorCode}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium">{dist.beneficiaryGroup}</div>
                      <div className="text-[#706052] dark:text-[#ada393]">
                        {dist.region}
                        {dist.paymentMethod ? ` · ${dist.paymentMethod}` : ''}
                        {dist.paymentReference ? ` · ${dist.paymentReference}` : ''}
                      </div>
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
              </PaginatedTableBody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

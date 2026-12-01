import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  FolderKanban,
  Gauge,
  MessageSquarePlus,
  Plus,
  Target,
} from 'lucide-react';
import type {
  ErpStatePayload,
  KanbanTask,
  MealAccountabilityLog,
  MealIndicator,
} from '../types/erp';

interface ProjectsMealModuleProps {
  erpState: ErpStatePayload;
  activeMemberName: string;
  canCreate: boolean;
  canUpdate: boolean;
  busyAction: string | null;
  onRunAction: (
    key: string,
    url: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>
  ) => Promise<void>;
}

type MealTab = 'indicators' | 'kanban' | 'learning';

export function computeIndicatorProgress(ind: MealIndicator): number {
  const span = ind.targetValue - ind.baselineValue;
  if (span === 0) {
    return ind.actualValue >= ind.targetValue ? 100 : 0;
  }
  const raw = ((ind.actualValue - ind.baselineValue) / span) * 100;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export const ProjectsMealModule: React.FC<ProjectsMealModuleProps> = ({
  erpState,
  activeMemberName,
  canCreate,
  canUpdate,
  busyAction,
  onRunAction,
}) => {
  const [activeTab, setActiveTab] = useState<MealTab>('indicators');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');

  // New MEAL indicator form
  const [showIndicatorForm, setShowIndicatorForm] = useState(false);
  const [indProject, setIndProject] = useState('Programme Résilience');
  const [indCode, setIndCode] = useState('');
  const [indTitle, setIndTitle] = useState('');
  const [indLevel, setIndLevel] = useState<MealIndicator['logicalLevel']>('Produit (Output)');
  const [indUnit, setIndUnit] = useState('%');
  const [indBaseline, setIndBaseline] = useState('20');
  const [indBaselineDate, setIndBaselineDate] = useState(new Date().toISOString().slice(0, 10));
  const [indTarget, setIndTarget] = useState('85');
  const [indActual, setIndActual] = useState('20');
  const [indSource, setIndSource] = useState('Enquête ménage & fiches de présence');
  const [indFreq, setIndFreq] = useState<MealIndicator['frequency']>('Trimestrielle');
  const [indResponsible, setIndResponsible] = useState(activeMemberName || 'Responsable MEAL');

  // Inline measurement editor
  const [editingIndicatorId, setEditingIndicatorId] = useState<string | null>(null);
  const [editActual, setEditActual] = useState('');
  const [editBaseline, setEditBaseline] = useState('');
  const [editTarget, setEditTarget] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Kanban task linked to MEAL
  const [taskProject, setTaskProject] = useState('Programme Résilience');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskLevel, setTaskLevel] = useState('Activité');
  const [taskIndicatorCode, setTaskIndicatorCode] = useState('');

  // Accountability & Learning log form
  const [showLogForm, setShowLogForm] = useState(false);
  const [logProject, setLogProject] = useState('Programme Résilience');
  const [logType, setLogType] = useState<MealAccountabilityLog['logType']>('Retour bénéficiaire');
  const [logChannel, setLogChannel] = useState('Boîte à suggestions / Visite terrain');
  const [logSummary, setLogSummary] = useState('');
  const [logAction, setLogAction] = useState('');

  const indicators = erpState.mealIndicators || [];
  const mealLogs = erpState.mealLogs || [];
  const tasks = erpState.tasks || [];

  const projectNames = useMemo(() => {
    const names = new Set<string>();
    indicators.forEach((i) => names.add(i.projectName));
    tasks.forEach((t) => names.add(t.projectName));
    mealLogs.forEach((l) => names.add(l.projectName));
    return Array.from(names);
  }, [indicators, tasks, mealLogs]);

  const filteredIndicators = useMemo(
    () =>
      projectFilter === 'ALL'
        ? indicators
        : indicators.filter((i) => i.projectName === projectFilter),
    [indicators, projectFilter]
  );

  const filteredTasks = useMemo(
    () => (projectFilter === 'ALL' ? tasks : tasks.filter((t) => t.projectName === projectFilter)),
    [tasks, projectFilter]
  );

  const filteredLogs = useMemo(
    () =>
      projectFilter === 'ALL'
        ? mealLogs
        : mealLogs.filter((l) => l.projectName === projectFilter),
    [mealLogs, projectFilter]
  );

  const mealStats = useMemo(() => {
    const totalInd = filteredIndicators.length;
    const avgProgress =
      totalInd === 0
        ? 0
        : Math.round(
            filteredIndicators.reduce((acc, item) => acc + computeIndicatorProgress(item), 0) /
              totalInd
          );
    const baselineDefined = filteredIndicators.filter(
      (i) => Boolean(i.baselineDate) && Number.isFinite(i.baselineValue)
    ).length;
    const targetReached = filteredIndicators.filter(
      (i) => computeIndicatorProgress(i) >= 100
    ).length;
    const doneTasks = filteredTasks.filter((t) => t.columnStatus === 'done').length;
    const openLogs = filteredLogs.filter((l) => l.status !== 'Clôturé').length;
    return { totalInd, avgProgress, baselineDefined, targetReached, doneTasks, openLogs };
  }, [filteredIndicators, filteredTasks, filteredLogs]);

  const handleCreateIndicator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!indTitle.trim() || !indProject.trim()) return;
    await onRunAction('add-meal-ind', '/api/v1/projects/meal/indicators', 'POST', {
      code: indCode.trim() || undefined,
      projectName: indProject.trim(),
      title: indTitle.trim(),
      logicalLevel: indLevel,
      unit: indUnit.trim() || '%',
      baselineValue: Number(indBaseline || 0),
      baselineDate: indBaselineDate,
      targetValue: Number(indTarget || 100),
      actualValue: Number(indActual || indBaseline || 0),
      verificationSource: indSource.trim(),
      frequency: indFreq,
      responsible: indResponsible.trim() || activeMemberName,
    });
    setIndCode('');
    setIndTitle('');
    setShowIndicatorForm(false);
  };

  const openMeasurementEditor = (ind: MealIndicator) => {
    setEditingIndicatorId(ind.id);
    setEditActual(String(ind.actualValue));
    setEditBaseline(String(ind.baselineValue));
    setEditTarget(String(ind.targetValue));
    setEditNotes(ind.notes || '');
  };

  const handleSaveMeasurement = async (e: React.FormEvent, indicatorId: string) => {
    e.preventDefault();
    await onRunAction(
      `upd-meal-${indicatorId}`,
      `/api/v1/projects/meal/indicators/${indicatorId}`,
      'PATCH',
      {
        actualValue: Number(editActual),
        baselineValue: Number(editBaseline),
        targetValue: Number(editTarget),
        notes: editNotes.trim(),
      }
    );
    setEditingIndicatorId(null);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    await onRunAction('add-task', '/api/v1/projects/tasks', 'POST', {
      projectName: taskProject.trim() || 'Programme MEAL',
      title: taskTitle.trim(),
      assignee: activeMemberName || 'Équipe',
      priority: 'Normale',
      logicalLevel: taskLevel,
      indicatorCode: taskIndicatorCode || undefined,
    });
    setTaskTitle('');
  };

  const handleCreateLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logSummary.trim() || !logProject.trim()) return;
    await onRunAction('add-meal-log', '/api/v1/projects/meal/logs', 'POST', {
      projectName: logProject.trim(),
      logType,
      channel: logChannel.trim(),
      summary: logSummary.trim(),
      correctiveAction: logAction.trim(),
    });
    setLogSummary('');
    setLogAction('');
    setShowLogForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Section Header — keep title intact per user requirement */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">Projets, Sprints &amp; Kanban</h2>
          <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
            Suivi-Évaluation MEAL (Indicateurs, Baseline, Cibles, Redevabilité &amp; Apprentissage) dans l’espace {erpState.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            aria-label="Filtrer par projet"
            className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">Tous les projets ({projectNames.length})</option>
            {projectNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          {canCreate && activeTab === 'indicators' && (
            <button
              type="button"
              onClick={() => setShowIndicatorForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-3.5 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nouvel indicateur MEAL
            </button>
          )}

          {canCreate && activeTab === 'learning' && (
            <button
              type="button"
              onClick={() => setShowLogForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#124c2a] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              Enregistrer un retour / leçon
            </button>
          )}
        </div>
      </div>

      {/* MEAL Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
          <div className="flex items-center justify-between text-xs text-[#706052] dark:text-[#ada393]">
            <span>Indicateurs &amp; Baselines</span>
            <Target className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
            {mealStats.totalInd}
          </div>
          <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
            {mealStats.baselineDefined} baseline(s) documentée(s)
          </div>
        </div>

        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
          <div className="flex items-center justify-between text-xs text-[#706052] dark:text-[#ada393]">
            <span>Atteinte moyenne vs Cible</span>
            <Gauge className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
            {mealStats.avgProgress}%
          </div>
          <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
            {mealStats.targetReached} cible(s) atteinte(s) à 100%
          </div>
        </div>

        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
          <div className="flex items-center justify-between text-xs text-[#706052] dark:text-[#ada393]">
            <span>Activités Kanban</span>
            <FolderKanban className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
            {filteredTasks.length}
          </div>
          <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
            {mealStats.doneTasks} terminée(s) sur le terrain
          </div>
        </div>

        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
          <div className="flex items-center justify-between text-xs text-[#706052] dark:text-[#ada393]">
            <span>Redevabilité &amp; Apprentissage</span>
            <ClipboardCheck className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
            {filteredLogs.length}
          </div>
          <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
            {mealStats.openLogs} action(s) ouverte(s)
          </div>
        </div>
      </div>

      {/* MEAL Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#e9e2d4] dark:border-white/10 pb-3">
        {(
          [
            { id: 'indicators', label: `Cadre MEAL, Baseline & Cibles (${filteredIndicators.length})` },
            { id: 'kanban', label: `Activités Kanban (${filteredTasks.length})` },
            { id: 'learning', label: `Redevabilité & Apprentissage (${filteredLogs.length})` },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#24180f] text-[#fefcf4] dark:bg-[#ef6c22] dark:text-[#1a0b05]'
                  : 'bg-[#fcf7e8] dark:bg-[#1e1712] text-[#706052] dark:text-[#ada393] hover:text-[#24180f] dark:hover:text-[#f6f2e7] border border-[#e9e2d4] dark:border-white/10'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: MEAL INDICATORS, BASELINE & TARGETS */}
      {activeTab === 'indicators' && (
        <div className="space-y-5">
          {showIndicatorForm && canCreate && (
            <form
              onSubmit={handleCreateIndicator}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
            >
              <div className="text-sm font-bold">
                Définir un indicateur MEAL (Baseline, Cible &amp; Source de vérification)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Projet / Programme</label>
                  <input
                    required
                    value={indProject}
                    onChange={(e) => setIndProject(e.target.value)}
                    placeholder="ex: Programme Eau & Santé"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Code indicateur (optionnel)</label>
                  <input
                    value={indCode}
                    onChange={(e) => setIndCode(e.target.value)}
                    placeholder="ex: IND-01"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Niveau Cadre Logique</label>
                  <select
                    value={indLevel}
                    onChange={(e) => setIndLevel(e.target.value as MealIndicator['logicalLevel'])}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  >
                    <option value="Impact">Impact</option>
                    <option value="Effet (Outcome)">Effet (Outcome)</option>
                    <option value="Produit (Output)">Produit (Output)</option>
                    <option value="Activité">Activité</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Fréquence de collecte</label>
                  <select
                    value={indFreq}
                    onChange={(e) => setIndFreq(e.target.value as MealIndicator['frequency'])}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  >
                    <option value="Mensuelle">Mensuelle</option>
                    <option value="Trimestrielle">Trimestrielle</option>
                    <option value="Semestrielle">Semestrielle</option>
                    <option value="Annuelle">Annuelle</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium mb-1">Intitulé de l’indicateur</label>
                  <input
                    required
                    value={indTitle}
                    onChange={(e) => setIndTitle(e.target.value)}
                    placeholder="ex: Taux de ménages ayant accès à l’eau potable"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Unité</label>
                  <input
                    required
                    value={indUnit}
                    onChange={(e) => setIndUnit(e.target.value)}
                    placeholder="%, ménages, kits..."
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Valeur Baseline</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={indBaseline}
                    onChange={(e) => setIndBaseline(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Date Baseline</label>
                  <input
                    type="date"
                    required
                    value={indBaselineDate}
                    onChange={(e) => setIndBaselineDate(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium mb-1">Valeur Cible (Target)</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={indTarget}
                    onChange={(e) => setIndTarget(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Réalisé initial</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={indActual}
                    onChange={(e) => setIndActual(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium mb-1">Source de vérification (MoV)</label>
                  <input
                    required
                    value={indSource}
                    onChange={(e) => setIndSource(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyAction === 'add-meal-ind'}
                  className="rounded-lg bg-[#124c2a] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
                >
                  Enregistrer l’indicateur
                </button>
              </div>
            </form>
          )}

          {filteredIndicators.length === 0 ? (
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center space-y-2">
              <p className="text-sm font-medium">
                Aucun indicateur MEAL enregistré dans l’espace {erpState.name}.
              </p>
              <p className="text-xs text-[#706052] dark:text-[#ada393]">
                Définissez vos indicateurs d’Impact, Effet ou Produit avec leur valeur de référence (Baseline), cible et source de vérification.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredIndicators.map((ind) => {
                const progress = computeIndicatorProgress(ind);
                const isEditing = editingIndicatorId === ind.id;
                return (
                  <div
                    key={ind.id}
                    className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                          <span className="font-bold text-[#c2400c] dark:text-[#ef6c22]">
                            {ind.code}
                          </span>
                          <span className="text-[#706052] dark:text-[#ada393]">·</span>
                          <span className="font-semibold text-[#124c2a] dark:text-[#4da46b]">
                            {ind.logicalLevel}
                          </span>
                          <span className="text-[#706052] dark:text-[#ada393]">·</span>
                          <span className="text-[#706052] dark:text-[#ada393]">{ind.projectName}</span>
                          <span className="text-[#706052] dark:text-[#ada393]">·</span>
                          <span className="text-[#706052] dark:text-[#ada393]">{ind.frequency}</span>
                        </div>
                        <h3 className="text-sm sm:text-base font-bold leading-snug">{ind.title}</h3>
                        <p className="text-xs text-[#706052] dark:text-[#ada393]">
                          Source de vérification : {ind.verificationSource} · Responsable : {ind.responsible}
                        </p>
                        {ind.notes && (
                          <p className="text-xs italic text-[#706052] dark:text-[#ada393]">
                            Note terrain : {ind.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="grid grid-cols-3 gap-3 text-right font-mono text-xs tabular-nums">
                          <div className="rounded-lg bg-[#fcf7e8] dark:bg-[#18120e] px-3 py-2 border border-[#e9e2d4] dark:border-white/10">
                            <div className="text-[10px] uppercase text-[#706052] dark:text-[#ada393]">
                              Baseline ({ind.baselineDate})
                            </div>
                            <div className="font-bold mt-0.5">
                              {ind.baselineValue} {ind.unit}
                            </div>
                          </div>
                          <div className="rounded-lg bg-[#fcf7e8] dark:bg-[#18120e] px-3 py-2 border border-[#e9e2d4] dark:border-white/10">
                            <div className="text-[10px] uppercase text-[#706052] dark:text-[#ada393]">
                              Réalisé ({ind.lastMeasuredAt})
                            </div>
                            <div className="font-bold text-[#c2400c] dark:text-[#ef6c22] mt-0.5">
                              {ind.actualValue} {ind.unit}
                            </div>
                          </div>
                          <div className="rounded-lg bg-[#fcf7e8] dark:bg-[#18120e] px-3 py-2 border border-[#e9e2d4] dark:border-white/10">
                            <div className="text-[10px] uppercase text-[#706052] dark:text-[#ada393]">
                              Cible
                            </div>
                            <div className="font-bold text-[#124c2a] dark:text-[#4da46b] mt-0.5">
                              {ind.targetValue} {ind.unit}
                            </div>
                          </div>
                        </div>

                        {canUpdate && (
                          <button
                            type="button"
                            onClick={() =>
                              isEditing ? setEditingIndicatorId(null) : openMeasurementEditor(ind)
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 px-3 py-2 text-xs font-semibold hover:border-[#c2400c] cursor-pointer whitespace-nowrap"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            {isEditing ? 'Fermer' : 'Saisir mesure'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Progress bar vs Baseline -> Target */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#706052] dark:text-[#ada393]">
                          Progression depuis la Baseline vers la Cible
                        </span>
                        <span className="font-mono font-bold tabular-nums">{progress}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#fcf7e8] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/10 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            progress >= 80
                              ? 'bg-[#124c2a] dark:bg-[#4da46b]'
                              : progress >= 40
                                ? 'bg-[#ef6c22]'
                                : 'bg-[#c2400c]'
                          }`}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>

                    {isEditing && canUpdate && (
                      <form
                        onSubmit={(e) => handleSaveMeasurement(e, ind.id)}
                        className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8]/60 dark:bg-[#18120e] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                      >
                        <div>
                          <label className="block text-xs font-medium mb-1">
                            Nouveau réalisé ({ind.unit})
                          </label>
                          <input
                            type="number"
                            step="any"
                            required
                            value={editActual}
                            onChange={(e) => setEditActual(e.target.value)}
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">
                            Baseline ({ind.unit})
                          </label>
                          <input
                            type="number"
                            step="any"
                            required
                            value={editBaseline}
                            onChange={(e) => setEditBaseline(e.target.value)}
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">
                            Cible ({ind.unit})
                          </label>
                          <input
                            type="number"
                            step="any"
                            required
                            value={editTarget}
                            onChange={(e) => setEditTarget(e.target.value)}
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Observation collecte</label>
                          <input
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            placeholder="Commentaire terrain..."
                            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-3 py-2 text-sm"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={busyAction === `upd-meal-${ind.id}`}
                          className="rounded-lg bg-[#124c2a] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
                        >
                          Actualiser
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: KANBAN ACTIVITIES LINKED TO MEAL INDICATORS */}
      {activeTab === 'kanban' && (
        <div className="space-y-5">
          {canCreate && (
            <form
              onSubmit={handleCreateTask}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4 flex flex-wrap items-end gap-3"
            >
              <div>
                <label className="block text-xs font-medium mb-1">Projet / Programme</label>
                <input
                  value={taskProject}
                  onChange={(e) => setTaskProject(e.target.value)}
                  className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs w-44"
                  placeholder="Projet"
                />
              </div>
              <div className="flex-1 min-w-[200px]">
                <label className="block text-xs font-medium mb-1">Activité terrain / Livrable</label>
                <input
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs"
                  placeholder="ex: Enquête baseline ménages Fokontany..."
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Niveau logique</label>
                <select
                  value={taskLevel}
                  onChange={(e) => setTaskLevel(e.target.value)}
                  className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs"
                >
                  <option value="Activité">Activité</option>
                  <option value="Produit (Output)">Produit (Output)</option>
                  <option value="Effet (Outcome)">Effet (Outcome)</option>
                  <option value="Collecte Baseline">Collecte Baseline</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Indicateur MEAL lié</label>
                <select
                  value={taskIndicatorCode}
                  onChange={(e) => setTaskIndicatorCode(e.target.value)}
                  className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs font-mono"
                >
                  <option value="">Aucun</option>
                  {indicators.map((ind) => (
                    <option key={ind.id} value={ind.code}>
                      {ind.code} · {ind.title.slice(0, 28)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={busyAction === 'add-task'}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter l’activité
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {(
              [
                { id: 'todo', label: 'À faire' },
                { id: 'in_progress', label: 'En cours' },
                { id: 'review', label: 'En revue / Vérif.' },
                { id: 'done', label: 'Terminé' },
              ] as const
            ).map((col, colIdx, arr) => {
              const colTasks = filteredTasks.filter((t) => t.columnStatus === col.id);
              return (
                <div
                  key={col.id}
                  className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8]/70 dark:bg-[#18120e] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>{col.label}</span>
                    <span className="font-mono text-[#706052] dark:text-[#ada393]">
                      {colTasks.length}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {colTasks.map((task: KanbanTask) => (
                      <div
                        key={task.id}
                        className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-3.5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-mono text-[#706052] dark:text-[#ada393]">
                          <span>
                            {task.projectName} · {task.priority}
                          </span>
                          {task.indicatorCode && (
                            <span className="font-bold text-[#c2400c] dark:text-[#ef6c22]">
                              {task.indicatorCode}
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-semibold leading-snug">{task.title}</div>
                        {task.logicalLevel && (
                          <div className="text-[11px] text-[#124c2a] dark:text-[#4da46b] font-medium">
                            {task.logicalLevel}
                          </div>
                        )}
                        <div className="flex items-center justify-between pt-2 border-t border-[#e9e2d4] dark:border-white/10 text-[11px] text-[#706052] dark:text-[#ada393]">
                          <span>{task.assignee}</span>
                          {canUpdate && (
                            <div className="flex items-center gap-1">
                              {colIdx > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onRunAction(
                                      task.id,
                                      `/api/v1/projects/tasks/${task.id}`,
                                      'PATCH',
                                      { columnStatus: arr[colIdx - 1].id }
                                    )
                                  }
                                  className="p-1 rounded border border-[#e9e2d4] dark:border-white/15 hover:border-[#c2400c] cursor-pointer"
                                  title="Reculer"
                                >
                                  <ArrowLeft className="w-3 h-3" />
                                </button>
                              )}
                              {colIdx < arr.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onRunAction(
                                      task.id,
                                      `/api/v1/projects/tasks/${task.id}`,
                                      'PATCH',
                                      { columnStatus: arr[colIdx + 1].id }
                                    )
                                  }
                                  className="p-1 rounded border border-[#e9e2d4] dark:border-white/15 hover:border-[#c2400c] cursor-pointer"
                                  title="Avancer"
                                >
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: ACCOUNTABILITY & LEARNING */}
      {activeTab === 'learning' && (
        <div className="space-y-5">
          {showLogForm && canCreate && (
            <form
              onSubmit={handleCreateLog}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
            >
              <div className="text-sm font-bold">
                Nouvelle fiche Redevabilité &amp; Apprentissage (Accountability &amp; Learning)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Projet / Programme</label>
                  <input
                    required
                    value={logProject}
                    onChange={(e) => setLogProject(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Type de retour</label>
                  <select
                    value={logType}
                    onChange={(e) =>
                      setLogType(e.target.value as MealAccountabilityLog['logType'])
                    }
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  >
                    <option value="Retour bénéficiaire">Retour bénéficiaire</option>
                    <option value="Leçon apprise">Leçon apprise</option>
                    <option value="Évaluation terrain">Évaluation terrain</option>
                    <option value="Plainte / Correction">Plainte / Correction</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Canal de collecte</label>
                  <input
                    required
                    value={logChannel}
                    onChange={(e) => setLogChannel(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Constat / Synthèse</label>
                  <textarea
                    required
                    rows={2}
                    value={logSummary}
                    onChange={(e) => setLogSummary(e.target.value)}
                    placeholder="Décrivez le retour des bénéficiaires ou l’apprentissage terrain..."
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Action corrective décidée</label>
                  <textarea
                    rows={2}
                    value={logAction}
                    onChange={(e) => setLogAction(e.target.value)}
                    placeholder="Ajustement opérationnel ou suivi à appliquer..."
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busyAction === 'add-meal-log'}
                className="rounded-lg bg-[#124c2a] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
              >
                Enregistrer la fiche MEAL
              </button>
            </form>
          )}

          {filteredLogs.length === 0 ? (
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center text-sm text-[#706052] dark:text-[#ada393]">
              Aucun retour bénéficiaire ou leçon apprise enregistré pour le moment.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                      <span className="font-bold text-[#c2400c] dark:text-[#ef6c22]">
                        {log.reference}
                      </span>
                      <span className="text-[#706052] dark:text-[#ada393]">·</span>
                      <span className="font-semibold">{log.logType}</span>
                      <span className="text-[#706052] dark:text-[#ada393]">·</span>
                      <span className="text-[#706052] dark:text-[#ada393]">{log.projectName}</span>
                      <span className="text-[#706052] dark:text-[#ada393]">·</span>
                      <span className="text-[#706052] dark:text-[#ada393]">{log.recordedAt}</span>
                    </div>
                    <p className="text-sm font-medium">{log.summary}</p>
                    <p className="text-xs text-[#706052] dark:text-[#ada393]">
                      Action corrective : {log.correctiveAction} · Canal : {log.channel}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {log.status === 'Clôturé' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#124c2a] dark:text-[#4da46b]">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Clôturé
                      </span>
                    ) : canUpdate ? (
                      <select
                        value={log.status}
                        onChange={(e) =>
                          void onRunAction(
                            log.id,
                            `/api/v1/projects/meal/logs/${log.id}`,
                            'PATCH',
                            { status: e.target.value }
                          )
                        }
                        className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-1.5 text-xs font-semibold"
                      >
                        <option value="Ouvert">Ouvert</option>
                        <option value="En traitement">En traitement</option>
                        <option value="Clôturé">Clôturé</option>
                      </select>
                    ) : (
                      <span className="font-mono text-xs text-[#706052]">{log.status}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

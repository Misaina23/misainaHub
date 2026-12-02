import React, { useMemo, useState } from 'react';
import { PaginatedTableBody } from './PaginatedTableBody';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  FileCheck2,
  FileText,
  FolderKanban,
  Gauge,
  Landmark,
  Layers,
  ListChecks,
  MessageSquarePlus,
  PenTool,
  Plus,
  Receipt,
  Scale,
  Target,
  Wallet,
} from 'lucide-react';
import type {
  ErpStatePayload,
  KanbanTask,
  MealAccountabilityLog,
  MealActivity,
  MealActivityReport,
  MealIndicator,
  MealProject,
} from '../types/erp';
import { formatMga } from '../utils/madagascarTax';
import {
  computeProjectEffortSummary,
  isProjectMilestoneOverdue,
} from '../utils/projectMetrics';

interface ProjectsMealModuleProps {
  erpState: ErpStatePayload;
  activeMemberName: string;
  hasFinanceModule?: boolean;
  hasSalesModule?: boolean;
  hasEntraideModule?: boolean;
  hasDocumentsModule?: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canUpdateFinance?: boolean;
  canApproveSales?: boolean;
  busyAction: string | null;
  onRunAction: (
    key: string,
    url: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>
  ) => Promise<void>;
  onNavigateSection?: (section: 'finance' | 'sales' | 'entraide' | 'documents') => void;
}

type MealTab = 'structure' | 'indicators' | 'report' | 'kanban' | 'learning' | 'budget' | 'operations';

export function computeIndicatorProgress(ind: MealIndicator): number {
  const span = ind.targetValue - ind.baselineValue;
  if (span === 0) {
    return ind.actualValue >= ind.targetValue ? 100 : 0;
  }
  const raw = ((ind.actualValue - ind.baselineValue) / span) * 100;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

function escapeHtml(raw: string | number | undefined | null): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const ProjectsMealModule: React.FC<ProjectsMealModuleProps> = ({
  erpState,
  activeMemberName,
  hasFinanceModule = true,
  hasSalesModule = true,
  hasEntraideModule = true,
  hasDocumentsModule = false,
  canCreate,
  canUpdate,
  canUpdateFinance = false,
  canApproveSales = false,
  busyAction,
  onRunAction,
  onNavigateSection,
}) => {
  const [activeTab, setActiveTab] = useState<MealTab>('structure');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // --- Structured MEAL Projects & Activities ---
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [prjCode, setPrjCode] = useState('');
  const [prjTitle, setPrjTitle] = useState('');
  const [prjDonor, setPrjDonor] = useState('Fonds propres / Partenaire');
  const [prjZone, setPrjZone] = useState(erpState.city || 'Antananarivo');
  const [prjManager, setPrjManager] = useState(activeMemberName || 'Chef de projet');
  const [prjStartDate, setPrjStartDate] = useState(todayIso);
  const [prjEndDate, setPrjEndDate] = useState('');
  const [prjBudget, setPrjBudget] = useState('15000000');
  const [prjObjective, setPrjObjective] = useState('');
  const [timeProjectId, setTimeProjectId] = useState('');
  const [timeDate, setTimeDate] = useState(todayIso);
  const [timeHours, setTimeHours] = useState('1');
  const [timeHourlyCost, setTimeHourlyCost] = useState('0');
  const [timeDescription, setTimeDescription] = useState('');
  const [milestoneProjectId, setMilestoneProjectId] = useState('');
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneDueDate, setMilestoneDueDate] = useState(todayIso);
  const [milestoneResponsible, setMilestoneResponsible] = useState(activeMemberName || '');
  const [milestoneNotes, setMilestoneNotes] = useState('');

  // Inline New Activity under a Project
  const [activityFormProjectId, setActivityFormProjectId] = useState<string | null>(null);
  const [actCode, setActCode] = useState('');
  const [actTitle, setActTitle] = useState('');
  const [actLevel, setActLevel] = useState<MealActivity['logicalLevel']>('Activité');
  const [actIndicatorId, setActIndicatorId] = useState('');
  const [actTarget, setActTarget] = useState('50');
  const [actUnit, setActUnit] = useState('participants');
  const [actResponsible, setActResponsible] = useState(activeMemberName || 'Équipe terrain');
  const [actDueDate, setActDueDate] = useState('');
  const [actDescription, setActDescription] = useState('');

  // Inline Activity Report (from an Activity card or standalone inside Report tab)
  const [inlineReportActivity, setInlineReportActivity] = useState<MealActivity | null>(null);
  const [rptProjectId, setRptProjectId] = useState('');
  const [rptActivityId, setRptActivityId] = useState('');
  const [rptIndicatorId, setRptIndicatorId] = useState('');
  const [rptTitle, setRptTitle] = useState('');
  const [rptDate, setRptDate] = useState(todayIso);
  const [rptPeriod, setRptPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [rptParticipants, setRptParticipants] = useState('0');
  const [rptUnitsDelivered, setRptUnitsDelivered] = useState('0');
  const [rptSummary, setRptSummary] = useState('');
  const [rptChallenges, setRptChallenges] = useState('');
  const [rptRecommendations, setRptRecommendations] = useState('');
  const [rptAutoSync, setRptAutoSync] = useState(true);
  const [rptSendToDocs, setRptSendToDocs] = useState(false);

  // Inline payment / tranche state inside Budget tab
  const [trancheFundId, setTrancheFundId] = useState<string | null>(null);
  const [trancheAmt, setTrancheAmt] = useState('');
  const [tranchePayRef, setTranchePayRef] = useState('');
  const [invPayMethod, setInvPayMethod] = useState<
    Record<string, 'MVola' | 'Orange Money' | 'Airtel Money' | 'Virement' | 'Espèces'>
  >({});
  const [invPayRef, setInvPayRef] = useState<Record<string, string>>({});
  const [expPayRef, setExpPayRef] = useState<Record<string, string>>({});

  // New MEAL indicator form
  const [showIndicatorForm, setShowIndicatorForm] = useState(false);
  const [indProjectId, setIndProjectId] = useState('');
  const [indProject, setIndProject] = useState('Programme Résilience');
  const [indCode, setIndCode] = useState('');
  const [indTitle, setIndTitle] = useState('');
  const [indLevel, setIndLevel] = useState<MealIndicator['logicalLevel']>('Produit (Output)');
  const [indUnit, setIndUnit] = useState('%');
  const [indBaseline, setIndBaseline] = useState('20');
  const [indBaselineDate, setIndBaselineDate] = useState(todayIso);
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
  const [taskProjectId, setTaskProjectId] = useState('');
  const [taskProject, setTaskProject] = useState('Programme Résilience');
  const [taskActivityId, setTaskActivityId] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskLevel, setTaskLevel] = useState('Activité');
  const [taskIndicatorCode, setTaskIndicatorCode] = useState('');

  // Accountability & Learning log form
  const [showLogForm, setShowLogForm] = useState(false);
  const [logProjectId, setLogProjectId] = useState('');
  const [logProject, setLogProject] = useState('Programme Résilience');
  const [logActivityId, setLogActivityId] = useState('');
  const [logType, setLogType] = useState<MealAccountabilityLog['logType']>('Retour bénéficiaire');
  const [logChannel, setLogChannel] = useState('Boîte à suggestions / Visite terrain');
  const [logSummary, setLogSummary] = useState('');
  const [logAction, setLogAction] = useState('');

  const mealProjects = erpState.mealProjects || [];
  const projectTimeEntries = erpState.projectTimeEntries || [];
  const projectMilestones = erpState.projectMilestones || [];
  const mealActivities = erpState.mealActivities || [];
  const mealActivityReports = erpState.mealActivityReports || [];
  const indicators = erpState.mealIndicators || [];
  const mealLogs = erpState.mealLogs || [];
  const tasks = erpState.tasks || [];
  const fundingSources = erpState.fundingSources || [];
  const financeExpenses = erpState.financeExpenses || [];
  const contracts = erpState.contracts || [];
  const invoices = erpState.invoices || [];
  const trainings = erpState.trainings || [];
  const distributions = erpState.distributions || [];

  const projectNames = useMemo(() => {
    const names = new Set<string>();
    mealProjects.forEach((p) => names.add(p.title));
    indicators.forEach((i) => names.add(i.projectName));
    tasks.forEach((t) => names.add(t.projectName));
    mealLogs.forEach((l) => names.add(l.projectName));
    mealActivityReports.forEach((r) => names.add(r.projectName));
    fundingSources.forEach((f) => {
      if (f.projectName) names.add(f.projectName);
    });
    financeExpenses.forEach((e) => {
      if (e.projectName) names.add(e.projectName);
    });
    contracts.forEach((c) => {
      if (c.projectName) names.add(c.projectName);
    });
    invoices.forEach((inv) => {
      if (inv.projectName) names.add(inv.projectName);
    });
    trainings.forEach((t) => {
      if (t.projectName) names.add(t.projectName);
    });
    distributions.forEach((d) => {
      if (d.projectName) names.add(d.projectName);
    });
    return Array.from(names);
  }, [
    mealProjects,
    indicators,
    tasks,
    mealLogs,
    mealActivityReports,
    fundingSources,
    financeExpenses,
    contracts,
    invoices,
    trainings,
    distributions,
  ]);

  const filteredProjects = useMemo(
    () =>
      projectFilter === 'ALL'
        ? mealProjects
        : mealProjects.filter((p) => p.title === projectFilter),
    [mealProjects, projectFilter]
  );

  const filteredTimeEntries = useMemo(
    () =>
      projectFilter === 'ALL'
        ? projectTimeEntries
        : projectTimeEntries.filter((entry) => entry.projectName === projectFilter),
    [projectTimeEntries, projectFilter]
  );
  const filteredMilestones = useMemo(
    () =>
      projectFilter === 'ALL'
        ? projectMilestones
        : projectMilestones.filter((milestone) => milestone.projectName === projectFilter),
    [projectMilestones, projectFilter]
  );
  const projectEffortRows = useMemo(
    () =>
      filteredProjects.map((project) => {
        return {
          project,
          ...computeProjectEffortSummary(project, projectTimeEntries, financeExpenses, invoices),
          milestones: projectMilestones.filter((milestone) => milestone.projectId === project.id),
        };
      }),
    [filteredProjects, projectTimeEntries, projectMilestones, financeExpenses, invoices]
  );

  const filteredActivities = useMemo(
    () =>
      projectFilter === 'ALL'
        ? mealActivities
        : mealActivities.filter((a) => a.projectName === projectFilter),
    [mealActivities, projectFilter]
  );

  const filteredReports = useMemo(
    () =>
      projectFilter === 'ALL'
        ? mealActivityReports
        : mealActivityReports.filter((r) => r.projectName === projectFilter),
    [mealActivityReports, projectFilter]
  );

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

  const baselineComparisonRows = useMemo(() => {
    return filteredIndicators.map((ind) => {
      const linkedActivities = mealActivities.filter(
        (a) => a.indicatorId === ind.id || a.indicatorCode === ind.code
      );
      const linkedActivityIds = new Set(linkedActivities.map((a) => a.id));

      const linkedTrainings = trainings.filter(
        (t) =>
          t.mealIndicatorId === ind.id ||
          t.mealIndicatorCode === ind.code ||
          (t.activityId && linkedActivityIds.has(t.activityId))
      );
      const certifiedParticipants = linkedTrainings.reduce(
        (acc, t) =>
          acc +
          t.enrollments.filter((e) => e.attendanceStatus === 'Présent / Certifié').length,
        0
      );

      const linkedDistributions = distributions.filter(
        (d) =>
          d.mealIndicatorId === ind.id ||
          d.mealIndicatorCode === ind.code ||
          (d.activityId && linkedActivityIds.has(d.activityId))
      );
      const deliveredUnits = linkedDistributions
        .filter((d) => d.status === 'Distribuée')
        .reduce((acc, d) => acc + d.quantityDistributed, 0);

      const linkedReports = mealActivityReports.filter(
        (r) =>
          r.indicatorId === ind.id ||
          r.indicatorCode === ind.code ||
          (r.activityId && linkedActivityIds.has(r.activityId))
      );
      const reportedParticipants = linkedReports.reduce((acc, r) => acc + r.participantsReached, 0);
      const reportedUnits = linkedReports.reduce((acc, r) => acc + r.unitsDelivered, 0);

      const progressPct = computeIndicatorProgress(ind);
      const deltaBaseline = ind.actualValue - ind.baselineValue;
      const gapToTarget = ind.targetValue - ind.actualValue;

      return {
        ind,
        linkedActivities,
        linkedTrainingsCount: linkedTrainings.length,
        certifiedParticipants,
        linkedDistributionsCount: linkedDistributions.filter((d) => d.status === 'Distribuée').length,
        deliveredUnits,
        linkedReportsCount: linkedReports.length,
        reportedParticipants,
        reportedUnits,
        progressPct,
        deltaBaseline,
        gapToTarget,
      };
    });
  }, [filteredIndicators, mealActivities, trainings, distributions, mealActivityReports]);

  const projectBudgetData = useMemo(() => {
    const matchProject = (p?: string) =>
      projectFilter === 'ALL' ? Boolean(p && p.trim()) : p === projectFilter;

    const fundings = fundingSources.filter((f) => matchProject(f.projectName));
    const expenses = financeExpenses.filter((e) => matchProject(e.projectName));
    const projContracts = contracts.filter((c) => matchProject(c.projectName));
    const projInvoices = invoices.filter(
      (i) => i.status !== 'cancelled' && matchProject(i.projectName)
    );
    const projDistributions = distributions.filter((d) => matchProject(d.projectName));
    const projTrainings = trainings.filter((t) => matchProject(t.projectName));

    const pledgedMga = fundings.reduce((s, f) => s + f.pledgedAmountMga, 0);
    const receivedFundingMga = fundings.reduce((s, f) => s + f.receivedAmountMga, 0);
    const paidSalesMga = projInvoices
      .filter((i) => i.status === 'paid')
      .reduce((s, i) => s + i.totalTtcMga, 0);
    const pendingSalesMga = projInvoices
      .filter((i) => i.status !== 'paid')
      .reduce((s, i) => s + i.totalTtcMga, 0);
    const paidExpensesMga = expenses
      .filter((e) => e.status === 'Payée')
      .reduce((s, e) => s + e.amountMga, 0);
    const engagedExpensesMga = expenses
      .filter((e) => e.status === 'Engagée')
      .reduce((s, e) => s + e.amountMga, 0);
    const netBalanceMga = receivedFundingMga + paidSalesMga - paidExpensesMga;

    return {
      fundings,
      expenses,
      projContracts,
      projInvoices,
      projDistributions,
      projTrainings,
      pledgedMga,
      receivedFundingMga,
      paidSalesMga,
      pendingSalesMga,
      paidExpensesMga,
      engagedExpensesMga,
      netBalanceMga,
      totalLinkedItems:
        fundings.length + expenses.length + projInvoices.length + projContracts.length,
    };
  }, [
    projectFilter,
    fundingSources,
    financeExpenses,
    contracts,
    invoices,
    distributions,
    trainings,
  ]);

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

  // --- Handlers ---
  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prjTitle.trim()) return;
    await onRunAction('add-meal-prj', '/api/v1/projects/meal/projects', 'POST', {
      code: prjCode.trim() || undefined,
      title: prjTitle.trim(),
      donorOrPartner: prjDonor.trim() || 'Fonds propres',
      zone: prjZone.trim() || erpState.city || 'Madagascar',
      managerName: prjManager.trim() || activeMemberName,
      startDate: prjStartDate || todayIso,
      endDate: prjEndDate || undefined,
      budgetMga: Number(prjBudget || 0),
      objective: prjObjective.trim(),
    });
    setPrjCode('');
    setPrjTitle('');
    setPrjObjective('');
    setShowProjectForm(false);
  };

  const handleCreateTimeEntry = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!timeProjectId || !timeDescription.trim()) return;
    await onRunAction('add-project-time', '/api/v1/projects/operations/time-entries', 'POST', {
      projectId: timeProjectId,
      workDate: timeDate,
      hours: Number(timeHours),
      hourlyCostMga: Number(timeHourlyCost),
      description: timeDescription.trim(),
    });
    setTimeDescription('');
    setTimeHours('1');
  };

  const handleCreateMilestone = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!milestoneProjectId || !milestoneTitle.trim() || !milestoneResponsible.trim()) return;
    await onRunAction('add-project-milestone', '/api/v1/projects/operations/milestones', 'POST', {
      projectId: milestoneProjectId,
      title: milestoneTitle.trim(),
      dueDate: milestoneDueDate,
      responsible: milestoneResponsible.trim(),
      notes: milestoneNotes.trim() || undefined,
    });
    setMilestoneTitle('');
    setMilestoneNotes('');
  };

  const handleCreateActivity = async (e: React.FormEvent, projectId: string) => {
    e.preventDefault();
    if (!actTitle.trim()) return;
    await onRunAction(`add-meal-act-${projectId}`, '/api/v1/projects/meal/activities', 'POST', {
      projectId,
      code: actCode.trim() || undefined,
      title: actTitle.trim(),
      description: actDescription.trim() || undefined,
      logicalLevel: actLevel,
      indicatorId: actIndicatorId || undefined,
      targetValue: Number(actTarget || 0),
      unitLabel: actUnit.trim() || 'unités',
      responsible: actResponsible.trim() || activeMemberName,
      dueDate: actDueDate || undefined,
    });
    setActCode('');
    setActTitle('');
    setActDescription('');
    setActivityFormProjectId(null);
  };

  const openInlineReportForActivity = (act: MealActivity) => {
    setInlineReportActivity(act);
    setRptProjectId(act.projectId);
    setRptActivityId(act.id);
    setRptIndicatorId(act.indicatorId || '');
    setRptTitle(`Rapport ${act.code} — ${act.title}`);
    setRptParticipants('0');
    setRptUnitsDelivered('0');
    setRptSummary('');
    setRptChallenges('');
    setRptRecommendations('');
    setRptAutoSync(true);
    setRptSendToDocs(false);
  };

  const handleCreateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetProjectId = rptProjectId || mealProjects[0]?.id;
    if (!targetProjectId || !rptTitle.trim() || !rptSummary.trim()) return;
    await onRunAction('add-meal-report', '/api/v1/projects/meal/reports', 'POST', {
      projectId: targetProjectId,
      activityId: rptActivityId || undefined,
      indicatorId: rptIndicatorId || undefined,
      title: rptTitle.trim(),
      reportDate: rptDate || todayIso,
      periodLabel: rptPeriod.trim() || todayIso.slice(0, 7),
      participantsReached: Number(rptParticipants || 0),
      unitsDelivered: Number(rptUnitsDelivered || 0),
      findingsSummary: rptSummary.trim(),
      challenges: rptChallenges.trim() || undefined,
      recommendations: rptRecommendations.trim() || undefined,
      autoSyncIndicator: rptAutoSync,
      sendToDocuments: hasDocumentsModule && rptSendToDocs,
    });
    setRptTitle('');
    setRptSummary('');
    setRptChallenges('');
    setRptRecommendations('');
    setRptParticipants('0');
    setRptUnitsDelivered('0');
    setInlineReportActivity(null);
  };

  const handleCreateIndicator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!indTitle.trim() || !indProject.trim()) return;
    await onRunAction('add-meal-ind', '/api/v1/projects/meal/indicators', 'POST', {
      code: indCode.trim() || undefined,
      projectId: indProjectId || undefined,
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
      projectId: taskProjectId || undefined,
      projectName: taskProject.trim() || 'Programme MEAL',
      activityId: taskActivityId || undefined,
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
      projectId: logProjectId || undefined,
      projectName: logProject.trim(),
      activityId: logActivityId || undefined,
      logType,
      channel: logChannel.trim(),
      summary: logSummary.trim(),
      correctiveAction: logAction.trim(),
    });
    setLogSummary('');
    setLogAction('');
    setShowLogForm(false);
  };

  const downloadConsolidatedMealReport = () => {
    const scopeTitle =
      projectFilter === 'ALL' ? 'Tous les projets MEAL' : `Projet : ${projectFilter}`;
    const indicatorRowsHtml = baselineComparisonRows
      .map(
        (row) => `
      <tr>
        <td><strong>${escapeHtml(row.ind.code)}</strong></td>
        <td>${escapeHtml(row.ind.projectName)}</td>
        <td>${escapeHtml(row.ind.title)}</td>
        <td class="num">${escapeHtml(row.ind.baselineValue)} ${escapeHtml(row.ind.unit)}</td>
        <td class="num">${escapeHtml(row.ind.actualValue)} ${escapeHtml(row.ind.unit)}</td>
        <td class="num">${escapeHtml(row.ind.targetValue)} ${escapeHtml(row.ind.unit)}</td>
        <td class="num">${row.deltaBaseline >= 0 ? '+' : ''}${escapeHtml(row.deltaBaseline)}</td>
        <td class="num"><strong>${escapeHtml(row.progressPct)}%</strong></td>
        <td>${escapeHtml(row.linkedActivities.map((a) => a.code).join(', ') || '—')}</td>
      </tr>`
      )
      .join('');

    const reportsHtml = filteredReports
      .map(
        (r) => `
      <div class="card">
        <div class="meta">${escapeHtml(r.reference)} · ${escapeHtml(r.projectName)}${
          r.activityCode ? ` · ${escapeHtml(r.activityCode)}` : ''
        } · ${escapeHtml(r.reportDate)} · <strong>${escapeHtml(r.status)}</strong></div>
        <h3>${escapeHtml(r.title)}</h3>
        <p>${escapeHtml(r.findingsSummary)}</p>
        <div class="meta">Participants : ${escapeHtml(r.participantsReached)} · Unités livrées : ${escapeHtml(
          r.unitsDelivered
        )} · Soumis par ${escapeHtml(r.submittedBy)}</div>
      </div>`
      )
      .join('');

    const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<title>Rapport MEAL Consolidé — ${escapeHtml(erpState.name)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #24180f; background: #fffcf1; padding: 32px; max-width: 1080px; margin: auto; }
  h1 { margin: 0 0 6px; font-size: 22px; }
  h2 { margin-top: 28px; font-size: 16px; border-bottom: 2px solid #e9e2d4; padding-bottom: 6px; }
  .sub { color: #706052; font-size: 13px; margin-bottom: 20px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 12px; background: #fff; }
  th, td { border: 1px solid #e9e2d4; padding: 8px; text-align: left; }
  th { background: #fcf7e8; }
  .num { text-align: right; font-family: monospace; }
  .card { background: #fff; border: 1px solid #e9e2d4; border-radius: 8px; padding: 12px; margin-bottom: 10px; }
  .meta { font-size: 11px; color: #706052; font-family: monospace; }
</style>
</head>
<body>
  <h1>Rapport Consolidé MEAL &amp; Comparaison Baseline — ${escapeHtml(erpState.name)}</h1>
  <div class="sub">${escapeHtml(scopeTitle)} · Généré le ${escapeHtml(todayIso)} · Atteinte moyenne : ${escapeHtml(
      mealStats.avgProgress
    )}%</div>
  <h2>1. Comparaison Baseline vs Réalisé vs Cible par Indicateur</h2>
  <table>
    <thead>
      <tr>
        <th>Code</th><th>Projet</th><th>Indicateur</th><th>Baseline</th><th>Réalisé</th><th>Cible</th><th>Delta Baseline</th><th>Atteinte</th><th>Activités liées</th>
      </tr>
    </thead>
    <tbody>${indicatorRowsHtml || '<tr><td colspan="9">Aucun indicateur MEAL.</td></tr>'}</tbody>
  </table>
  <h2>2. Rapports d'Activités &amp; Terrain (${filteredReports.length})</h2>
  ${reportsHtml || '<p>Aucun rapport d’activité soumis.</p>'}
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rapport-meal-${erpState.slug}-${todayIso}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <datalist id="misainahub-meal-projects">
        {projectNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {/* Section Header — keep title intact per user requirement */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">Projets MEAL, Temps &amp; Kanban</h2>
          <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
            Projets MEAL, Activités (ACT-01, ACT-02...), Rapports d’activité comparés aux Baselines &amp; Budget dans {erpState.name}.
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

          {canCreate && activeTab === 'structure' && (
            <button
              type="button"
              onClick={() => setShowProjectForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-3.5 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nouveau Projet MEAL
            </button>
          )}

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
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2400c] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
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
            <span>Projets &amp; Activités MEAL</span>
            <Layers className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
            {filteredProjects.length} / {filteredActivities.length}
          </div>
          <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
            {filteredReports.length} rapport(s) d’activité soumis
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
            {mealStats.targetReached}/{mealStats.totalInd} indicateur(s) à 100%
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
            <span>Redevabilité &amp; Baselines</span>
            <ClipboardCheck className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
            {mealStats.baselineDefined} / {mealStats.totalInd}
          </div>
          <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
            {mealStats.openLogs} retour(s) MEAL ouvert(s)
          </div>
        </div>
      </div>

      {/* MEAL Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#e9e2d4] dark:border-white/10 pb-3">
        {(
          [
            {
              id: 'structure',
              label: `Projets & Activités (${filteredProjects.length} · ${filteredActivities.length})`,
            },
            { id: 'indicators', label: `Indicateurs & Baselines (${filteredIndicators.length})` },
            { id: 'report', label: `Rapport & Comparaison Baseline (${filteredReports.length})` },
            { id: 'kanban', label: `Kanban Terrain (${filteredTasks.length})` },
            { id: 'learning', label: `Redevabilité (${filteredLogs.length})` },
            {
              id: 'budget',
              label: `Budget & Contrats (${projectBudgetData.totalLinkedItems})`,
            },
            {
              id: 'operations',
              label: `Temps, Jalons & Livrables (${filteredMilestones.length})`,
            },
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

      {activeTab === 'operations' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
            <h3 className="font-display text-base font-bold">Effort et résultat financier connu par projet</h3>
            <p className="text-xs text-[#706052] dark:text-[#ada393]">
              Vue indicative calculée sur les heures saisies, dépenses marquées payées et factures payées liées au projet. Les salaires non saisis, coûts indirects, recettes non facturées et engagements ne sont pas inclus ; ce n’est pas une comptabilité de rentabilité complète.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[#e9e2d4] dark:border-white/10 text-[#706052] dark:text-[#ada393]">
                    <th className="px-3 py-2">Projet</th>
                    <th className="px-3 py-2 text-right">Heures saisies</th>
                    <th className="px-3 py-2 text-right">Coût temps</th>
                    <th className="px-3 py-2 text-right">Dépenses payées</th>
                    <th className="px-3 py-2 text-right">Factures encaissées</th>
                    <th className="px-3 py-2 text-right">Net connu</th>
                  </tr>
                </thead>
                <tbody>
                  {projectEffortRows.map((row) => (
                    <tr key={row.project.id} className="border-b border-[#e9e2d4]/70 dark:border-white/5">
                      <td className="px-3 py-2 font-semibold">{row.project.title}</td>
                      <td className="px-3 py-2 text-right font-mono">{row.hours.toLocaleString('fr-FR')}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatMga(row.laborCostMga)}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatMga(row.paidExpenseMga)}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatMga(row.receivedRevenueMga)}</td>
                      <td className={`px-3 py-2 text-right font-mono font-bold ${row.knownNetMga < 0 ? 'text-[#c6001e]' : 'text-[#124c2a] dark:text-[#4da46b]'}`}>
                        {formatMga(row.knownNetMga)}
                      </td>
                    </tr>
                  ))}
                  {projectEffortRows.length === 0 && (
                    <tr><td colSpan={6} className="px-3 py-5 text-center text-[#706052]">Créez un projet pour commencer le suivi du temps et des jalons.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {canCreate && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <form onSubmit={handleCreateTimeEntry} className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
                <h3 className="font-display text-sm font-bold">Saisir le temps passé</h3>
                <select required value={timeProjectId} onChange={(event) => setTimeProjectId(event.target.value)} className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs">
                  <option value="">Choisir un projet…</option>
                  {mealProjects.map((project) => <option key={project.id} value={project.id}>{project.code} · {project.title}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs">Date
                    <input required type="date" max={todayIso} value={timeDate} onChange={(event) => setTimeDate(event.target.value)} className="mt-1 w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2" />
                  </label>
                  <label className="text-xs">Durée (heures)
                    <input required type="number" min="0.25" max="24" step="0.25" value={timeHours} onChange={(event) => setTimeHours(event.target.value)} className="mt-1 w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 font-mono" />
                  </label>
                  <label className="col-span-2 text-xs">Coût horaire indicatif (Ar, 0 si non imputé)
                    <input required type="number" min="0" step="1" value={timeHourlyCost} onChange={(event) => setTimeHourlyCost(event.target.value)} className="mt-1 w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 font-mono" />
                  </label>
                </div>
                <input required maxLength={500} value={timeDescription} onChange={(event) => setTimeDescription(event.target.value)} placeholder="Travail réalisé / activité" className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs" />
                <button type="submit" disabled={!mealProjects.length || busyAction === 'add-project-time'} className="rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50">
                  {busyAction === 'add-project-time' ? 'Enregistrement…' : 'Enregistrer les heures'}
                </button>
              </form>

              <form onSubmit={handleCreateMilestone} className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
                <h3 className="font-display text-sm font-bold">Créer un jalon / livrable</h3>
                <select required value={milestoneProjectId} onChange={(event) => setMilestoneProjectId(event.target.value)} className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs">
                  <option value="">Choisir un projet…</option>
                  {mealProjects.map((project) => <option key={project.id} value={project.id}>{project.code} · {project.title}</option>)}
                </select>
                <input required maxLength={160} value={milestoneTitle} onChange={(event) => setMilestoneTitle(event.target.value)} placeholder="Jalon / livrable attendu" className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs" />
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs">Date cible
                    <input required type="date" value={milestoneDueDate} onChange={(event) => setMilestoneDueDate(event.target.value)} className="mt-1 w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2" />
                  </label>
                  <label className="text-xs">Responsable
                    <input required maxLength={120} value={milestoneResponsible} onChange={(event) => setMilestoneResponsible(event.target.value)} className="mt-1 w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2" />
                  </label>
                </div>
                <input maxLength={500} value={milestoneNotes} onChange={(event) => setMilestoneNotes(event.target.value)} placeholder="Notes (facultatif)" className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs" />
                <button type="submit" disabled={!mealProjects.length || busyAction === 'add-project-milestone'} className="rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50">
                  {busyAction === 'add-project-milestone' ? 'Création…' : 'Créer le jalon'}
                </button>
              </form>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <section className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
              <h3 className="font-display text-sm font-bold">Jalons & livrables</h3>
              {filteredMilestones.length === 0 ? (
                <p className="text-xs text-[#706052]">Aucun jalon enregistré pour ce filtre.</p>
              ) : filteredMilestones.map((milestone) => {
                const isLate = isProjectMilestoneOverdue(milestone.dueDate, milestone.status, todayIso);
                const status = isLate ? 'En retard' : milestone.status;
                return (
                  <div key={milestone.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e9e2d4]/70 dark:border-white/5 py-3">
                    <div className="min-w-[180px]">
                      <div className="font-semibold text-xs">{milestone.title}</div>
                      <div className="mt-1 text-[10px] text-[#706052] dark:text-[#ada393]">{milestone.projectName} · {milestone.responsible} · cible {milestone.dueDate}</div>
                      {milestone.deliveredAt && <div className="text-[10px] text-[#124c2a] dark:text-[#4da46b]">Terminé le {milestone.deliveredAt}</div>}
                    </div>
                    {canUpdate ? (
                      <select
                        aria-label={`Statut du jalon ${milestone.title}`}
                        value={milestone.status}
                        disabled={busyAction === `milestone-${milestone.id}`}
                        onChange={(event) => void onRunAction(`milestone-${milestone.id}`, `/api/v1/projects/operations/milestones/${milestone.id}`, 'PATCH', { status: event.target.value })}
                        className={`rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-2.5 py-1 text-xs font-semibold ${isLate ? 'text-[#c6001e]' : ''}`}
                      >
                        <option value="Planifié">Planifié</option>
                        <option value="En cours">En cours</option>
                        <option value="Terminé">Terminé</option>
                      </select>
                    ) : <span className="text-xs font-semibold">{status}</span>}
                  </div>
                );
              })}
            </section>

            <section className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
              <h3 className="font-display text-sm font-bold">Dernières saisies de temps</h3>
              {filteredTimeEntries.length === 0 ? (
                <p className="text-xs text-[#706052]">Aucune heure enregistrée pour ce filtre.</p>
              ) : filteredTimeEntries.slice(0, 30).map((entry) => (
                <div key={entry.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e9e2d4]/70 dark:border-white/5 py-2.5 text-xs">
                  <div>
                    <div className="font-semibold">{entry.projectName} · {entry.memberName}</div>
                    <div className="mt-1 text-[10px] text-[#706052] dark:text-[#ada393]">{entry.workDate} · {entry.description}</div>
                  </div>
                  <div className="text-right font-mono">
                    <div>{entry.hours.toLocaleString('fr-FR')} h</div>
                    <div className="text-[10px] text-[#706052]">{formatMga(entry.totalCostMga)}</div>
                  </div>
                </div>
              ))}
            </section>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 1: STRUCTURED PROJECTS & ACTIVITIES (ACT-01, ACT-02...)         */}
      {/* =================================================================== */}
      {activeTab === 'structure' && (
        <div className="space-y-5">
          {showProjectForm && canCreate && (
            <form
              onSubmit={handleCreateProject}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
            >
              <div className="text-sm font-bold">
                Créer un Projet MEAL structuré (conteneur d’activités ACT-01, indicateurs &amp; rapports)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Code Projet (auto si vide)</label>
                  <input
                    value={prjCode}
                    onChange={(e) => setPrjCode(e.target.value)}
                    placeholder="ex: PRJ-WASH-01"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono uppercase"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium mb-1">Intitulé du Projet / Programme</label>
                  <input
                    required
                    value={prjTitle}
                    onChange={(e) => setPrjTitle(e.target.value)}
                    placeholder="ex: Programme Résilience & Eau Analamanga"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Bailleur / Partenaire</label>
                  <input
                    value={prjDonor}
                    onChange={(e) => setPrjDonor(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium mb-1">Zone d’intervention</label>
                  <input
                    value={prjZone}
                    onChange={(e) => setPrjZone(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Chef de projet</label>
                  <input
                    value={prjManager}
                    onChange={(e) => setPrjManager(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Date de début</label>
                  <input
                    type="date"
                    value={prjStartDate}
                    onChange={(e) => setPrjStartDate(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Date de fin prévue</label>
                  <input
                    type="date"
                    value={prjEndDate}
                    onChange={(e) => setPrjEndDate(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Budget (MGA)</label>
                  <input
                    type="number"
                    min={0}
                    value={prjBudget}
                    onChange={(e) => setPrjBudget(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 items-end">
                <div className="flex-1 w-full">
                  <label className="block text-xs font-medium mb-1">Objectif global MEAL</label>
                  <input
                    value={prjObjective}
                    onChange={(e) => setPrjObjective(e.target.value)}
                    placeholder="Objectif d'impact ou résultat attendu..."
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyAction === 'add-meal-prj'}
                  className="rounded-lg bg-[#c2400c] text-white px-5 py-2 text-sm font-semibold cursor-pointer whitespace-nowrap"
                >
                  Créer le Projet
                </button>
              </div>
            </form>
          )}

          {filteredProjects.length === 0 ? (
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center space-y-2">
              <p className="text-sm font-medium">
                Aucun projet structuré dans {erpState.name}.
              </p>
              <p className="text-xs text-[#706052] dark:text-[#ada393]">
                Créez votre premier projet MEAL pour rattacher vos activités (ACT-01, ACT-02...), formations, distributions et rapports comparés aux baselines.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {filteredProjects.map((prj: MealProject) => {
                const prjActivities = mealActivities.filter(
                  (a) => a.projectId === prj.id || a.projectName === prj.title
                );
                const prjIndicators = indicators.filter(
                  (i) => i.projectId === prj.id || i.projectName === prj.title
                );
                const prjReports = mealActivityReports.filter(
                  (r) => r.projectId === prj.id || r.projectName === prj.title
                );
                const isAddingActivity = activityFormProjectId === prj.id;

                return (
                  <div
                    key={prj.id}
                    className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
                  >
                    {/* Project Header */}
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#c2400c] dark:text-[#ef6c22]">
                            {prj.code}
                          </span>
                          <h3 className="font-display text-base sm:text-lg font-bold">
                            {prj.title}
                          </h3>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              prj.status === 'En cours'
                                ? 'bg-[#124c2a]/15 text-[#124c2a] dark:text-[#4da46b]'
                                : prj.status === 'Clôturé'
                                  ? 'bg-[#f6f2e7] dark:bg-[#2a221d] text-[#706052]'
                                  : 'bg-[#c2400c]/15 text-[#c2400c] dark:text-[#ef6c22]'
                            }`}
                          >
                            {prj.status}
                          </span>
                        </div>
                        <div className="text-xs text-[#706052] dark:text-[#ada393] flex flex-wrap gap-x-4 gap-y-1">
                          <span>Bailleur : {prj.donorOrPartner}</span>
                          <span>Zone : {prj.zone}</span>
                          <span>Chef de projet : {prj.managerName}</span>
                          <span className="font-mono">
                            {prj.startDate} → {prj.endDate || 'En cours'}
                          </span>
                          <span className="font-mono font-semibold text-[#124c2a] dark:text-[#4da46b]">
                            Budget : {formatMga(prj.budgetMga)}
                          </span>
                        </div>
                        {prj.objective && (
                          <p className="text-xs text-[#706052] dark:text-[#ada393] italic">
                            Objectif : {prj.objective}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {canUpdate && (
                          <select
                            value={prj.status}
                            onChange={(e) =>
                              void onRunAction(
                                `upd-prj-${prj.id}`,
                                `/api/v1/projects/meal/projects/${prj.id}`,
                                'PATCH',
                                { status: e.target.value }
                              )
                            }
                            aria-label={`Statut du projet ${prj.title}`}
                            className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 py-1.5 text-xs font-semibold"
                          >
                            <option value="Planifié">Planifié</option>
                            <option value="En cours">En cours</option>
                            <option value="Clôturé">Clôturé</option>
                          </select>
                        )}
                        {canCreate && (
                          <button
                            type="button"
                            onClick={() => {
                              setActivityFormProjectId(isAddingActivity ? null : prj.id);
                              setActIndicatorId(prjIndicators[0]?.id || indicators[0]?.id || '');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#c2400c] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            + Activité
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setProjectFilter(prj.title);
                            setActiveTab('report');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#e9e2d4] dark:border-white/15 px-3 py-1.5 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          Rapport &amp; Baseline ({prjReports.length})
                        </button>
                      </div>
                    </div>

                    {/* Inline Form: New Activity linked to Project */}
                    {isAddingActivity && canCreate && (
                      <form
                        onSubmit={(e) => void handleCreateActivity(e, prj.id)}
                        className="rounded-lg border border-[#124c2a]/30 bg-[#fcf7e8] dark:bg-[#140e0a] p-4 space-y-3"
                      >
                        <div className="text-xs font-bold text-[#124c2a] dark:text-[#4da46b]">
                          Ajouter une activité au projet {prj.code} — {prj.title}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <div>
                            <label className="block text-xs font-medium mb-1">
                              Code Activité (auto ACT-XX si vide)
                            </label>
                            <input
                              value={actCode}
                              onChange={(e) => setActCode(e.target.value)}
                              placeholder={`ex: ACT-${String(prjActivities.length + 1).padStart(2, '0')}`}
                              className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 text-xs font-mono uppercase"
                            />
                          </div>
                          <div className="lg:col-span-2">
                            <label className="block text-xs font-medium mb-1">Intitulé de l’activité</label>
                            <input
                              required
                              value={actTitle}
                              onChange={(e) => setActTitle(e.target.value)}
                              placeholder="ex: Formation comités WASH ou Distribution kits"
                              className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium mb-1">Niveau logique</label>
                            <select
                              value={actLevel}
                              onChange={(e) =>
                                setActLevel(e.target.value as MealActivity['logicalLevel'])
                              }
                              className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 text-xs"
                            >
                              <option value="Activité">Activité</option>
                              <option value="Produit (Output)">Produit (Output)</option>
                              <option value="Effet (Outcome)">Effet (Outcome)</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                          <div className="lg:col-span-2">
                            <label className="block text-xs font-medium mb-1">Indicateur MEAL rattaché</label>
                            <select
                              value={actIndicatorId}
                              onChange={(e) => setActIndicatorId(e.target.value)}
                              className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 text-xs font-mono"
                            >
                              <option value="">-- Aucun indicateur lié --</option>
                              {indicators.map((ind) => (
                                <option key={ind.id} value={ind.id}>
                                  {ind.code} · {ind.title.slice(0, 42)} ({ind.projectName})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-medium mb-1">Cible &amp; Unité</label>
                            <div className="flex gap-1.5">
                              <input
                                type="number"
                                min={0}
                                value={actTarget}
                                onChange={(e) => setActTarget(e.target.value)}
                                className="w-20 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2 py-1.5 text-xs font-mono"
                              />
                              <input
                                value={actUnit}
                                onChange={(e) => setActUnit(e.target.value)}
                                placeholder="unités"
                                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2 py-1.5 text-xs"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-medium mb-1">Échéance</label>
                            <input
                              type="date"
                              value={actDueDate}
                              onChange={(e) => setActDueDate(e.target.value)}
                              className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-2 py-1.5 text-xs font-mono"
                            />
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="submit"
                              disabled={busyAction === `add-meal-act-${prj.id}`}
                              className="flex-1 rounded-lg bg-[#c2400c] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                            >
                              Ajouter
                            </button>
                            <button
                              type="button"
                              onClick={() => setActivityFormProjectId(null)}
                              className="rounded-lg border border-[#e9e2d4] dark:border-white/15 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                            >
                              Annuler
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            value={actResponsible}
                            onChange={(e) => setActResponsible(e.target.value)}
                            placeholder="Responsable terrain..."
                            className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 text-xs"
                          />
                          <input
                            value={actDescription}
                            onChange={(e) => setActDescription(e.target.value)}
                            placeholder="Description opérationnelle de l'activité (optionnel)..."
                            className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 text-xs"
                          />
                        </div>
                      </form>
                    )}

                    {/* Activities List under Project */}
                    <div className="space-y-2.5 pt-2 border-t border-[#e9e2d4] dark:border-white/10">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#706052] dark:text-[#ada393]">
                        <span className="inline-flex items-center gap-1.5">
                          <ListChecks className="w-3.5 h-3.5" />
                          Activités rattachées ({prjActivities.length})
                        </span>
                        <span>
                          {prjIndicators.length} indicateur(s) MEAL · {prjReports.length} rapport(s)
                        </span>
                      </div>

                      {prjActivities.length === 0 ? (
                        <p className="text-xs text-[#706052] dark:text-[#ada393] py-2">
                          Aucune activité encore rattachée à ce projet. Cliquez sur « + Activité » pour créer ACT-01, ACT-02...
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {prjActivities.map((act) => {
                            const linkedTrnCount = trainings.filter(
                              (t) => t.activityId === act.id || t.activityCode === act.code
                            ).length;
                            const linkedDistCount = distributions.filter(
                              (d) => d.activityId === act.id || d.activityCode === act.code
                            ).length;
                            const linkedTaskCount = tasks.filter(
                              (t) => t.activityId === act.id || t.activityCode === act.code
                            ).length;
                            const linkedRptCount = mealActivityReports.filter(
                              (r) => r.activityId === act.id || r.activityCode === act.code
                            ).length;
                            const isReportingThis = inlineReportActivity?.id === act.id;

                            return (
                              <div
                                key={act.id}
                                className="rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8]/60 dark:bg-[#18120e] p-3.5 space-y-2.5"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                                      <span className="font-bold text-[#c2400c] dark:text-[#ef6c22]">
                                        {act.code}
                                      </span>
                                      <span className="text-[#706052] dark:text-[#ada393]">
                                        · {act.logicalLevel}
                                      </span>
                                      {act.indicatorCode && (
                                        <span className="rounded bg-[#124c2a]/10 dark:bg-[#4da46b]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#124c2a] dark:text-[#4da46b]">
                                          MEAL {act.indicatorCode}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-sm font-bold leading-snug">{act.title}</div>
                                    <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                                      Cible : <strong className="font-mono">{act.targetValue} {act.unitLabel}</strong> · Resp. {act.responsible}
                                      {act.dueDate ? ` · Échéance ${act.dueDate}` : ''}
                                    </div>
                                  </div>

                                  {canUpdate ? (
                                    <select
                                      value={act.status}
                                      onChange={(e) =>
                                        void onRunAction(
                                          `upd-act-${act.id}`,
                                          `/api/v1/projects/meal/activities/${act.id}`,
                                          'PATCH',
                                          { status: e.target.value }
                                        )
                                      }
                                      className="rounded border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#140e0a] px-2 py-1 text-[11px] font-semibold shrink-0"
                                    >
                                      <option value="Planifiée">Planifiée</option>
                                      <option value="En cours">En cours</option>
                                      <option value="Réalisée">Réalisée</option>
                                      <option value="En retard">En retard</option>
                                    </select>
                                  ) : (
                                    <span className="text-[11px] font-mono">{act.status}</span>
                                  )}
                                </div>

                                {/* Linked items counts */}
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#e9e2d4] dark:border-white/10 text-[11px]">
                                  <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[#706052] dark:text-[#ada393] font-mono">
                                    <span>{linkedTrnCount} form.</span>
                                    <span>{linkedDistCount} distrib.</span>
                                    <span>{linkedTaskCount} tâches</span>
                                    <span>{linkedRptCount} rapport(s)</span>
                                  </div>
                                  {canCreate && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        isReportingThis
                                          ? setInlineReportActivity(null)
                                          : openInlineReportForActivity(act)
                                      }
                                      className="inline-flex items-center gap-1 font-semibold text-[#c2400c] dark:text-[#ef6c22] hover:underline cursor-pointer"
                                    >
                                      <FileText className="w-3 h-3" />
                                      {isReportingThis ? 'Fermer rapport' : "Rapport d'activité"}
                                    </button>
                                  )}
                                </div>

                                {/* Inline Report Submission Form for this Activity */}
                                {isReportingThis && (
                                  <form
                                    onSubmit={handleCreateReport}
                                    className="rounded-lg border border-[#c2400c]/30 bg-white dark:bg-[#140e0a] p-3 space-y-2.5"
                                  >
                                    <div className="text-xs font-bold text-[#c2400c] dark:text-[#ef6c22]">
                                      Soumettre un rapport terrain pour {act.code}
                                    </div>
                                    <input
                                      required
                                      value={rptTitle}
                                      onChange={(e) => setRptTitle(e.target.value)}
                                      placeholder="Titre du rapport..."
                                      className="w-full rounded border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#1e1712] px-2.5 py-1.5 text-xs"
                                    />
                                    <div className="grid grid-cols-3 gap-2">
                                      <div>
                                        <label className="block text-[10px] text-[#706052]">Participants</label>
                                        <input
                                          type="number"
                                          min={0}
                                          value={rptParticipants}
                                          onChange={(e) => setRptParticipants(e.target.value)}
                                          className="w-full rounded border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#1e1712] px-2 py-1 text-xs font-mono"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] text-[#706052]">Unités livrées</label>
                                        <input
                                          type="number"
                                          min={0}
                                          value={rptUnitsDelivered}
                                          onChange={(e) => setRptUnitsDelivered(e.target.value)}
                                          className="w-full rounded border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#1e1712] px-2 py-1 text-xs font-mono"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] text-[#706052]">Date</label>
                                        <input
                                          type="date"
                                          value={rptDate}
                                          onChange={(e) => setRptDate(e.target.value)}
                                          className="w-full rounded border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#1e1712] px-2 py-1 text-xs font-mono"
                                        />
                                      </div>
                                    </div>
                                    <textarea
                                      required
                                      rows={2}
                                      value={rptSummary}
                                      onChange={(e) => setRptSummary(e.target.value)}
                                      placeholder="Constat terrain, résultats obtenus..."
                                      className="w-full rounded border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#1e1712] px-2.5 py-1.5 text-xs"
                                    />
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={rptAutoSync}
                                          onChange={(e) => setRptAutoSync(e.target.checked)}
                                        />
                                        Incrémenter l’indicateur MEAL
                                      </label>
                                      {hasDocumentsModule && (
                                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                          <input
                                            type="checkbox"
                                            checked={rptSendToDocs}
                                            onChange={(e) => setRptSendToDocs(e.target.checked)}
                                          />
                                          Envoyer pour visa DocuSign
                                        </label>
                                      )}
                                    </div>
                                    <button
                                      type="submit"
                                      disabled={busyAction === 'add-meal-report'}
                                      className="w-full rounded bg-[#c2400c] text-white py-1.5 text-xs font-semibold cursor-pointer"
                                    >
                                      Enregistrer le rapport d’activité
                                    </button>
                                  </form>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: MEAL INDICATORS, BASELINE & TARGETS                          */}
      {/* =================================================================== */}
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
                  <label className="block text-xs font-medium mb-1">Projet structuré</label>
                  <select
                    value={indProjectId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setIndProjectId(id);
                      const found = mealProjects.find((p) => p.id === id);
                      if (found) setIndProject(found.title);
                    }}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm mb-1.5"
                  >
                    <option value="">-- Saisie libre ou projet --</option>
                    {mealProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} · {p.title}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    value={indProject}
                    onChange={(e) => setIndProject(e.target.value)}
                    list="misainahub-meal-projects"
                    placeholder="ex: Programme Eau & Santé"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-1.5 text-xs"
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
                  className="rounded-lg bg-[#c2400c] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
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
                          className="rounded-lg bg-[#c2400c] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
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

      {/* =================================================================== */}
      {/* TAB 3: ACTIVITY REPORTS & BASELINE COMPARISON DASHBOARD             */}
      {/* =================================================================== */}
      {activeTab === 'report' && (
        <div className="space-y-6">
          {/* Baseline vs Current Comparison Table */}
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8] dark:bg-[#18120e]">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold flex items-center gap-2">
                  <Target className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                  Tableau Comparatif : Baseline vs Réalisé Terrain (Formations, Distributions &amp; Rapports)
                </h3>
                <p className="text-xs text-[#706052] dark:text-[#ada393]">
                  Agrégation temps réel des réalisations issues des formations certifiées, distributions livrées et rapports d’activité face aux Baselines MEAL.
                </p>
              </div>
              <button
                type="button"
                onClick={downloadConsolidatedMealReport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#24180f] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Télécharger Rapport Consolidé (HTML)
              </button>
            </div>

            {baselineComparisonRows.length === 0 ? (
              <div className="p-8 text-center text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
                Aucun indicateur MEAL défini pour cette sélection. Créez des indicateurs dans « Indicateurs &amp; Baselines » pour activer la comparaison Baseline.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-[#e9e2d4] dark:border-white/10 text-[#706052] dark:text-[#ada393]">
                      <th className="px-4 py-3 font-medium">Indicateur &amp; Projet</th>
                      <th className="px-4 py-3 font-medium">Activités &amp; Sources terrain</th>
                      <th className="px-4 py-3 font-medium text-right">Baseline</th>
                      <th className="px-4 py-3 font-medium text-right">Réalisé actuel</th>
                      <th className="px-4 py-3 font-medium text-right">Cible</th>
                      <th className="px-4 py-3 font-medium text-right">Écart Baseline / Cible</th>
                      <th className="px-4 py-3 font-medium text-right">Atteinte</th>
                    </tr>
                  </thead>
                  <PaginatedTableBody columnCount={6} resetKey={projectBudgetData.projInvoices.length}>
                    {baselineComparisonRows.map((row) => (
                      <tr key={row.ind.id} className="hover:bg-[#fcf7e8]/50 dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-3">
                          <div className="font-mono font-bold text-[#c2400c] dark:text-[#ef6c22]">
                            {row.ind.code} · <span className="text-[#706052] font-normal">{row.ind.projectName}</span>
                          </div>
                          <div className="font-semibold text-[#24180f] dark:text-[#f6f2e7]">
                            {row.ind.title}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[11px] text-[#706052] dark:text-[#ada393] space-y-0.5">
                          <div>
                            Activités :{' '}
                            <strong className="font-mono text-[#24180f] dark:text-[#f6f2e7]">
                              {row.linkedActivities.map((a) => a.code).join(', ') || '—'}
                            </strong>
                          </div>
                          <div className="font-mono">
                            {row.certifiedParticipants} certifié(s) · {row.deliveredUnits} kit(s) · {row.linkedReportsCount} rapport(s)
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {row.ind.baselineValue} {row.ind.unit}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
                          {row.ind.actualValue} {row.ind.unit}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                          {row.ind.targetValue} {row.ind.unit}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          <div className="text-[#124c2a] dark:text-[#4da46b]">
                            {row.deltaBaseline >= 0 ? '+' : ''}
                            {row.deltaBaseline} vs Base
                          </div>
                          <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                            Reste : {row.gapToTarget}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-col items-end gap-1 min-w-[70px]">
                            <span className="font-mono font-bold tabular-nums">{row.progressPct}%</span>
                            <div className="h-1.5 w-20 rounded-full bg-[#fcf7e8] dark:bg-[#140e0a] overflow-hidden border border-[#e9e2d4] dark:border-white/10">
                              <div
                                className={`h-full ${
                                  row.progressPct >= 80
                                    ? 'bg-[#124c2a] dark:bg-[#4da46b]'
                                    : 'bg-[#c2400c] dark:bg-[#ef6c22]'
                                }`}
                                style={{ width: `${row.progressPct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </PaginatedTableBody>
                </table>
              </div>
            )}
          </div>

          {/* Standalone Activity Report Submission Form */}
          {canCreate && mealProjects.length > 0 && (
            <form
              onSubmit={handleCreateReport}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
            >
              <div className="text-sm font-bold">
                Soumettre un Rapport d’Activité terrain (Formation, Distribution ou Suivi)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Projet MEAL</label>
                  <select
                    required
                    value={rptProjectId || mealProjects[0]?.id || ''}
                    onChange={(e) => {
                      setRptProjectId(e.target.value);
                      setRptActivityId('');
                    }}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs"
                  >
                    {mealProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} · {p.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Activité rattachée</label>
                  <select
                    value={rptActivityId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setRptActivityId(id);
                      const found = mealActivities.find((a) => a.id === id);
                      if (found?.indicatorId) setRptIndicatorId(found.indicatorId);
                    }}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs font-mono"
                  >
                    <option value="">-- Activité générale --</option>
                    {mealActivities
                      .filter((a) => !rptProjectId || a.projectId === (rptProjectId || mealProjects[0]?.id))
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} · {a.title.slice(0, 34)}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Indicateur MEAL à comparer</label>
                  <select
                    value={rptIndicatorId}
                    onChange={(e) => setRptIndicatorId(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs font-mono"
                  >
                    <option value="">-- Aucun --</option>
                    {indicators.map((ind) => (
                      <option key={ind.id} value={ind.id}>
                        {ind.code} · {ind.title.slice(0, 32)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Période &amp; Date</label>
                  <div className="flex gap-2">
                    <input
                      value={rptPeriod}
                      onChange={(e) => setRptPeriod(e.target.value)}
                      placeholder="2026-03"
                      className="w-24 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2 py-2 text-xs font-mono"
                    />
                    <input
                      type="date"
                      value={rptDate}
                      onChange={(e) => setRptDate(e.target.value)}
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium mb-1">Titre du rapport d’activité</label>
                  <input
                    required
                    value={rptTitle}
                    onChange={(e) => setRptTitle(e.target.value)}
                    placeholder="ex: Bilan session formation & dotation Fokontany..."
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Participants touchés</label>
                  <input
                    type="number"
                    min={0}
                    value={rptParticipants}
                    onChange={(e) => setRptParticipants(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Unités / Kits distribués</label>
                  <input
                    type="number"
                    min={0}
                    value={rptUnitsDelivered}
                    onChange={(e) => setRptUnitsDelivered(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Synthèse des réalisations</label>
                  <textarea
                    required
                    rows={2}
                    value={rptSummary}
                    onChange={(e) => setRptSummary(e.target.value)}
                    placeholder="Résultats mesurés sur le terrain..."
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Difficultés rencontrées (optionnel)</label>
                  <textarea
                    rows={2}
                    value={rptChallenges}
                    onChange={(e) => setRptChallenges(e.target.value)}
                    placeholder="Logistique, accès, météo..."
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Recommandations (optionnel)</label>
                  <textarea
                    rows={2}
                    value={rptRecommendations}
                    onChange={(e) => setRptRecommendations(e.target.value)}
                    placeholder="Suites opérationnelles..."
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rptAutoSync}
                      onChange={(e) => setRptAutoSync(e.target.checked)}
                    />
                    Synchroniser automatiquement l’indicateur MEAL lié
                  </label>
                  {hasDocumentsModule && (
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rptSendToDocs}
                        onChange={(e) => setRptSendToDocs(e.target.checked)}
                      />
                      Transmettre au coffre DocuSign pour visa &amp; tampon
                    </label>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={busyAction === 'add-meal-report'}
                  className="rounded-lg bg-[#c2400c] text-white px-5 py-2 text-xs font-semibold cursor-pointer"
                >
                  Publier le Rapport d’Activité
                </button>
              </div>
            </form>
          )}

          {/* Submitted Reports List */}
          <div className="space-y-3">
            <h3 className="font-display text-base font-bold">
              Rapports d’activités soumis ({filteredReports.length})
            </h3>
            {filteredReports.length === 0 ? (
              <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
                Aucun rapport d’activité soumis pour le moment.
              </div>
            ) : (
              filteredReports.map((rpt: MealActivityReport) => (
                <div
                  key={rpt.id}
                  className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                        <span className="font-bold text-[#c2400c] dark:text-[#ef6c22]">
                          {rpt.reference}
                        </span>
                        <span className="text-[#706052] dark:text-[#ada393]">· {rpt.projectName}</span>
                        {rpt.activityCode && (
                          <span className="rounded bg-[#fcf7e8] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/15 px-1.5 py-0.5 font-semibold">
                            {rpt.activityCode}
                          </span>
                        )}
                        {rpt.indicatorCode && (
                          <span className="rounded bg-[#124c2a]/10 dark:bg-[#4da46b]/15 px-1.5 py-0.5 font-semibold text-[#124c2a] dark:text-[#4da46b]">
                            MEAL {rpt.indicatorCode}
                          </span>
                        )}
                        <span className="text-[#706052] dark:text-[#ada393]">
                          · {rpt.reportDate} ({rpt.periodLabel})
                        </span>
                      </div>
                      <h4 className="text-sm sm:text-base font-bold">{rpt.title}</h4>
                      <p className="text-xs text-[#24180f] dark:text-[#f6f2e7] leading-relaxed">
                        {rpt.findingsSummary}
                      </p>
                      {(rpt.challenges || rpt.recommendations) && (
                        <p className="text-xs text-[#706052] dark:text-[#ada393]">
                          {rpt.challenges ? `Défis : ${rpt.challenges}` : ''}
                          {rpt.challenges && rpt.recommendations ? ' · ' : ''}
                          {rpt.recommendations ? `Recommandations : ${rpt.recommendations}` : ''}
                        </p>
                      )}
                      <div className="text-[11px] font-mono text-[#706052] dark:text-[#ada393]">
                        Participants : <strong>{rpt.participantsReached}</strong> · Unités livrées :{' '}
                        <strong>{rpt.unitsDelivered}</strong> · Par {rpt.submittedBy}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {hasDocumentsModule && rpt.linkedDocumentRef ? (
                        <button
                          type="button"
                          onClick={() => onNavigateSection?.('documents')}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#c2400c]/15 text-[#124c2a] dark:text-[#4da46b] px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          DocuSign {rpt.linkedDocumentRef}
                        </button>
                      ) : hasDocumentsModule && canUpdate ? (
                        <button
                          type="button"
                          disabled={busyAction === `rpt-doc-${rpt.id}`}
                          onClick={() =>
                            void onRunAction(
                              `rpt-doc-${rpt.id}`,
                              `/api/v1/projects/meal/reports/${rpt.id}`,
                              'PATCH',
                              { sendToDocuments: true }
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#e9e2d4] dark:border-white/15 px-2.5 py-1.5 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
                        >
                          <PenTool className="w-3.5 h-3.5" />
                          Envoyer au coffre DocuSign
                        </button>
                      ) : null}

                      {canUpdate ? (
                        <select
                          value={rpt.status}
                          onChange={(e) =>
                            void onRunAction(
                              `upd-rpt-${rpt.id}`,
                              `/api/v1/projects/meal/reports/${rpt.id}`,
                              'PATCH',
                              { status: e.target.value }
                            )
                          }
                          className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 py-1.5 text-xs font-semibold"
                        >
                          <option value="Soumis">Soumis</option>
                          <option value="Validé MEAL">Validé MEAL</option>
                          <option value="Visé Direction">Visé Direction</option>
                        </select>
                      ) : (
                        <span className="font-mono text-xs">{rpt.status}</span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: KANBAN ACTIVITIES LINKED TO MEAL PROJECTS & INDICATORS       */}
      {/* =================================================================== */}
      {activeTab === 'kanban' && (
        <div className="space-y-5">
          {canCreate && (
            <form
              onSubmit={handleCreateTask}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4 flex flex-wrap items-end gap-3"
            >
              <div>
                <label className="block text-xs font-medium mb-1">Projet / Programme</label>
                {mealProjects.length > 0 && (
                  <select
                    value={taskProjectId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setTaskProjectId(id);
                      setTaskActivityId('');
                      const found = mealProjects.find((p) => p.id === id);
                      if (found) setTaskProject(found.title);
                    }}
                    className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 py-2 text-xs mb-1 block w-44"
                  >
                    <option value="">-- Saisie libre --</option>
                    {mealProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} · {p.title}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  value={taskProject}
                  onChange={(e) => setTaskProject(e.target.value)}
                  className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs w-44"
                  placeholder="Projet"
                />
              </div>
              {mealActivities.length > 0 && (
                <div>
                  <label className="block text-xs font-medium mb-1">Activité (ACT-XX)</label>
                  <select
                    value={taskActivityId}
                    onChange={(e) => setTaskActivityId(e.target.value)}
                    className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 py-2 text-xs font-mono w-40"
                  >
                    <option value="">Aucune</option>
                    {mealActivities
                      .filter((a) => !taskProjectId || a.projectId === taskProjectId)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} · {a.title.slice(0, 22)}
                        </option>
                      ))}
                  </select>
                </div>
              )}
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
                <Plus className="w-3.5 h-3.5" /> Ajouter la tâche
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
                          <div className="flex items-center gap-1.5">
                            {task.activityCode && (
                              <span className="rounded bg-[#fcf7e8] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/15 px-1.5 py-0.5 text-[10px] font-semibold">
                                {task.activityCode}
                              </span>
                            )}
                            {task.indicatorCode && (
                              <span className="font-bold text-[#c2400c] dark:text-[#ef6c22]">
                                {task.indicatorCode}
                              </span>
                            )}
                          </div>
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

      {/* =================================================================== */}
      {/* TAB 5: ACCOUNTABILITY & LEARNING                                    */}
      {/* =================================================================== */}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Projet / Programme</label>
                  {mealProjects.length > 0 && (
                    <select
                      value={logProjectId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setLogProjectId(id);
                        setLogActivityId('');
                        const found = mealProjects.find((p) => p.id === id);
                        if (found) setLogProject(found.title);
                      }}
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-1.5 text-xs mb-1.5"
                    >
                      <option value="">-- Saisie libre --</option>
                      {mealProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} · {p.title}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    required
                    value={logProject}
                    onChange={(e) => setLogProject(e.target.value)}
                    list="misainahub-meal-projects"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Activité liée (optionnel)</label>
                  <select
                    value={logActivityId}
                    onChange={(e) => setLogActivityId(e.target.value)}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                  >
                    <option value="">-- Aucune --</option>
                    {mealActivities
                      .filter((a) => !logProjectId || a.projectId === logProjectId)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} · {a.title.slice(0, 24)}
                        </option>
                      ))}
                  </select>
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
                className="rounded-lg bg-[#c2400c] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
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
                      {log.activityCode && (
                        <span className="rounded bg-[#fcf7e8] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/15 px-1.5 py-0.5 font-semibold">
                          {log.activityCode}
                        </span>
                      )}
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

      {/* =================================================================== */}
      {/* TAB 6: PROJECT BUDGET, PAYMENTS & LEGAL CONTRACTS                   */}
      {/* =================================================================== */}
      {activeTab === 'budget' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#706052] dark:text-[#ada393]">
              Consolidation financière et paiements{' '}
              <strong>
                {projectFilter === 'ALL' ? 'de tous les projets rattachés' : `du projet « ${projectFilter} »`}
              </strong>{' '}
              (en Ariary).
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {hasFinanceModule && onNavigateSection && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('finance')}
                  className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
                >
                  Finance &amp; Juridique →
                </button>
              )}
              {hasSalesModule && onNavigateSection && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('sales')}
                  className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
                >
                  Ventes &amp; Devis →
                </button>
              )}
              {hasEntraideModule && onNavigateSection && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('entraide')}
                  className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-1.5 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
                >
                  Formations &amp; Dons →
                </button>
              )}
            </div>
          </div>

          {/* Financial KPIs for Selected Project */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="flex items-center justify-between text-xs text-[#706052] dark:text-[#ada393]">
                <span>Financements reçus</span>
                <Landmark className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                {formatMga(projectBudgetData.receivedFundingMga)}
              </div>
              <div className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
                Sur {formatMga(projectBudgetData.pledgedMga)} conventionnés
              </div>
            </div>

            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="flex items-center justify-between text-xs text-[#706052] dark:text-[#ada393]">
                <span>Recettes Ventes &amp; Formations</span>
                <Wallet className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold tabular-nums">
                {formatMga(projectBudgetData.paidSalesMga)}
              </div>
              <div className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
                En attente : {formatMga(projectBudgetData.pendingSalesMga)}
              </div>
            </div>

            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="flex items-center justify-between text-xs text-[#706052] dark:text-[#ada393]">
                <span>Dépenses &amp; Dons payés</span>
                <Receipt className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
                {formatMga(projectBudgetData.paidExpensesMga)}
              </div>
              <div className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
                Engagé : {formatMga(projectBudgetData.engagedExpensesMga)}
              </div>
            </div>

            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="flex items-center justify-between text-xs text-[#706052] dark:text-[#ada393]">
                <span>Solde net du projet</span>
                <Scale className="w-4 h-4 text-[#24180f] dark:text-[#f6f2e7]" />
              </div>
              <div
                className={`mt-1.5 font-mono text-xl font-bold tabular-nums ${
                  projectBudgetData.netBalanceMga >= 0
                    ? 'text-[#124c2a] dark:text-[#4da46b]'
                    : 'text-[#c6001e]'
                }`}
              >
                {formatMga(projectBudgetData.netBalanceMga)}
              </div>
              <div className="mt-1 text-[11px] text-[#706052] dark:text-[#ada393]">
                {projectBudgetData.projContracts.length} contrat(s) · {projectBudgetData.projDistributions.length} don(s)/dist.
              </div>
            </div>
          </div>

          {/* 1. Fundings & Tranche Receipts */}
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
            <h3 className="font-display text-base font-bold flex items-center gap-2">
              <Landmark className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
              Financements, Subventions &amp; Dons affectés ({projectBudgetData.fundings.length})
            </h3>
            {projectBudgetData.fundings.length === 0 ? (
              <p className="text-xs text-[#706052] dark:text-[#ada393]">
                Aucun financement rattaché à ce projet. Vous pouvez lier un financement bailleur, don ou subvention depuis Finance &amp; Juridique.
              </p>
            ) : (
              <div className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                {projectBudgetData.fundings.map((f) => (
                  <div key={f.id} className="py-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-[#706052]">{f.reference}</span>
                          <span className="font-semibold text-sm">{f.title}</span>
                          {f.projectName && (
                            <span className="rounded bg-[#124c2a]/10 dark:bg-[#4da46b]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#124c2a] dark:text-[#4da46b]">
                              {f.projectName}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#706052] dark:text-[#ada393]">
                          {f.donorOrSource} · {f.fundingType} · Canal {f.channel}
                          {f.paymentReference ? ` · Réf. ${f.paymentReference}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right font-mono text-xs tabular-nums">
                          <div className="font-bold text-[#124c2a] dark:text-[#4da46b]">
                            {formatMga(f.receivedAmountMga)} / {formatMga(f.pledgedAmountMga)}
                          </div>
                          <div className="text-[11px] text-[#706052]">{f.status}</div>
                        </div>
                        {canUpdateFinance && f.status !== 'Clôturé' && (
                          <button
                            type="button"
                            onClick={() => {
                              setTrancheFundId(trancheFundId === f.id ? null : f.id);
                              setTrancheAmt('');
                              setTranchePayRef('');
                            }}
                            className="rounded border border-[#e9e2d4] dark:border-white/15 px-2.5 py-1 text-xs font-semibold hover:border-[#124c2a] cursor-pointer"
                          >
                            + Encaisser tranche
                          </button>
                        )}
                      </div>
                    </div>
                    {trancheFundId === f.id && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const amt = Number(trancheAmt || 0);
                          if (!Number.isFinite(amt) || amt <= 0) return;
                          void onRunAction(`prj-tranche-${f.id}`, `/api/v1/finance/fundings/${f.id}`, 'PATCH', {
                            addReceivedMga: amt,
                            paymentReference: tranchePayRef.trim() || undefined,
                          }).then(() => {
                            setTrancheFundId(null);
                            setTrancheAmt('');
                            setTranchePayRef('');
                          });
                        }}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <input
                          type="number"
                          required
                          min={1000}
                          placeholder="Montant tranche (Ar)"
                          value={trancheAmt}
                          onChange={(e) => setTrancheAmt(e.target.value)}
                          className="rounded border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 py-1 text-xs font-mono"
                        />
                        <input
                          type="text"
                          maxLength={64}
                          placeholder="Réf. bordereau / SMS"
                          value={tranchePayRef}
                          onChange={(e) => setTranchePayRef(e.target.value)}
                          className="rounded border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 py-1 text-xs font-mono"
                        />
                        <button
                          type="submit"
                          disabled={busyAction === `prj-tranche-${f.id}`}
                          className="rounded bg-[#c2400c] text-white px-3 py-1 text-xs font-semibold cursor-pointer"
                        >
                          Valider
                        </button>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 2. Project Invoices & Paid Trainings */}
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
            <h3 className="font-display text-base font-bold flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
              Paiements &amp; Recettes rattachés au projet ({projectBudgetData.projInvoices.length})
            </h3>
            {projectBudgetData.projInvoices.length === 0 ? (
              <p className="text-xs text-[#706052] dark:text-[#ada393]">
                Aucune facture ou formation payante rattachée à ce projet. Sélectionnez un projet lors de la création d’une facture, d’un devis ou d’une formation.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-[#e9e2d4] dark:border-white/10 text-[#706052] dark:text-[#ada393]">
                      <th className="py-2 font-medium">Pièce</th>
                      <th className="py-2 font-medium">Client / Participant</th>
                      <th className="py-2 font-medium">Projet</th>
                      <th className="py-2 font-medium">Canal &amp; Référence</th>
                      <th className="py-2 font-medium text-right">Total TTC</th>
                      <th className="py-2 font-medium text-right">Encaissement</th>
                    </tr>
                  </thead>
                  <PaginatedTableBody columnCount={7} resetKey={baselineComparisonRows.length}>
                    {projectBudgetData.projInvoices.map((inv) => {
                      const method = invPayMethod[inv.id] || inv.paymentMethod || 'MVola';
                      return (
                        <tr key={inv.id}>
                          <td className="py-2.5 font-mono font-semibold">{inv.invoiceNumber}</td>
                          <td className="py-2.5">{inv.clientName}</td>
                          <td className="py-2.5 text-[#124c2a] dark:text-[#4da46b] font-semibold">
                            {inv.projectName}
                          </td>
                          <td className="py-2.5 font-mono">
                            {inv.paymentMethod} · {inv.paymentReference}
                          </td>
                          <td className="py-2.5 text-right font-mono font-bold tabular-nums">
                            {formatMga(inv.totalTtcMga)}
                          </td>
                          <td className="py-2.5 text-right">
                            {inv.status === 'paid' ? (
                              <span className="inline-flex items-center gap-1 text-[#124c2a] dark:text-[#4da46b] font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Encaissée
                              </span>
                            ) : canApproveSales ? (
                              <div className="inline-flex flex-wrap items-center justify-end gap-1">
                                <select
                                  value={method}
                                  onChange={(e) =>
                                    setInvPayMethod((prev) => ({
                                      ...prev,
                                      [inv.id]: e.target.value as typeof method,
                                    }))
                                  }
                                  className="rounded border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-1.5 py-1 text-[11px]"
                                >
                                  <option value="MVola">MVola</option>
                                  <option value="Orange Money">Orange Money</option>
                                  <option value="Airtel Money">Airtel Money</option>
                                  <option value="Virement">Virement</option>
                                  <option value="Espèces">Espèces</option>
                                </select>
                                <input
                                  type="text"
                                  maxLength={64}
                                  placeholder="Réf. SMS / Bordereau"
                                  value={invPayRef[inv.id] || ''}
                                  onChange={(e) =>
                                    setInvPayRef((prev) => ({ ...prev, [inv.id]: e.target.value }))
                                  }
                                  className="w-28 rounded border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2 py-1 font-mono text-[11px]"
                                />
                                <button
                                  type="button"
                                  disabled={busyAction === `prj-inv-${inv.id}`}
                                  onClick={() => {
                                    const customRef = (invPayRef[inv.id] || '').trim();
                                    void onRunAction(
                                      `prj-inv-${inv.id}`,
                                      `/api/v1/sales/invoices/${inv.id}/pay`,
                                      'PATCH',
                                      {
                                        paymentMethod: method,
                                        paymentReference: customRef || undefined,
                                      }
                                    ).then(() => {
                                      setInvPayRef((prev) => {
                                        const next = { ...prev };
                                        delete next[inv.id];
                                        return next;
                                      });
                                    });
                                  }}
                                  className="rounded bg-[#c2400c] text-white px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                                >
                                  Encaisser
                                </button>
                              </div>
                            ) : (
                              <span className="text-[#c2400c]">En attente</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </PaginatedTableBody>
                </table>
              </div>
            )}
          </div>

          {/* 3. Project Expenses, Disbursements & Donations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                Décaissements &amp; Dons imputés ({projectBudgetData.expenses.length})
              </h3>
              {projectBudgetData.expenses.length === 0 ? (
                <p className="text-xs text-[#706052] dark:text-[#ada393]">
                  Aucune dépense ou don cash rattaché à ce projet.
                </p>
              ) : (
                <div className="divide-y divide-[#e9e2d4] dark:divide-white/10 text-xs">
                  {projectBudgetData.expenses.map((exp) => (
                    <div key={exp.id} className="py-2.5 flex flex-col gap-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold">{exp.label}</div>
                          <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                            {exp.reference} · {exp.beneficiary} · {exp.paymentMethod}
                            {exp.paymentReference ? ` · ${exp.paymentReference}` : ''}
                          </div>
                        </div>
                        <div className="text-right font-mono font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
                          −{formatMga(exp.amountMga)}
                        </div>
                      </div>
                      <div className="flex justify-end">
                        {exp.status === 'Payée' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#124c2a] dark:text-[#4da46b]">
                            <CheckCircle2 className="w-3 h-3" /> Payée
                          </span>
                        ) : canUpdateFinance ? (
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="text"
                              maxLength={64}
                              placeholder="Réf. SMS / Reçu"
                              value={expPayRef[exp.id] || ''}
                              onChange={(e) =>
                                setExpPayRef((prev) => ({ ...prev, [exp.id]: e.target.value }))
                              }
                              className="w-28 rounded border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2 py-0.5 font-mono text-[11px]"
                            />
                            <button
                              type="button"
                              disabled={busyAction === `prj-exp-${exp.id}`}
                              onClick={() => {
                                const ref = (expPayRef[exp.id] || '').trim();
                                void onRunAction(
                                  `prj-exp-${exp.id}`,
                                  `/api/v1/finance/expenses/${exp.id}`,
                                  'PATCH',
                                  { status: 'Payée', paymentReference: ref || undefined }
                                ).then(() => {
                                  setExpPayRef((prev) => {
                                    const next = { ...prev };
                                    delete next[exp.id];
                                    return next;
                                  });
                                });
                              }}
                              className="rounded border border-[#c2400c]/40 px-2 py-0.5 text-[11px] font-semibold text-[#c2400c] cursor-pointer"
                            >
                              Marquer Payée
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#c2400c]">Engagée</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 4. Contracts & Entraide Operations linked to Project */}
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-3">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#24180f] dark:text-[#f6f2e7]" />
                Contrats juridiques &amp; Actions terrain (
                {projectBudgetData.projContracts.length +
                  projectBudgetData.projDistributions.length +
                  projectBudgetData.projTrainings.length}
                )
              </h3>
              {projectBudgetData.projContracts.length === 0 &&
              projectBudgetData.projDistributions.length === 0 &&
              projectBudgetData.projTrainings.length === 0 ? (
                <p className="text-xs text-[#706052] dark:text-[#ada393]">
                  Aucun contrat prestataire/partenaire, formation ou don rattaché à ce projet.
                </p>
              ) : (
                <div className="divide-y divide-[#e9e2d4] dark:divide-white/10 text-xs">
                  {projectBudgetData.projContracts.map((c) => (
                    <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold">{c.title}</div>
                        <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                          {c.contractKind || c.category} · {c.counterparty} · Expire {c.expiresAt}
                        </div>
                      </div>
                      <div className="text-right">
                        {c.amountMga ? (
                          <div className="font-mono font-semibold">{formatMga(c.amountMga)}</div>
                        ) : null}
                        <span className="text-[11px] font-semibold text-[#124c2a] dark:text-[#4da46b]">
                          {c.status}
                        </span>
                      </div>
                    </div>
                  ))}
                  {projectBudgetData.projTrainings.map((t) => (
                    <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold">
                          Formation · {t.title}
                          {t.activityCode ? ` (${t.activityCode})` : ''}
                        </div>
                        <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                          {t.sessionDate} · {t.enrollments.length}/{t.capacity} inscrits
                          {t.mealIndicatorCode ? ` · MEAL ${t.mealIndicatorCode}` : ''}
                        </div>
                      </div>
                      <span className="font-mono font-semibold text-[#124c2a] dark:text-[#4da46b]">
                        {t.isPaid ? formatMga(t.feeMga) : 'Gratuite'}
                      </span>
                    </div>
                  ))}
                  {projectBudgetData.projDistributions.map((d) => (
                    <div key={d.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold">
                          {d.distributionType || 'Dotation'} · {d.itemName}
                          {d.activityCode ? ` (${d.activityCode})` : ''}
                        </div>
                        <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                          {d.reference} · {d.beneficiaryGroup} · {d.quantityDistributed} {d.unitLabel}
                          {d.paymentReference ? ` · Réf. ${d.paymentReference}` : ''}
                        </div>
                      </div>
                      <span className="font-mono font-semibold">{d.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

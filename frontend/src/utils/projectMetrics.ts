export interface ProjectEffortSummary {
  hours: number;
  laborCostMga: number;
  paidExpenseMga: number;
  receivedRevenueMga: number;
  knownNetMga: number;
}

export function computeProjectEffortSummary(
  project: { id: string; title: string },
  timeEntries: Array<{ projectId: string; hours: number; totalCostMga: number }>,
  expenses: Array<{ projectName?: string; status: string; amountMga: number }>,
  invoices: Array<{ projectName?: string; status: string; totalTtcMga: number }>
): ProjectEffortSummary {
  const projectTime = timeEntries.filter((entry) => entry.projectId === project.id);
  const hours = projectTime.reduce((sum, entry) => sum + entry.hours, 0);
  const laborCostMga = projectTime.reduce((sum, entry) => sum + entry.totalCostMga, 0);
  const paidExpenseMga = expenses
    .filter((expense) => expense.projectName === project.title && expense.status === 'Payée')
    .reduce((sum, expense) => sum + expense.amountMga, 0);
  const receivedRevenueMga = invoices
    .filter((invoice) => invoice.projectName === project.title && invoice.status === 'paid')
    .reduce((sum, invoice) => sum + invoice.totalTtcMga, 0);

  return {
    hours,
    laborCostMga,
    paidExpenseMga,
    receivedRevenueMga,
    knownNetMga: receivedRevenueMga - paidExpenseMga - laborCostMga,
  };
}

export function isProjectMilestoneOverdue(
  dueDate: string,
  status: string,
  todayIso: string
): boolean {
  return status !== 'Terminé' && dueDate < todayIso;
}

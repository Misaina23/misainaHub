import type { PayrollBreakdown, PayrollBracket } from '../types/erp';

export const CNAPS_CEILING_MGA = 2_100_000;

export function calculateMadagascarPayrollClient(
  grossSalaryMga: number,
  dependents = 0
): PayrollBreakdown {
  const gross = Math.max(0, Math.round(grossSalaryMga));
  const deps = Math.max(0, Math.floor(dependents));

  const cnapsBase = Math.min(gross, CNAPS_CEILING_MGA);
  const cnapsEmployee = Math.round(cnapsBase * 0.01);
  const cnapsEmployer = Math.round(cnapsBase * 0.13);

  const ostieEmployee = Math.round(gross * 0.01);
  const ostieEmployer = Math.round(gross * 0.05);
  const fmfpEmployer = Math.round(gross * 0.01);

  const taxableBase = Math.max(0, gross - cnapsEmployee - ostieEmployee);

  const bracketRules = [
    { min: 0, max: 350_000, rate: 0, label: '0 – 350 000 Ar' },
    { min: 350_000, max: 400_000, rate: 0.05, label: '350 001 – 400 000 Ar' },
    { min: 400_000, max: 500_000, rate: 0.1, label: '400 001 – 500 000 Ar' },
    { min: 500_000, max: 600_000, rate: 0.15, label: '500 001 – 600 000 Ar' },
    { min: 600_000, max: Number.POSITIVE_INFINITY, rate: 0.2, label: 'Plus de 600 000 Ar' },
  ];

  let irsaGross = 0;
  const brackets: PayrollBracket[] = bracketRules.map((rule) => {
    const slice = Math.max(0, Math.min(taxableBase, rule.max) - rule.min);
    const tax = Math.round(slice * rule.rate);
    irsaGross += tax;
    return {
      label: rule.label,
      ratePercent: Math.round(rule.rate * 100),
      taxableSliceMga: slice,
      taxMga: tax,
    };
  });

  const dependentsReduction = deps * 2_000;
  const irsaNet = gross > 0 ? Math.max(3_000, irsaGross - dependentsReduction) : 0;
  const netPayable = Math.max(0, gross - cnapsEmployee - ostieEmployee - irsaNet);
  const totalEmployerCost = gross + cnapsEmployer + ostieEmployer + fmfpEmployer;

  return {
    grossSalaryMga: gross,
    cnapsBaseMga: cnapsBase,
    cnapsEmployeeMga: cnapsEmployee,
    cnapsEmployerMga: cnapsEmployer,
    ostieEmployeeMga: ostieEmployee,
    ostieEmployerMga: ostieEmployer,
    fmfpEmployerMga: fmfpEmployer,
    taxableBaseMga: taxableBase,
    irsaGrossMga: irsaGross,
    dependentsReductionMga: dependentsReduction,
    irsaNetMga: irsaNet,
    netPayableMga: netPayable,
    totalEmployerCostMga: totalEmployerCost,
    brackets,
  };
}

export function formatMga(amount: number): string {
  return `${Math.round(amount).toLocaleString('fr-FR')} Ar`;
}

export function formatCompactMga(amount: number): string {
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1).replace('.', ',')} M Ar`;
  }
  return formatMga(amount);
}

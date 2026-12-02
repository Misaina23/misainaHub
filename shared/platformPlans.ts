export type PlatformPlanId = 'essentiel' | 'pro' | 'premium';

export interface PlatformPlan {
  id: PlatformPlanId;
  name: string;
  audience: string;
  monthlyMga: number;
  serviceLevel: string;
  highlighted: boolean;
  cta: string;
  features: string[];
}

export type PlanRestrictedModuleKey = 'bigdata' | 'documents';

export function isModuleAvailableForPlan(
  planId: PlatformPlanId,
  moduleKey: string
): boolean {
  return (
    (moduleKey !== 'bigdata' && moduleKey !== 'documents') ||
    planId === 'pro' ||
    planId === 'premium'
  );
}

export const PLATFORM_PLANS: PlatformPlan[] = [
  {
    id: 'essentiel',
    name: 'Essentiel',
    audience: 'Pour démarrer avec les domaines utiles à votre activité.',
    monthlyMga: 50_000,
    serviceLevel: 'Support standard',
    highlighted: false,
    cta: 'Choisir Essentiel',
    features: [
      'Membres illimités et modules inclus au choix, sans supplément',
      'Transport, RH & paie, ventes, finance et projets',
      'Big Data BI et Documents disponibles en Pro et Premium',
      'Support standard',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    audience: 'Pour les équipes qui souhaitent un accompagnement renforcé.',
    monthlyMga: 85_000,
    serviceLevel: 'Support prioritaire',
    highlighted: true,
    cta: 'Choisir Pro',
    features: [
      'Membres illimités et domaines au choix, sans supplément',
      'Tous les domaines, dont Documents et Big Data BI',
      'Support prioritaire',
    ],
  },
  {
    id: 'premium',
    name: 'Premium',
    audience: 'Pour les structures qui souhaitent un accompagnement personnalisé.',
    monthlyMga: 125_000,
    serviceLevel: 'Accompagnement personnalisé',
    highlighted: false,
    cta: 'Choisir Premium',
    features: [
      'Membres illimités et domaines au choix, sans supplément',
      'Tous les domaines, dont Documents et Big Data BI',
      'Accompagnement personnalisé',
    ],
  },
];

export function isPlatformPlanId(value: unknown): value is PlatformPlanId {
  return PLATFORM_PLANS.some((plan) => plan.id === value);
}

export function getPlatformPlan(planId: PlatformPlanId): PlatformPlan {
  const plan = PLATFORM_PLANS.find((candidate) => candidate.id === planId);
  if (!plan) throw new Error(`Offre MisainaHUB introuvable : ${planId}`);
  return plan;
}

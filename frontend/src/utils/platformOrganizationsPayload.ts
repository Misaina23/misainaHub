import type { ErpModuleKey } from '../types/erp';
import type { PlatformPlanId } from '../../../shared/platformPlans.ts';

export interface PlatformOrganizationSummary {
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

export interface PlatformOrganizationsPayload {
  organizations: PlatformOrganizationSummary[];
  subscriptionAlerts: PlatformOrganizationSummary[];
  warning?: string;
}

function getSubscriptionAlerts(
  organizations: PlatformOrganizationSummary[],
  now: Date
): PlatformOrganizationSummary[] {
  const madagascarNow = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  const horizonDate = new Date(`${madagascarNow.toISOString().slice(0, 10)}T00:00:00.000Z`);
  horizonDate.setUTCDate(horizonDate.getUTCDate() + 30);
  const horizon = horizonDate.toISOString().slice(0, 10);
  return organizations.filter((organization) => {
    const expiresAt = organization.subscriptionExpiresAt.slice(0, 10);
    return (
      organization.status === 'active' &&
      /^\d{4}-\d{2}-\d{2}$/.test(expiresAt) &&
      Number.isFinite(Date.parse(`${expiresAt}T00:00:00Z`)) &&
      expiresAt <= horizon
    );
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOrganizationSummary(value: unknown): value is PlatformOrganizationSummary {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.structureType === 'string' &&
    typeof value.city === 'string' &&
    typeof value.ownerEmail === 'string' &&
    typeof value.createdAt === 'string' &&
    Array.isArray(value.enabledModules) &&
    typeof value.memberCount === 'number' &&
    Number.isFinite(value.memberCount)
  );
}

export function parsePlatformOrganizationsPayload(
  value: unknown,
  now: Date = new Date()
): PlatformOrganizationsPayload {
  if (!isRecord(value) || !Array.isArray(value.organizations)) {
    const message = isRecord(value) && typeof value.error === 'string'
      ? value.error
      : 'Réponse de gestion des organisations invalide.';
    throw new Error(message);
  }
  if (!value.organizations.every(isOrganizationSummary)) {
    throw new Error('Une organisation reçue du serveur ne contient pas les champs requis.');
  }
  if (value.subscriptionAlerts === undefined) {
    return {
      organizations: value.organizations,
      subscriptionAlerts: getSubscriptionAlerts(value.organizations, now),
    };
  }
  if (
    !Array.isArray(value.subscriptionAlerts) ||
    !value.subscriptionAlerts.every(isOrganizationSummary)
  ) {
    throw new Error('La liste des échéances d’abonnement reçue du serveur est invalide.');
  }
  return {
    organizations: value.organizations,
    subscriptionAlerts: value.subscriptionAlerts,
  };
}

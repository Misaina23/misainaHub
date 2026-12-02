import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePlatformOrganizationsPayload } from './platformOrganizationsPayload.ts';

const organization = {
  id: 'org-1',
  name: 'Entreprise',
  structureType: 'PME',
  city: 'Antananarivo',
  ownerEmail: 'owner@example.test',
  createdAt: '2026-12-01',
  status: 'active' as const,
  plan: 'pro' as const,
  subscriptionStatus: 'paid' as const,
  subscriptionAmountMga: 85_000,
  subscriptionExpiresAt: '2027-01-01',
  paymentReference: '',
  paymentPhone: '',
  mvolaStatus: '',
  paymentCorrelationId: '',
  adminNote: '',
  enabledModules: ['sales' as const],
  memberCount: 2,
};

test('parses organization list and subscription alerts', () => {
  assert.deepEqual(
    parsePlatformOrganizationsPayload({
      organizations: [organization],
      subscriptionAlerts: [organization],
    }),
    { organizations: [organization], subscriptionAlerts: [organization] }
  );
});

test('keeps the admin list usable and reports missing legacy alert data', () => {
  assert.deepEqual(
    parsePlatformOrganizationsPayload({ organizations: [organization] }),
    {
      organizations: [organization],
      subscriptionAlerts: [],
      warning: 'Les échéances d’abonnement ne sont pas disponibles dans la réponse du serveur.',
    }
  );
});

test('rejects malformed organizations or alert lists explicitly', () => {
  assert.throws(
    () => parsePlatformOrganizationsPayload({ organizations: [{ id: 'missing-modules' }] }),
    /champs requis/
  );
  assert.throws(
    () => parsePlatformOrganizationsPayload({ organizations: [organization], subscriptionAlerts: null }),
    /liste des échéances/
  );
});

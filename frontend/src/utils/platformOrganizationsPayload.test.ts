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

test('derives subscription alerts when a legacy server omits the alert list', () => {
  assert.deepEqual(
    parsePlatformOrganizationsPayload(
      { organizations: [organization] },
      new Date('2026-12-02T00:00:00.000Z')
    ),
    { organizations: [organization], subscriptionAlerts: [organization] }
  );
});

test('derives only active organizations with valid dates due within 30 days', () => {
  const dueLater = { ...organization, id: 'later', subscriptionExpiresAt: '2027-02-01' };
  const inactive = { ...organization, id: 'inactive', status: 'suspended' as const };
  const invalidDate = { ...organization, id: 'invalid', subscriptionExpiresAt: 'not-a-date' };
  const result = parsePlatformOrganizationsPayload(
    { organizations: [organization, dueLater, inactive, invalidDate] },
    new Date('2026-12-02T00:00:00.000Z')
  );
  assert.deepEqual(result.subscriptionAlerts, [organization]);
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

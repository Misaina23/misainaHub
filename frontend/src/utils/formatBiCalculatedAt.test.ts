import assert from 'node:assert/strict';
import test from 'node:test';
import { formatBiCalculatedAt } from './formatBiCalculatedAt.ts';

test('formats a valid BI calculation timestamp', () => {
  assert.equal(formatBiCalculatedAt('2026-12-02T10:00:00.000Z'), '2 déc. 2026, 13:00');
});

test('handles missing and malformed BI calculation timestamps', () => {
  assert.equal(formatBiCalculatedAt(undefined), 'Date de calcul indisponible');
  assert.equal(formatBiCalculatedAt('not-a-date'), 'Date de calcul indisponible');
});

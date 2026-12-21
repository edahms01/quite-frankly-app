import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pollerProblem } from './substackFreshness.mjs';

const now = Date.parse('2026-12-21T12:00:00.000Z');

test('a recent successful poll is healthy', () => {
  assert.equal(pollerProblem({ lastSuccessAt: '2026-12-21T11:00:00.000Z' }, { now }), null);
});

test('no successful poll for over 3 hours is a problem', () => {
  assert.match(pollerProblem({ lastSuccessAt: '2026-12-21T08:00:00.000Z' }, { now }), /2026-12-21T08:00/);
});

test('a missing or unreadable status is a problem, not a pass', () => {
  assert.match(pollerProblem({ lastSuccessAt: null }, { now }), /never/);
  assert.match(pollerProblem({}, { now }), /never/);
});

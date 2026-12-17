import test from 'node:test';
import assert from 'node:assert/strict';
import { getDashboardTab, parsePathToRoute } from './routes.ts';

test('maps public paths and rejects unknown routes', () => {
  assert.equal(parsePathToRoute('/'), 'home');
  assert.equal(parsePathToRoute('/search'), 'search');
  assert.equal(parsePathToRoute('/admin'), 'admin');
  assert.equal(parsePathToRoute('/unknown'), 'home');
});

test('reads dashboard tab from URL and falls back to overview', () => {
  assert.equal(getDashboardTab('?tab=find_buyers'), 'find_buyers');
  assert.equal(getDashboardTab('?tab='), 'overview');
  assert.equal(getDashboardTab(''), 'overview');
});

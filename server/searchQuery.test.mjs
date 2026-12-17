import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWebSearchTerms } from './searchQuery.mjs';

test('builds real search operators for content kinds', () => {
  assert.equal(buildWebSearchTerms('قطعه خودرو', 'documents'), 'قطعه خودرو (filetype:pdf OR filetype:doc OR filetype:xls OR filetype:ppt)');
  assert.equal(buildWebSearchTerms('قطعه خودرو', 'videos'), 'قطعه خودرو video');
  assert.equal(buildWebSearchTerms('قطعه خودرو', 'all'), 'قطعه خودرو');
});

test('adds a bounded date operator', () => {
  const now = Date.UTC(2026, 11, 17);
  assert.equal(buildWebSearchTerms('قطعه خودرو', 'all', 'week', now), 'قطعه خودرو after:2026-12-10');
});

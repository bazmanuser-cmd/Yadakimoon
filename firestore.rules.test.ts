import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isValidEntityId, sanitizeExternalUrl } from './src/modules/validation/payloadGuards';

test('Dirty Dozen security rules & payload invariants are enforced in rules and guards', () => {
  const rulesText = fs.readFileSync('firestore.rules', 'utf8');

  // 1. Default deny fallback present
  assert.ok(rulesText.includes('allow read, write: if false;'), 'Missing explicit deny fallback');

  // 2. PII isolation on users/{uid}/private/{docId}
  assert.ok(rulesText.includes('match /private/{docId}'), 'Missing private PII subcollection rule');

  // 3. Strict Auth-First Gate: no anonymous public catalog/user reads or wildcard public listing
  assert.ok(!rulesText.includes('match /reports/{reportId} {\n      allow read: if true;'));
  assert.ok(rulesText.includes('allow list: if isSignedIn() && (isAdmin() || existing().role in'), 'Users list must require isSignedIn()');
  assert.ok(!rulesText.includes('allow list: if true;'), 'Catalog/reviews must require isSignedIn() instead of public allow list: if true');

  // 4. Server-stamped 24-hour listing ceiling enforced in Firestore rules
  assert.ok(rulesText.includes('duration.value(24, \'h\')'), 'Missing 24h TTL ceiling in firestore.rules');

  // 5. Role escalation & self-verification blocked on user self-create/self-update
  assert.ok(rulesText.includes("data.role in ['PRIVATE_CUSTOMER', 'CORPORATE_CUSTOMER', 'SMALL_SELLER', 'LARGE_SELLER']"));
  assert.ok(rulesText.includes('incoming().role == existing().role'));
  assert.ok(rulesText.includes('incoming().businessVerified == false'));

  // 6. Path traversal & injection rejected by entity ID guard
  assert.equal(isValidEntityId('../admin'), false);
  assert.equal(isValidEntityId('lst_camry_brake_01'), true);

  // 7. XSS URI protocols blocked
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeExternalUrl('https://duckduckgo.com/?q=test'), 'https://duckduckgo.com/?q=test');
});

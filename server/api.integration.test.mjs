import test from 'node:test';
import assert from 'node:assert/strict';

const apiUrl = process.env.TEST_API_URL?.replace(/\/+$/, '');
const testEmail = process.env.TEST_AUTH_EMAIL;
const testPassword = process.env.TEST_AUTH_PASSWORD;

test('API health is real and database-backed', {
  skip: !apiUrl ? 'TEST_API_URL is not configured' : false,
}, async () => {
  const response = await fetch(`${apiUrl}/api/health`);
  assert.equal(response.ok, true);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.database, 'ok');
});

test('authorization rejects anonymous admin status', {
  skip: !apiUrl ? 'TEST_API_URL is not configured' : false,
}, async () => {
  const response = await fetch(`${apiUrl}/api/admin/system-status`);
  assert.equal(response.status, 401);
});

test('authenticates a configured test account', {
  skip: !apiUrl || !testEmail || !testPassword
    ? 'TEST_API_URL, TEST_AUTH_EMAIL and TEST_AUTH_PASSWORD are not configured'
    : false,
}, async () => {
  const response = await fetch(`${apiUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });
  assert.equal(response.ok, true);
  const payload = await response.json();
  assert.ok(payload.token);
});

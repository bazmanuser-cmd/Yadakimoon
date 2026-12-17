import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {
  resolveDatabaseConfig,
  validateDatabaseConfig,
  formatDatabaseError,
  databaseConfigSummary,
  checkDatabaseConnection,
  createPoolOptions,
} from './database.mjs';

test('resolves DATABASE_URL without exposing password', () => {
  const config = resolveDatabaseConfig({
    DATABASE_URL: 'mysql://app_user:secret@mysql.example.com:3307/yadakimoon',
  });
  assert.equal(config.host, 'mysql.example.com');
  assert.equal(config.port, 3307);
  assert.equal(config.database, 'yadakimoon');
  assert.equal(config.password, 'secret');
  assert.equal(databaseConfigSummary(config).password, undefined);
});

test('supports DB_* environment variables and validates pool settings', () => {
  const config = resolveDatabaseConfig({
    DB_HOST: 'db.internal',
    DB_PORT: '3306',
    DB_USER: 'app',
    DB_PASSWORD: 'secret',
    DB_NAME: 'yadakimoon',
    DB_CONNECTION_LIMIT: '15',
  });
  assert.equal(config.connectionLimit, 15);
  assert.doesNotThrow(() => validateDatabaseConfig(config));
});

const RSA_PUBLIC_KEY_PEM = crypto
  .generateKeyPairSync('rsa', { modulusLength: 2048 })
  .publicKey.export({ type: 'spki', format: 'pem' });
const EC_PUBLIC_KEY_PEM = crypto
  .generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  .publicKey.export({ type: 'spki', format: 'pem' });
const PRIVATE_KEY =
  '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFA\n-----END PRIVATE KEY-----\n';

function writeTempFile(name, content) {
  const file = path.join(os.tmpdir(), `ym-db-test-${process.pid}-${name}`);
  fs.writeFileSync(file, content);
  return file;
}

test('reads a trusted RSA public key and wires it into mysql2 without allowPublicKeyRetrieval', () => {
  const pubFile = writeTempFile('public.pem', RSA_PUBLIC_KEY_PEM);
  const config = resolveDatabaseConfig({
    DB_HOST: '127.0.0.1',
    DB_SSL: 'false',
    DB_USER: 'app',
    DB_NAME: 'app',
    DB_SERVER_PUBLIC_KEY_PATH: pubFile,
  });
  assert.match(config.serverPublicKey, /BEGIN PUBLIC KEY/);
  assert.equal(config.ssl, false);
  assert.doesNotThrow(() => validateDatabaseConfig(config));
  const options = createPoolOptions(config);
  assert.equal(options.serverPublicKey, RSA_PUBLIC_KEY_PEM);
  assert.ok(!('allowPublicKeyRetrieval' in options), 'allowPublicKeyRetrieval must never be set');
  assert.equal(options.ssl, undefined);
});

test('rejects a missing public key file with a clear error', () => {
  assert.throws(
    () => resolveDatabaseConfig({ DB_SERVER_PUBLIC_KEY_PATH: '/nonexistent/public_key.pem' }),
    /DB_SERVER_PUBLIC_KEY_PATH.*cannot be read/i,
  );
});

test('rejects an invalid public key file', () => {
  const badFile = writeTempFile('bad.pem', 'this is not a pem key');
  assert.throws(
    () => resolveDatabaseConfig({ DB_SERVER_PUBLIC_KEY_PATH: badFile }),
    /must point to a PEM-encoded public key/i,
  );
});

test('rejects a structurally invalid public key even when PEM markers are present', () => {
  const file = writeTempFile('struct-bad.pem', '-----BEGIN PUBLIC KEY-----\nNOT-A-REAL-KEY\n-----END PUBLIC KEY-----\n');
  assert.throws(
    () => resolveDatabaseConfig({ DB_SERVER_PUBLIC_KEY_PATH: file }),
    /invalid public key/i,
  );
});

test('rejects a non-RSA public key', () => {
  const file = writeTempFile('ec.pem', EC_PUBLIC_KEY_PEM);
  assert.throws(
    () => resolveDatabaseConfig({ DB_SERVER_PUBLIC_KEY_PATH: file }),
    /must be an RSA public key/i,
  );
});

test('reports an unreadable key file clearly', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ym-db-unreadable-'));
  assert.throws(
    () => resolveDatabaseConfig({ DB_SERVER_PUBLIC_KEY_PATH: dir }),
    /cannot be read/i,
  );
});

test('refuses to accept a private key file', () => {
  const privFile = writeTempFile('priv.pem', PRIVATE_KEY);
  assert.throws(
    () => resolveDatabaseConfig({ DB_SERVER_PUBLIC_KEY_PATH: privFile }),
    /Private keys are not accepted/i,
  );
});

test('enables TLS only with a trusted CA on IP and localhost hosts', () => {
  const withCa = resolveDatabaseConfig({
    DB_HOST: '127.0.0.1',
    DB_SSL: 'true',
    DB_SSL_CA: 'FAKE-CA',
    DB_SSL_SERVERNAME: 'db.internal',
  });
  assert.doesNotThrow(() => validateDatabaseConfig(withCa));
  const options = createPoolOptions(withCa);
  assert.equal(options.ssl.rejectUnauthorized, true);
  assert.equal(options.ssl.ca, 'FAKE-CA');
  assert.equal(options.ssl.servername, 'db.internal');

  const withoutCa = resolveDatabaseConfig({ DB_HOST: '127.0.0.1', DB_SSL: 'true' });
  assert.throws(() => validateDatabaseConfig(withoutCa), /requires a trusted CA/i);

  const hostnameNoCa = resolveDatabaseConfig({ DB_HOST: 'db.internal', DB_SSL: 'true' });
  assert.doesNotThrow(() => validateDatabaseConfig(hostnameNoCa));
});

test('retains DB_* and MYSQL_* compatibility and keeps DATABASE_URL optional', () => {
  const legacy = resolveDatabaseConfig({
    MYSQL_HOST: 'sql.local',
    MYSQL_PORT: '3307',
    MYSQL_USER: 'legacy',
    MYSQL_PASSWORD: 'pw',
    MYSQL_DATABASE: 'yadakimoon',
    DB_SSL: 'false',
    DB_SERVER_PUBLIC_KEY_PATH: writeTempFile('k.pem', RSA_PUBLIC_KEY_PEM),
  });
  assert.equal(legacy.host, 'sql.local');
  assert.equal(legacy.port, 3307);
  assert.equal(legacy.user, 'legacy');
  assert.equal(legacy.password, 'pw');
  assert.equal(legacy.database, 'yadakimoon');
  assert.doesNotThrow(() => validateDatabaseConfig(legacy));
});

test('classifies connection refusal, lost connection, and authentication failures without secrets', () => {
  const config = resolveDatabaseConfig({ DB_HOST: 'db.example', DB_NAME: 'app', DB_USER: 'app' });
  const refused = formatDatabaseError({ code: 'ECONNREFUSED' }, config);
  const lost = formatDatabaseError({ code: 'PROTOCOL_CONNECTION_LOST' }, config);
  const denied = formatDatabaseError({ code: 'ER_ACCESS_DENIED_ERROR', message: 'secret password' }, config);
  assert.match(refused, /DATABASE_UNAVAILABLE.*refused/i);
  assert.match(refused, /db\.example:3306\/app/);
  assert.match(lost, /CONNECTION_TIMEOUT/i);
  assert.match(denied, /AUTHENTICATION_FAILED/i);
  assert.doesNotMatch(`${refused} ${lost} ${denied}`, /secret|password/i);
});

test('explains disabled public-key retrieval safely', () => {
  const config = resolveDatabaseConfig({ DB_HOST: 'db.example', DB_NAME: 'app', DB_USER: 'app' });
  const message = formatDatabaseError({ code: 'ER_PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED' }, config);
  assert.match(message, /DB_SSL=true/);
  assert.doesNotMatch(message, /secret|password/i);
});

test('connection check returns actual server version and exposes failures to callers', async () => {
  assert.deepEqual(await checkDatabaseConnection({
    query: async () => [[{ version: '8.0.46' }]],
  }), { ok: true, version: '8.0.46' });
  await assert.rejects(checkDatabaseConnection({
    query: async () => { throw Object.assign(new Error('offline'), { code: 'ECONNREFUSED' }); },
  }), { code: 'ECONNREFUSED' });
});

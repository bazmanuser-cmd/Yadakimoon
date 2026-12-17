import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkDatabaseConnection,
  createDatabasePool,
  resolveDatabaseConfig,
} from './database.mjs';

const testUrl = process.env.MYSQL_TEST_URL;

test('connects to the configured MySQL integration database', {
  skip: !testUrl ? 'MYSQL_TEST_URL is not configured' : false,
}, async () => {
  const config = resolveDatabaseConfig({ DATABASE_URL: testUrl });
  const pool = createDatabasePool(config);
  try {
    const result = await checkDatabaseConnection(pool);
    assert.equal(result.ok, true);
    assert.ok(result.version);
  } finally {
    await pool.end();
  }
});

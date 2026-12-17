import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitForServer(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`, {
        headers: { Connection: 'close' },
      });
      return res;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error('server did not become reachable in time');
}

test('server boots in degraded mode and reports unhealthy when MySQL is unreachable', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yadak-startup-'));
  const keyPath = path.join(tmpDir, 'public_key.pem');
  const key = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey;
  fs.writeFileSync(keyPath, key.export({ type: 'spki', format: 'pem' }));

  const port = await freePort();
  const child = spawn(process.execPath, ['server/index.mjs'], {
    cwd: rootDir,
    env: {
      ...process.env,
      PORT: String(port),
      DB_HOST: '127.0.0.1',
      DB_PORT: '1',
      DB_USER: 'yadakimoon',
      DB_PASSWORD: '',
      DB_NAME: 'yadakimoon',
      DB_SSL: 'false',
      DB_SERVER_PUBLIC_KEY_PATH: keyPath,
      DB_CONNECT_TIMEOUT_MS: '1000',
      UPLOAD_DIR: path.join(tmpDir, 'uploads'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  child.stdout.on('data', () => {});

  try {
    const res = await waitForServer(port, 20_000);
    assert.equal(res.status, 503);
    const payload = await res.json();
    assert.equal(payload.ok, false);
    assert.equal(payload.database, 'unavailable');
    assert.equal(payload.degraded, true);
    const serialized = JSON.stringify(payload);
    assert.ok(!serialized.toLowerCase().includes('password'));
    assert.ok(!serialized.includes('DB_PASSWORD'));
  } finally {
    child.kill('SIGTERM');
    await Promise.race([
      new Promise((r) => child.once('exit', r)),
      new Promise((r) => setTimeout(r, 8_000)),
    ]);
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL');
      await new Promise((r) => child.once('exit', r));
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

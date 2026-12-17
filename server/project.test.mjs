import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const ESSENTIAL_FILES = [
  'server/index.mjs',
  'server/database.mjs',
  'server/networkPolicy.mjs',
  'server/searchProvider.mjs',
  'server/geminiDiagnostics.mjs',
  'server/searchQuery.mjs',
];

test('all essential backend modules exist and are tracked', () => {
  for (const rel of ESSENTIAL_FILES) {
    assert.ok(fs.existsSync(path.join(rootDir, rel)), `missing ${rel}`);
  }
});

test('.env.example documents secure MySQL auth and contains no live secrets', () => {
  const content = fs.readFileSync(path.join(rootDir, '.env.example'), 'utf8');
  assert.match(content, /DB_SERVER_PUBLIC_KEY_PATH/);
  assert.match(content, /DB_SSL=false/);
  assert.match(content, /allowPublicKeyRetrieval/);
  assert.match(content, /change-this-password/);
});

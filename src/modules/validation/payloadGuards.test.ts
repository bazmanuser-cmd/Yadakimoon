import test from 'node:test';
import assert from 'node:assert/strict';
import { buildExcelCompatibleCsv } from './payloadGuards.ts';

test('protects CSV formula cells', () => {
  const csv = buildExcelCompatibleCsv(['نام'], [['=HYPERLINK("https://bad.example")']]);
  assert.match(csv, /'=/);
  assert.doesNotMatch(csv, /^"=HYPERLINK/m);
});

test('keeps numeric values numeric and quotes commas', () => {
  const csv = buildExcelCompatibleCsv(['موجودی', 'نام'], [[-10, 'قطعه, اصلی']]);
  assert.match(csv, /-10/);
  assert.match(csv, /"قطعه, اصلی"/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyGeminiError,
  selectAvailableGeminiModel,
} from './geminiDiagnostics.mjs';

test('selects only a model actually returned by Gemini', () => {
  assert.equal(
    selectAvailableGeminiModel(['models/gemini-2.5-flash-lite', 'models/gemini-2.5-flash'], 'models/gemini-2.0-flash'),
    'gemini-2.5-flash',
  );
});

test('returns empty model selection when no compatible model is available', () => {
  assert.equal(selectAvailableGeminiModel(['models/text-embedding-004']), '');
});

test('classifies Gemini API error categories', () => {
  assert.equal(classifyGeminiError({ status: 401, message: 'API key not valid' }).code, 'INVALID_API_KEY');
  assert.equal(classifyGeminiError({ status: 403, message: 'API has not been used' }).code, 'API_NOT_ENABLED');
  assert.equal(classifyGeminiError({ status: 403, message: 'Permission denied' }).code, 'API_FORBIDDEN');
  assert.equal(classifyGeminiError({ status: 404, message: 'Model not found' }).code, 'MODEL_UNAVAILABLE');
  assert.equal(classifyGeminiError({ status: 429, message: 'Quota exceeded' }).code, 'QUOTA_EXCEEDED');
  assert.equal(classifyGeminiError({ message: 'fetch failed ECONNREFUSED' }).code, 'NETWORK_ERROR');
});

test('classifies quota versus rate-limit errors separately', () => {
  assert.equal(classifyGeminiError({ status: 429, message: 'Resource exhausted' }).code, 'QUOTA_EXCEEDED');
  assert.equal(classifyGeminiError({ status: 429, message: 'Too many requests' }).code, 'RATE_LIMITED');
});

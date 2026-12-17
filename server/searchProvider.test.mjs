import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeBingRedirectUrl,
  classifySearchError,
  deduplicateSearchResults,
  normalizeSearchProviderResults,
  parseBingSearchHtml,
  parseDuckDuckGoSearchHtml,
  parseSearchProviders,
  sanitizeHttpUrl,
  searchWithFallback,
} from './searchProvider.mjs';

test('parses ordered providers and keeps keys server-side', () => {
  const providers = parseSearchProviders({
    SEARCH_API_URLS: 'https://one.example/api/search, https://two.example/api/search',
    SEARCH_API_KEYS: 'key-one,key-two',
  });

  assert.equal(providers.length, 2);
  assert.equal(providers[0].host, 'one.example');
  assert.equal(providers[0].key, 'key-one');
  assert.equal(providers[1].key, 'key-two');
});

test('decodes Bing redirect URL and parses actual result markup', () => {
  const target = 'https://example.com/article';
  const encoded = Buffer.from(target).toString('base64url');
  assert.equal(decodeBingRedirectUrl(`https://www.bing.com/ck/a?u=a1${encoded}`), target);
  const html = `
    <li class="b_algo">
      <h2><a href="https://example.com/a">Example <strong>Result</strong></a></h2>
      <p>Useful &amp; safe snippet</p>
    </li>`;
  const results = parseBingSearchHtml(html);
  assert.equal(results.length, 1);
  assert.equal(results[0].title, 'Example Result');
  assert.equal(results[0].snippet, 'Useful & safe snippet');
});

test('parses DuckDuckGo results, unwraps redirects and drops invalid URLs', () => {
  const html = `
    <a class="result__a" href="https://duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fitem">Useful &amp; Real</a>
    <div class="result__snippet">Actual <b>description</b></div>
    <a class="result__a" href="javascript:alert(1)">Unsafe</a>`;
  const results = parseDuckDuckGoSearchHtml(html);
  assert.equal(results.length, 1);
  assert.equal(results[0].url, 'https://example.com/item');
  assert.equal(results[0].title, 'Useful & Real');
});

test('normalizes and deduplicates result URLs while rejecting non-HTTP schemes', () => {
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), null);
  const results = deduplicateSearchResults([
    { title: 'One', url: 'https://example.com/a#one' },
    { title: 'Duplicate', url: 'https://example.com/a#two' },
  ]);
  assert.equal(results.length, 1);
  assert.equal(results[0].url, 'https://example.com/a');
});

test('search fallback continues after HTTP 202, empty results and provider failures', async () => {
  const calls = [];
  const outcome = await searchWithFallback([
    { name: 'ddg', search: async () => { calls.push('ddg'); throw new Error('HTTP 202'); } },
    { name: 'bing', search: async () => { calls.push('bing'); return []; } },
    { name: 'other', search: async () => { calls.push('other'); return [{ title: 'real', url: 'https://example.com/' }]; } },
  ]);
  assert.deepEqual(calls, ['ddg', 'bing', 'other']);
  assert.equal(outcome.source, 'other');
  assert.equal(outcome.errors.length, 1);
  assert.equal(outcome.results[0].title, 'real');
});

test('reports all providers failing without manufacturing results', async () => {
  const outcome = await searchWithFallback([
    { name: 'ddg', search: async () => { throw new Error('unavailable'); } },
    { name: 'bing', search: async () => { throw new Error('unavailable'); } },
  ]);
  assert.deepEqual(outcome.results, []);
  assert.equal(outcome.errors.length, 2);
});

test('rejects invalid provider URLs and credentials in URL', () => {
  const providers = parseSearchProviders({
    SEARCH_API_URLS: 'file:///tmp/search,https://user:pass@bad.example/search,https://good.example/search',
  });
  assert.equal(providers.length, 1);
  assert.equal(providers[0].host, 'good.example');
});

test('normalizes provider JSON and removes incomplete results', () => {
  const results = normalizeSearchProviderResults({
    results: [
      { title: 'Real result', url: 'https://example.com/a', description: 'Snippet', thumbnail: 'https://example.com/a.jpg' },
      { title: 'Missing URL' },
    ],
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].snippet, 'Snippet');
  assert.equal(results[0].imageUrl, 'https://example.com/a.jpg');
});

test('rejects invalid provider JSON shape', () => {
  assert.throws(() => normalizeSearchProviderResults({ ok: true }), /results or items/);
});

test('classifies search timeouts and rate limits', () => {
  assert.equal(classifySearchError(new Error('Request timed out')).code, 'TIMEOUT');
  assert.equal(classifySearchError(new Error('HTTP 429 rate limit')).code, 'RATE_LIMITED');
});

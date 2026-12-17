import crypto from 'node:crypto';

export function parseSearchProviders(env = process.env) {
  const urls = (env.SEARCH_API_URLS || env.SEARCH_API_URL || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const keys = (env.SEARCH_API_KEYS || env.SEARCH_API_KEY || '')
    .split(',')
    .map((value) => value.trim());
  return urls.map((rawUrl, index) => {
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return null;
    }
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) return null;
    return {
      id: crypto.createHash('sha256').update(parsed.toString()).digest('hex').slice(0, 12),
      url: parsed.toString(),
      host: parsed.host,
      key: keys[index] || '',
    };
  }).filter(Boolean);
}

export function normalizeSearchProviderResults(payload) {
  if (
    !Array.isArray(payload) &&
    !Array.isArray(payload?.results) &&
    !Array.isArray(payload?.items)
  ) {
    throw new Error('Search provider JSON must contain results or items array');
  }

  const rawResults = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.results)
      ? payload.results
      : Array.isArray(payload?.items)
        ? payload.items
        : [];
  return rawResults.map((item) => ({
    title: String(item?.title || '').trim(),
    url: String(item?.url || '').trim(),
    snippet: String(item?.snippet || item?.description || '').trim(),
    imageUrl: String(item?.imageUrl || item?.image_url || item?.thumbnail || '').trim(),
  })).filter((item) => item.title && item.url);
}

export function sanitizeHttpUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) return null;
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return null;
  }
}

function decodeHtml(value) {
  return String(value || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ');
}

export function deduplicateSearchResults(results) {
  const seen = new Set();
  return results.flatMap((item) => {
    const url = sanitizeHttpUrl(item.url);
    if (!url || seen.has(url)) return [];
    seen.add(url);
    return [{ ...item, url, sourceHost: new URL(url).host }];
  });
}

export function parseDuckDuckGoSearchHtml(html) {
  const results = [];
  const linkPattern = /<a[^>]+class=["'][^"']*\bresult__a\b[^"']*["'][^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const match of String(html || '').matchAll(linkPattern)) {
    let rawUrl = match[1].replaceAll('&amp;', '&');
    try {
      const parsed = new URL(rawUrl, 'https://duckduckgo.com');
      rawUrl = parsed.searchParams.get('uddg') || parsed.toString();
    } catch {
      continue;
    }
    const url = sanitizeHttpUrl(rawUrl);
    const title = decodeHtml(match[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (!url || !title) continue;

    const resultEnd = String(html).indexOf('<a', match.index + match[0].length);
    const block = String(html).slice(match.index, resultEnd > -1 ? resultEnd : undefined);
    const snippetMatch = block.match(/class=["'][^"']*\bresult__snippet\b[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|td|div)>/i);
    const snippet = snippetMatch
      ? decodeHtml(snippetMatch[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 320)
      : '';
    results.push({ title, url, sourceHost: new URL(url).host, snippet, imageUrl: '' });
    if (results.length >= 8) break;
  }
  return deduplicateSearchResults(results);
}

export async function searchWithFallback(providers) {
  const errors = [];
  for (const provider of providers) {
    try {
      const results = deduplicateSearchResults(await provider.search());
      if (results.length) return { results, source: provider.name, errors };
    } catch (error) {
      errors.push({ provider: provider.name, error });
    }
  }
  return { results: [], source: '', errors };
}

export function decodeBingRedirectUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const encoded = parsed.searchParams.get('u') || '';
    if (encoded.startsWith('a1')) {
      const decoded = Buffer.from(encoded.slice(2), 'base64url').toString('utf8');
      return decoded.startsWith('http://') || decoded.startsWith('https://') ? decoded : '';
    }
    return sanitizeHttpUrl(rawUrl) || '';
  } catch {
    return '';
  }
}

export function parseBingSearchHtml(html) {
  const results = [];
  const seen = new Set();
  const blockPattern = /<li[^>]+class="b_algo"[^>]*>([\s\S]*?)<\/li>/gi;
  for (const match of html.matchAll(blockPattern)) {
    const block = match[1];
    const titleMatch = block.match(/<h2[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!titleMatch) continue;
    const url = sanitizeHttpUrl(decodeBingRedirectUrl(titleMatch[1].replaceAll('&amp;', '&')));
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const snippetMatch = block.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    const title = decodeHtml(titleMatch[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    const snippet = snippetMatch
      ? decodeHtml(snippetMatch[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
      : '';
    if (title) results.push({ title, url, snippet, sourceHost: new URL(url).host, imageUrl: '' });
    if (results.length >= 8) break;
  }
  return results;
}

export function classifySearchError(error) {
  const message = String(error?.message || error || '').toLowerCase();
  if (/timed out|timeout/i.test(message)) {
    return { status: 504, code: 'TIMEOUT', message: 'درخواست جست‌وجو بیش از زمان مجاز پاسخ داد.' };
  }
  if (/429|rate limit|too many requests/i.test(message)) {
    return { status: 429, code: 'RATE_LIMITED', message: 'محدودیت درخواست جست‌وجو فعال است.' };
  }
  if (/econnrefused|enotfound|fetch failed|network/i.test(message)) {
    return { status: 502, code: 'BACKEND_CONNECTION', message: 'اتصال بک‌اند به منبع جست‌وجو برقرار نشد.' };
  }
  return { status: 502, code: 'SOURCE_UNAVAILABLE', message: 'منبع جست‌وجو در دسترس نیست.' };
}

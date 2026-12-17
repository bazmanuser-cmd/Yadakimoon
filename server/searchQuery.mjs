const KIND_OPERATORS = {
  images: 'images',
  videos: 'video',
  news: 'news',
  articles: 'article',
  documents: '(filetype:pdf OR filetype:doc OR filetype:xls OR filetype:ppt)',
  sites: 'website',
};

export function buildWebSearchTerms(query, kind = 'all', date = 'any', now = Date.now()) {
  const dateRanges = {
    day: 24 * 3600_000,
    week: 7 * 24 * 3600_000,
    month: 30 * 24 * 3600_000,
    year: 365 * 24 * 3600_000,
  };
  return [
    query.trim(),
    KIND_OPERATORS[kind] || '',
    dateRanges[date] ? `after:${new Date(now - dateRanges[date]).toISOString().slice(0, 10)}` : '',
  ].filter(Boolean).join(' ');
}

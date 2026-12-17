export const PUBLIC_ROUTES = [
  'home',
  'search',
  'parts',
  'listings',
  'sellers',
  'ai',
  'auth',
  'dashboard',
  'about',
  'guide',
  'faq',
  'terms',
  'privacy',
  'contact',
] as const;

export function parsePathToRoute(pathname: string): string {
  const clean = pathname.replace(/^\/+|\/+$/g, '');
  if (!clean) return 'home';
  if (clean === 'admin') return 'admin';
  return (PUBLIC_ROUTES as readonly string[]).includes(clean) ? clean : 'home';
}

export function getDashboardTab(search: string): string {
  const tab = new URLSearchParams(search).get('tab')?.trim();
  return tab || 'overview';
}

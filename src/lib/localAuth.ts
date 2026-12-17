export interface LocalUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  phoneNumber: string | null;
  providerData: Array<{ providerId: string; email: string | null }>;
  verificationEmailSent?: boolean;
}

const TOKEN_KEY = 'ydk_local_session';
const API_BASE_URL = window.location.origin;
const listeners = new Set<(user: LocalUser | null) => void>();

function notify(user: LocalUser | null) {
  listeners.forEach((listener) => listener(user));
}

function getToken(): string {
  return localStorage.getItem(TOKEN_KEY) || '';
}

async function request(path: string, init: RequestInit = {}) {
  const res = await fetch(new URL(path, API_BASE_URL), init);
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(payload.error || `خطای سرور (${res.status})`);
  return payload;
}

async function saveSession(token: string, user: LocalUser): Promise<LocalUser> {
  localStorage.setItem(TOKEN_KEY, token);
  notify(user);
  return user;
}

export function onAuthStateChanged(callback: (user: LocalUser | null) => void): () => void {
  listeners.add(callback);
  const token = getToken();
  void (async () => {
    if (!token) {
      callback(null);
      return;
    }
    try {
      const payload = await request('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      callback(payload.user as LocalUser);
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      callback(null);
    }
  })();
  return () => listeners.delete(callback);
}

export async function registerWithEmail(email: string, password: string): Promise<LocalUser> {
  const payload = await request('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const user = await saveSession(payload.token, payload.user);
  return { ...user, verificationEmailSent: Boolean(payload.verificationEmailSent) };
}

export const loginWithEmail = async (email: string, password: string): Promise<LocalUser> => {
  const payload = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return saveSession(payload.token, payload.user);
};

export async function resetPasswordByEmail(email: string): Promise<void> {
  await request('/api/auth/reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
}

export async function resetPasswordWithToken(token: string, newPassword: string): Promise<void> {
  await request('/api/auth/reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, newPassword }),
  });
}

export async function resendVerificationEmail(): Promise<void> {
  const token = getToken();
  if (!token) throw new Error('برای ارسال ایمیل تأیید ابتدا وارد شوید.');
  await request('/api/auth/send-verification', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function logOut(): Promise<void> {
  const token = getToken();
  if (token) {
    await request('/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }
  localStorage.removeItem(TOKEN_KEY);
  notify(null);
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

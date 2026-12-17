export interface LocalUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  phoneNumber: string | null;
  providerData: Array<{ providerId: string; email: string | null }>;
  verificationEmailSent?: boolean;
}

export interface ConfirmationResult {
  confirm(code: string): Promise<LocalUser>;
}

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken(options?: { prompt?: string }): void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient(config: {
            client_id: string;
            scope: string;
            callback(response: GoogleTokenResponse): void;
            error_callback?(error: { type?: string; message?: string }): void;
          }): GoogleTokenClient;
        };
      };
    };
  }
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

export async function signInWithGoogle(): Promise<LocalUser> {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!clientId || !oauth2) {
    throw new Error('ورود Google هنوز آماده نیست. صفحه را رفرش کنید.');
  }

  const accessToken = await new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      callback(response) {
        if (response.access_token) {
          resolve(response.access_token);
          return;
        }
        reject(new Error(response.error_description || response.error || 'ورود Google ناموفق بود.'));
      },
      error_callback(error) {
        reject(new Error(error.message || 'ورود Google لغو یا مسدود شد.'));
      },
    });
    client.requestAccessToken({ prompt: '' });
  });

  const payload = await request('/api/auth/google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accessToken }),
  });
  return saveSession(payload.token, payload.user);
}

export async function resetPasswordByEmail(_email: string): Promise<void> {
  throw new Error('بازیابی رمز عبور در این نسخهٔ خودمیزبان غیرفعال است.');
}

export async function resendVerificationEmail(): Promise<void> {
  const token = getToken();
  if (!token) throw new Error('برای ارسال ایمیل تأیید ابتدا وارد شوید.');
  await request('/api/auth/send-verification', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function requestPhoneOtp(_phoneNumber: string, _recaptchaContainerId: string): Promise<ConfirmationResult> {
  throw new Error('ورود با شماره تلفن در نسخهٔ خودمیزبان غیرفعال است.');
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

export async function getFirebaseAuthHeaders(): Promise<Record<string, string>> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

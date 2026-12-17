import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  getRedirectResult,
  setPersistence,
  signInWithRedirect,
} from 'firebase/auth';

const googleApp = initializeApp({
  apiKey: import.meta.env.VITE_GOOGLE_API_KEY,
  authDomain: import.meta.env.VITE_GOOGLE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_GOOGLE_PROJECT_ID,
  appId: import.meta.env.VITE_GOOGLE_APP_ID,
  messagingSenderId: import.meta.env.VITE_GOOGLE_MESSAGING_SENDER_ID,
});
const googleAuth = getAuth(googleApp);
const googleProvider = new GoogleAuthProvider();
void setPersistence(googleAuth, browserLocalPersistence).catch(() => {});

export interface LocalUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  phoneNumber: string | null;
  providerData: Array<{ providerId: string; email: string | null }>;
}

export interface ConfirmationResult {
  confirm(code: string): Promise<LocalUser>;
}

const TOKEN_KEY = 'ydk_local_session';
const GOOGLE_REDIRECT_KEY = 'ydk_google_redirect_pending';
const API_BASE_URL = window.location.origin;
const listeners = new Set<(user: LocalUser | null) => void>();
let googleRedirectCompletionPromise: Promise<LocalUser | null> | null = null;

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

async function saveSession(
  token: string,
  user: LocalUser,
  shouldNotify = true,
): Promise<LocalUser> {
  localStorage.setItem(TOKEN_KEY, token);
  if (shouldNotify) notify(user);
  return user;
}

async function completeGoogleRedirect(): Promise<LocalUser | null> {
  if (googleRedirectCompletionPromise) return googleRedirectCompletionPromise;

  googleRedirectCompletionPromise = (async () => {
    let authReadyTimeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        googleAuth.authStateReady(),
        new Promise<null>((resolve) => {
          authReadyTimeoutId = setTimeout(() => resolve(null), 3000);
        }),
      ]);
    } finally {
      if (authReadyTimeoutId) clearTimeout(authReadyTimeoutId);
    }
    let redirectUser = googleAuth.currentUser;

    if (!redirectUser) {
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      try {
        const redirectResult = await Promise.race([
          getRedirectResult(googleAuth),
          new Promise<null>((resolve) => {
            timeoutId = setTimeout(() => resolve(null), 3000);
          }),
        ]);
        redirectUser = redirectResult?.user ?? googleAuth.currentUser;
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    }

    if (!redirectUser) {
      for (let attempt = 0; attempt < 10 && !redirectUser; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        redirectUser = googleAuth.currentUser;
      }
    }

    if (!redirectUser) return null;
    const idToken = await redirectUser.getIdToken();
    const payload = await request('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    await saveSession(payload.token, payload.user, false);
    return payload.user as LocalUser;
  })();

  return googleRedirectCompletionPromise;
}

export function onAuthStateChanged(callback: (user: LocalUser | null) => void): () => void {
  listeners.add(callback);
  const token = getToken();
  const googleRedirectPending = localStorage.getItem(GOOGLE_REDIRECT_KEY) === '1';
  void (async () => {
    if (token && !googleRedirectPending) {
      try {
        const payload = await request('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        callback(payload.user as LocalUser);
        return;
      } catch {
        localStorage.removeItem(TOKEN_KEY);
      }
    }

    if (googleRedirectPending) {
      try {
        const localUser = await completeGoogleRedirect();
        if (localUser) {
          callback(localUser);
          return;
        }
      } catch (error) {
        console.error('Google redirect completion failed:', error);
        localStorage.removeItem(TOKEN_KEY);
      } finally {
        localStorage.removeItem(GOOGLE_REDIRECT_KEY);
      }
    }

    callback(null);
  })();
  return () => listeners.delete(callback);
}

export async function registerWithEmail(email: string, password: string): Promise<LocalUser> {
  const payload = await request('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return saveSession(payload.token, payload.user);
}

export const loginWithEmail = async (email: string, password: string): Promise<LocalUser> => {
  const payload = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return saveSession(payload.token, payload.user);
};

export async function signInWithGoogle(): Promise<void> {
  await setPersistence(googleAuth, browserLocalPersistence);
  localStorage.removeItem(TOKEN_KEY);
  localStorage.setItem(GOOGLE_REDIRECT_KEY, '1');
  await signInWithRedirect(googleAuth, googleProvider);
}

export async function resetPasswordByEmail(_email: string): Promise<void> {
  throw new Error('بازیابی رمز عبور در این نسخهٔ خودمیزبان غیرفعال است.');
}

export async function resendVerificationEmail(): Promise<void> {
  return;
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

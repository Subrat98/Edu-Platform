import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ApiError, registerRefreshHandler, setAccessToken } from '@/api/client';
import * as authApi from '@/api/endpoints/auth';
import { useAccessStore } from '@/access/accessStore';
import type { User } from '@/types';

/** Kept for the login page's staff/student tab UI only — the backend's
 * login endpoint resolves a username or roll number unambiguously on its
 * own and no longer needs to be told which kind of account to expect. */
export type LoginKind = 'student' | 'staff';

export type AuthStatus = 'idle' | 'checking' | 'authenticated' | 'unauthenticated';

interface AuthState {
  currentUser: User | null;
  accessToken: string | null;
  status: AuthStatus;
  lastUsername: string | null;
  /** Called once on app boot: attempts a silent refresh using the HttpOnly
   * refresh cookie so a page reload doesn't bounce an already-logged-in
   * user to the login screen. */
  checkSession: () => Promise<void>;
  login: (identifier: string, password: string, rememberMe?: boolean) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateProfile: (partial: Partial<Pick<User, 'name' | 'email' | 'phone' | 'address'>>) => Promise<{ ok: true; user: User } | { ok: false; error: string }>;
  /** Also used internally by the API client's 401-retry flow (see
   * registerRefreshHandler below) — do not call directly outside this file
   * except from checkSession(). */
  silentRefresh: () => Promise<boolean>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      currentUser: null,
      accessToken: null,
      status: 'idle',
      lastUsername: null,

      checkSession: async () => {
        set({ status: 'checking' });
        await get().silentRefresh();
      },

      silentRefresh: async () => {
        try {
          const { access } = await authApi.refresh();
          setAccessToken(access);
          const user = await authApi.me();
          set({ accessToken: access, currentUser: user, status: 'authenticated' });
          void useAccessStore.getState().fetchMatrix();
          return true;
        } catch {
          const ssoToken = localStorage.getItem('erp_token') || localStorage.getItem('college_platform_token') || localStorage.getItem('college_admin_token');
          if (ssoToken) {
            try {
              const apiBase = (import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000/api/lms').replace(/\/+$/, '');
              const tenantSlug = localStorage.getItem('college_tenant_slug') || 'our-college';
              const res = await fetch(`${apiBase}/auth/sso/`, {
                method: 'POST',
                headers: {
                  Accept: 'application/json',
                  Authorization: `Bearer ${ssoToken}`,
                  'X-Tenant-Slug': tenantSlug,
                },
                credentials: 'include',
              });
              if (res.ok) {
                const { access, user } = await res.json();
                setAccessToken(access);
                set({ accessToken: access, currentUser: user, status: 'authenticated' });
                void useAccessStore.getState().fetchMatrix();
                return true;
              }
            } catch {
              // Fall through to unauthenticated state
            }
          }
          setAccessToken(null);
          set({ accessToken: null, currentUser: null, status: 'unauthenticated' });
          return false;
        }
      },

      login: async (identifier, password, rememberMe) => {
        try {
          const { access, user } = await authApi.login(identifier, password);
          setAccessToken(access);
          set({
            accessToken: access,
            currentUser: user,
            status: 'authenticated',
            lastUsername: rememberMe ? identifier : null,
          });
          void useAccessStore.getState().fetchMatrix();
          return { success: true };
        } catch (error) {
          const message = error instanceof ApiError ? error.message : 'Login failed. Please try again.';
          return { success: false, error: message };
        }
      },

      logout: async () => {
        try {
          await authApi.logout();
        } catch {
          // Best-effort — clear local session state regardless of whether
          // the server call succeeded (e.g. the refresh cookie already expired).
        }
        setAccessToken(null);
        set({ accessToken: null, currentUser: null, status: 'unauthenticated' });
      },

      updateProfile: async (partial) => {
        try {
          const user = await authApi.updateProfile(partial);
          set({ currentUser: user });
          return { ok: true, user };
        } catch (error) {
          const message = error instanceof ApiError ? error.message : 'Failed to update profile.';
          return { ok: false, error: message };
        }
      },
    }),
    {
      name: 'psc-lms-auth',
      // Only the "remember me" username convenience is persisted — the
      // access token lives in memory only (never localStorage) and the
      // refresh token is an HttpOnly cookie the browser manages.
      partialize: (s) => ({ lastUsername: s.lastUsername }),
    },
  ),
);

registerRefreshHandler(() => useAuthStore.getState().silentRefresh());

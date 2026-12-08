import { create } from 'zustand';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
  avatarUrl?: string | null;
  isActive: boolean;
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  csrfToken: string | null;
  isHydrated: boolean;
  setSession: (user: AuthUser, accessToken: string, csrfToken: string) => void;
  clearSession: () => void;
  setHydrated: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: localStorage.getItem('resqnet_token'),
  csrfToken: localStorage.getItem('resqnet_csrf'),
  isHydrated: false,
  setSession: (user, accessToken, csrfToken) => {
    localStorage.setItem('resqnet_token', accessToken);
    localStorage.setItem('resqnet_csrf', csrfToken);
    set({ user, accessToken, csrfToken, isHydrated: true });
  },
  clearSession: () => {
    localStorage.removeItem('resqnet_token');
    localStorage.removeItem('resqnet_csrf');
    set({ user: null, accessToken: null, csrfToken: null, isHydrated: true });
  },
  setHydrated: () => set({ isHydrated: true }),
}));

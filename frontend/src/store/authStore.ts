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
  isHydrated: boolean;
  setSession: (user: AuthUser) => void;
  clearSession: () => void;
  setHydrated: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isHydrated: false,
  setSession: (user) => set({ user, isHydrated: true }),
  clearSession: () => {
    set({ user: null, isHydrated: true });
  },
  setHydrated: () => set({ isHydrated: true }),
}));

import { create } from 'zustand';
import type { PublicUser } from '../types/api';

type AuthState = {
  user: PublicUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  setTokens: (accessToken: string, refreshToken: string, user: PublicUser) => void;
  logout: () => void;
};

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  refreshToken: null,
  setTokens: (accessToken, refreshToken, user) => set({ accessToken, refreshToken, user }),
  logout: () => set({ user: null, accessToken: null, refreshToken: null }),
}));

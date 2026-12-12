import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { authApi } from '../api/endpoints';
import { setAuthBridge } from '../api/auth-bridge';
import type { PublicUser } from '../types/api';

type AuthState = {
  user: PublicUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  /** true, пока не завершён bootstrap (проверка сессии при загрузке). */
  isInitializing: boolean;
  setTokens: (accessToken: string, refreshToken: string, user: PublicUser) => void;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<boolean>;
  bootstrap: () => Promise<void>;
};

/** Single-flight: параллельные 401 не порождают несколько refresh-запросов. */
let refreshPromise: Promise<boolean> | null = null;

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isInitializing: true,

      setTokens: (accessToken, refreshToken, user) => set({ accessToken, refreshToken, user }),

      login: async (username, password) => {
        const res = await authApi.login({ username, password });
        set({ accessToken: res.accessToken, refreshToken: res.refreshToken, user: res.user });
      },

      logout: () => set({ user: null, accessToken: null, refreshToken: null }),

      refresh: () => {
        if (refreshPromise) return refreshPromise;
        const token = get().refreshToken;
        if (!token) return Promise.resolve(false);

        refreshPromise = authApi
          .refresh({ refreshToken: token })
          .then((res) => {
            set({ accessToken: res.accessToken, refreshToken: res.refreshToken });
            return true;
          })
          .catch(() => false)
          .finally(() => {
            refreshPromise = null;
          });
        return refreshPromise;
      },

      bootstrap: async () => {
        if (!get().accessToken) {
          set({ isInitializing: false });
          return;
        }
        try {
          const me = await authApi.me();
          set({ user: me });
        } catch {
          const refreshed = await get().refresh();
          if (refreshed) {
            try {
              const me = await authApi.me();
              set({ user: me });
            } catch {
              get().logout();
            }
          } else {
            get().logout();
          }
        } finally {
          set({ isInitializing: false });
        }
      },
    }),
    {
      name: 'warehouse-auth',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
      }),
    },
  ),
);

setAuthBridge({
  getAccessToken: () => useAuthStore.getState().accessToken,
  refresh: () => useAuthStore.getState().refresh(),
  onUnauthorized: () => useAuthStore.getState().logout(),
});

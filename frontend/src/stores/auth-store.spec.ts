import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse } from '../test/http';
import { useAuthStore } from './auth-store';

const USER = { id: 'u1', username: 'admin', displayName: 'Админ', role: 'admin' as const };

describe('auth-store', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({
      user: null,
      accessToken: null,
      refreshToken: null,
      isInitializing: false,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('login сохраняет токены и пользователя', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(200, { accessToken: 'a1', refreshToken: 'r1', user: USER }),
        ),
    );

    await useAuthStore.getState().login('admin', 'admin123');

    const state = useAuthStore.getState();
    expect(state.accessToken).toBe('a1');
    expect(state.refreshToken).toBe('r1');
    expect(state.user).toEqual(USER);
  });

  it('logout очищает сессию', () => {
    useAuthStore.setState({ user: USER, accessToken: 'a1', refreshToken: 'r1' });

    useAuthStore.getState().logout();

    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.accessToken).toBeNull();
    expect(state.refreshToken).toBeNull();
  });

  it('refresh обновляет токены и возвращает true', async () => {
    useAuthStore.setState({ refreshToken: 'old' });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(200, { accessToken: 'a2', refreshToken: 'r2' })),
    );

    const refreshed = await useAuthStore.getState().refresh();

    expect(refreshed).toBe(true);
    expect(useAuthStore.getState().accessToken).toBe('a2');
    expect(useAuthStore.getState().refreshToken).toBe('r2');
  });

  it('refresh возвращает false, если нет refresh-токена', async () => {
    useAuthStore.setState({ refreshToken: null });

    const refreshed = await useAuthStore.getState().refresh();

    expect(refreshed).toBe(false);
  });
});

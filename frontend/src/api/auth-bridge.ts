/**
 * Мост между HTTP-клиентом и auth-store.
 * Разрывает циклическую зависимость `client` ↔ `store`:
 * клиент читает токен и просит refresh/logout через эти функции,
 * а store регистрирует свои обработчики при инициализации.
 */

export type AuthBridge = {
  getAccessToken: () => string | null;
  refresh: () => Promise<boolean>;
  onUnauthorized: () => void;
};

let bridge: AuthBridge = {
  getAccessToken: () => null,
  refresh: async () => false,
  onUnauthorized: () => undefined,
};

export function setAuthBridge(next: AuthBridge): void {
  bridge = next;
}

export function getAccessToken(): string | null {
  return bridge.getAccessToken();
}

export function refreshAccessToken(): Promise<boolean> {
  return bridge.refresh();
}

export function notifyUnauthorized(): void {
  bridge.onUnauthorized();
}

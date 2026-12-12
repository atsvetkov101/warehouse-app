/**
 * Минимальная реализация Response для тестов.
 * Не зависит от глобального Response (jsdom-окружение может его не предоставлять) —
 * HTTP-клиенту нужны только ok/status/statusText/json.
 */
export function jsonResponse(status: number, body: unknown): Response {
  const response = {
    ok: status >= 200 && status < 300,
    status,
    statusText: '',
    json: async () => body,
  };
  return response as unknown as Response;
}

// One place for every call to the server.

// Empty in development (Vite proxy), the Render URL in production.
export const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '';

// WebSocket address, e.g. wss://api.example.com/ws?matchId=demo&since=10
export function webSocketUrl(matchId: string, since: number | null): string {
  const base = API_URL || window.location.origin;
  const wsBase = base.replace(/^http/, 'ws');
  const sinceParam = since !== null ? `&since=${since}` : '';
  return `${wsBase}/ws?matchId=${encodeURIComponent(matchId)}${sinceParam}`;
}

// Error with the HTTP status, so the UI can show the right message.
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const TOKEN_KEY = 'krikbuzz_token';
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token: string | null) => (token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY));

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection.');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // The server sends { error: "...", reason?: "..." }
    const message = data.reason ? `${data.error}: ${data.reason}` : data.error || `Request failed (${response.status})`;
    throw new ApiError(response.status, message);
  }
  return data as T;
}

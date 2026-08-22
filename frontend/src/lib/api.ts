/**
 * Thin fetch wrapper around the Dayflow API.
 *
 * Every response error is normalised into an `ApiError` carrying the machine
 * readable code from docs/04-api-contract.md, so callers branch on `code`
 * rather than string-matching messages.
 */

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:4000/api';

const TOKEN_KEY = 'dayflow.token';

export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'INVALID_CREDENTIALS'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'BUSINESS_RULE'
  | 'INTERNAL'
  | 'NETWORK';

export interface ApiErrorDetail {
  path: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    public readonly status: number,
    message: string,
    public readonly details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** The message to show under a specific form field, if the API named one. */
  detailFor(path: string): string | undefined {
    return this.details?.find((detail) => detail.path === path)?.message;
  }
}

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/** Notified when the API rejects the stored token, so the app can sign out. */
type UnauthorisedHandler = () => void;
let onUnauthorised: UnauthorisedHandler = () => {};

export function setUnauthorisedHandler(handler: UnauthorisedHandler) {
  onUnauthorised = handler;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** Skips the sign-out side effect — used by the sign-in call itself. */
  skipAuthRedirect?: boolean;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = new URL(`${BASE_URL}${path}`, window.location.origin);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, skipAuthRedirect } = options;
  const token = tokenStore.get();

  let response: Response;

  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    // A fetch rejection means the request never reached the server — almost
    // always the API not running, which is worth saying plainly.
    throw new ApiError(
      'NETWORK',
      0,
      'Could not reach the Dayflow API. Is the backend running?',
    );
  }

  if (response.status === 204) return undefined as T;

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const error = payload?.error ?? {};
    const apiError = new ApiError(
      (error.code as ApiErrorCode) ?? 'INTERNAL',
      response.status,
      error.message ?? 'Something went wrong',
      error.details,
    );

    // An expired or revoked token should drop the session rather than leaving
    // the user staring at repeated failures.
    if (apiError.code === 'UNAUTHENTICATED' && !skipAuthRedirect) {
      tokenStore.clear();
      onUnauthorised();
    }

    throw apiError;
  }

  return payload as T;
}

export const api = {
  get: <T>(path: string, query?: RequestOptions['query']) => request<T>(path, { query }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'POST', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

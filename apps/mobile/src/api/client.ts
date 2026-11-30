// HTTP client for the weather backend (R-10, R-30). Every request carries
// `X-Install-Id` (R-06); failures surface as a typed `ApiError` so screens can map
// them to i18n rows (design-spec S10b) without inspecting HTTP details.
import { getInstallId } from './installId';

// Error codes the server may put in the R-10 envelope `{ error: { code, message } }`.
export const API_ERROR_CODES = [
  'invalid_params',
  'purchase_invalid',
  'not_found',
  'rate_limited',
  'upstream_unavailable',
  'quota_exceeded',
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

// `offline`: network failure or timeout (no response). `server`: HTTP response that is
// an error or unreadable; `code` is 'unknown' for codes outside R-10 or a missing envelope
// (shown as the "Other" row of S10b).
export type ApiErrorDetails =
  | { kind: 'offline' }
  | { kind: 'server'; status: number; code: ApiErrorCode | 'unknown' };

export class ApiError extends Error {
  readonly details: ApiErrorDetails;

  constructor(details: ApiErrorDetails) {
    super(details.kind === 'offline' ? 'Network unavailable' : `API error ${details.status} (${details.code})`);
    this.name = 'ApiError';
    this.details = details;
  }

  get kind(): ApiErrorDetails['kind'] {
    return this.details.kind;
  }

  get code(): ApiErrorCode | 'unknown' | undefined {
    return this.details.kind === 'server' ? this.details.code : undefined;
  }
}

// Server gives up on OpenWeatherMap after 8 s (R-04); leave margin for that plus mobile latency.
export const DEFAULT_TIMEOUT_MS = 15_000;

export type ApiRequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  query?: Record<string, string | number>;
  body?: unknown;
  timeoutMs?: number;
};

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const url = buildUrl(readBaseUrl(), path, options.query);
  const installId = await getInstallId();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const response = await sendRequest(url, installId, options, controller.signal);
    const body = await readJsonBody(response, controller.signal);
    if (!response.ok) {
      throw new ApiError({ kind: 'server', status: response.status, code: parseEnvelopeCode(body) });
    }
    if (body === undefined) {
      throw new ApiError({ kind: 'server', status: response.status, code: 'unknown' });
    }
    // Typed by the caller; per R-10 clients must tolerate extra fields, so no strict validation here.
    return body as T;
  } finally {
    clearTimeout(timer);
  }
}

// Read lazily (not at import) so a missing env var fails the call, not app startup.
function readBaseUrl(): string {
  const baseUrl = process.env.EXPO_PUBLIC_API_URL;
  if (!baseUrl) {
    throw new Error('EXPO_PUBLIC_API_URL is not set; cannot call the weather API.');
  }
  return baseUrl.replace(/\/+$/, '');
}

function buildUrl(baseUrl: string, path: string, query: ApiRequestOptions['query']): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const queryString = Object.entries(query ?? {})
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');
  return queryString ? `${baseUrl}${normalizedPath}?${queryString}` : `${baseUrl}${normalizedPath}`;
}

async function sendRequest(
  url: string,
  installId: string,
  options: ApiRequestOptions,
  signal: AbortSignal,
): Promise<Response> {
  const headers: Record<string, string> = { 'X-Install-Id': installId, Accept: 'application/json' };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  try {
    return await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal,
    });
  } catch {
    // fetch only rejects when no HTTP response arrived (no network, DNS, abort by timeout).
    throw new ApiError({ kind: 'offline' });
  }
}

// Returns undefined for an empty or non-JSON body; a timeout while reading still counts as offline.
async function readJsonBody(response: Response, signal: AbortSignal): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    if (signal.aborted) {
      throw new ApiError({ kind: 'offline' });
    }
    return undefined;
  }
}

function parseEnvelopeCode(body: unknown): ApiErrorCode | 'unknown' {
  if (typeof body !== 'object' || body === null || !('error' in body)) {
    return 'unknown';
  }
  const { error } = body;
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return 'unknown';
  }
  const { code } = error;
  return API_ERROR_CODES.find((known) => known === code) ?? 'unknown';
}

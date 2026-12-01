// `GET /v1/me` client (R-06, decision #52). Returns the install's VIP state and the
// billing reference. Errors stay as the shared `ApiError` from client.ts; a 200 whose body
// does not match the contract is an `ApiError` with `code: 'unknown'` so callers keep their cache.
import { ApiError, apiRequest } from './client';

// `expiresAt` is unix seconds (not ms). Optional fields are absent while the install has no
// subscription (`productId`, `expiresAt`) or while renewal state is unknown (`willRenew`).
export type VipInfo = {
  active: boolean;
  productId?: string;
  expiresAt?: number;
  willRenew?: boolean;
};

export type MeResponse = {
  vip: VipInfo;
  billingRef: string;
};

export async function fetchMe(): Promise<MeResponse> {
  const body = await apiRequest<unknown>('/v1/me');
  return parseMeResponse(body);
}

// Tolerant of extra fields (R-10); strict on the fields the app relies on. `null` on an
// optional field is treated as absent so a server that writes explicit nulls still parses.
export function parseMeResponse(body: unknown): MeResponse {
  if (!isRecord(body) || typeof body.billingRef !== 'string') {
    throw badShape();
  }
  return { vip: parseVipInfo(body.vip), billingRef: body.billingRef };
}

// Also used to validate a `vip` read back from the local cache.
export function parseVipInfo(value: unknown): VipInfo {
  if (!isRecord(value) || typeof value.active !== 'boolean') {
    throw badShape();
  }
  const productId = optionalOf(value.productId, isString);
  const expiresAt = optionalOf(value.expiresAt, isFiniteNumber);
  const willRenew = optionalOf(value.willRenew, isBoolean);
  return {
    active: value.active,
    ...(productId !== undefined && { productId }),
    ...(expiresAt !== undefined && { expiresAt }),
    ...(willRenew !== undefined && { willRenew }),
  };
}

// Absent/null → undefined; present but failing the guard → bad shape.
function optionalOf<T>(value: unknown, isExpected: (candidate: unknown) => candidate is T): T | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (!isExpected(value)) {
    throw badShape();
  }
  return value;
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

// A 200 with an unexpected body: same typed error family as the HTTP failures, status 200.
function badShape(): ApiError {
  return new ApiError({ kind: 'server', status: 200, code: 'unknown' });
}

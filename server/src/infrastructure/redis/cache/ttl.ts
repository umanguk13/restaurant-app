export const REDIS_TTL_MS = {
  SHORT: 30_000,
  MEDIUM: 5 * 60_000,
  LONG: 15 * 60_000,
  SETTINGS: 2 * 60_000,
  IDEMPOTENCY: 24 * 60 * 60_000,
  LOCK_MAX: 30_000,
} as const;

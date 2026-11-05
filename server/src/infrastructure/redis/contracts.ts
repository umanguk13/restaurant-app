export interface IdempotencyScope { domain: string; scope: string; scopeId: string; key: string; }
export type IdempotencyBeginResult<T = unknown> =
  | { status: 'OWNER'; ownerToken: string }
  | { status: 'IN_PROGRESS' }
  | { status: 'CONFLICT' }
  | { status: 'REPLAY'; response: T };

export interface DistributedIdempotencyStore {
  begin<T = unknown>(scope: IdempotencyScope, fingerprint: string, ttlMs?: number): Promise<IdempotencyBeginResult<T>>;
  get<T = unknown>(scope: IdempotencyScope): Promise<IdempotencyBeginResult<T> | null>;
  complete(scope: IdempotencyScope, ownerToken: string, response: unknown, ttlMs?: number): Promise<boolean>;
  fail(scope: IdempotencyScope, ownerToken: string): Promise<boolean>;
  delete(scope: IdempotencyScope): Promise<boolean>;
}

export interface DistributedLock {
  key: string;
  token: string;
  release(): Promise<boolean>;
}
export interface DistributedLockService {
  acquire(input: { domain: string; scope: string; scopeId: string; resourceId: string; ttlMs: number }): Promise<DistributedLock | null>;
}

export interface RateLimitResult { allowed: boolean; remaining: number; resetAt: number; }
export interface RateLimitService {
  check(purpose: string, identifier: string, limit: number, windowMs: number): Promise<RateLimitResult>;
}

export interface TemporaryStateStore {
  get<T>(purpose: string, scope: string, scopeId: string, identifier: string): Promise<T | null>;
  set<T>(purpose: string, scope: string, scopeId: string, identifier: string, value: T, ttlMs: number): Promise<boolean>;
  delete(purpose: string, scope: string, scopeId: string, identifier: string): Promise<boolean>;
}

import { createHash } from 'crypto';

const segmentPattern = /^[a-z0-9][a-z0-9._-]{0,79}$/;
const scopes = new Set(['organization', 'workspace', 'restaurant', 'outlet', 'user', 'ip', 'session']);

function normalize(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (!segmentPattern.test(normalized)) throw new Error('Redis key segment is invalid.');
  return normalized;
}

function digest(value: string): string { return createHash('sha256').update(value).digest('hex'); }

export class RedisKeyBuilder {
  cache(domain: string, scope: string, identifier: string): string {
    if (!scopes.has(scope)) throw new Error('Redis cache scope is invalid.');
    return `restaurant:cache:${normalize(domain)}:${normalize(scope)}:${digest(identifier)}`;
  }

  idempotency(domain: string, scope: string, scopeId: string, key: string): string {
    if (!scopes.has(scope)) throw new Error('Redis idempotency scope is invalid.');
    return `restaurant:idempotency:${normalize(domain)}:${normalize(scope)}:${digest(scopeId)}:${digest(key)}`;
  }

  lock(domain: string, scope: string, scopeId: string, resourceId: string): string {
    if (!scopes.has(scope)) throw new Error('Redis lock scope is invalid.');
    return `restaurant:lock:${normalize(domain)}:${normalize(scope)}:${digest(scopeId)}:${digest(resourceId)}`;
  }

  rateLimit(purpose: string, identifier: string): string {
    return `restaurant:rate-limit:${normalize(purpose)}:${digest(identifier)}`;
  }

  temporary(purpose: string, scope: string, scopeId: string, identifier: string): string {
    if (!scopes.has(scope)) throw new Error('Redis temporary-state scope is invalid.');
    return `restaurant:temporary:${normalize(purpose)}:${normalize(scope)}:${digest(scopeId)}:${digest(identifier)}`;
  }
}

export const redisKeys = new RedisKeyBuilder();

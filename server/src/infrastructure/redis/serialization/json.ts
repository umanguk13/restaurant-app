export interface VersionedCacheValue<T> { version: 1; value: T; }

function sortValue(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortValue((value as Record<string, unknown>)[key])]));
  }
  if (typeof value === 'bigint') return value.toString();
  return value;
}

export function serializeCacheValue<T>(value: T): string {
  if (value === undefined) throw new Error('Undefined Redis values cannot be serialized.');
  const serialized = JSON.stringify(sortValue({ version: 1, value } satisfies VersionedCacheValue<T>));
  if (typeof serialized !== 'string') throw new Error('Redis value could not be serialized.');
  return serialized;
}

export function deserializeCacheValue<T>(serialized: string): T | null {
  try {
    const parsed = JSON.parse(serialized) as Partial<VersionedCacheValue<T>>;
    if (parsed.version !== 1 || !Object.prototype.hasOwnProperty.call(parsed, 'value')) return null;
    return parsed.value as T;
  } catch {
    return null;
  }
}

const sensitiveKey = /(password|token|secret|credential|gift.?card.?code|cvv|pan|authorization)/i;
export function sanitizeResponseMetadata(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeResponseMetadata);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !sensitiveKey.test(key)).map(([key, nested]) => [key, sanitizeResponseMetadata(nested)]));
  }
  if (typeof value === 'string' && /^(?:Bearer\s+)?[A-Za-z0-9_-]{24,}\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}$/.test(value)) return undefined;
  return value;
}

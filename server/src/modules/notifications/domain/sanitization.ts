import { AppError } from '../../../shared/errors/app-error';

const sensitiveKeyPattern = /password|credential|token|jwt|secret|authorization|cookie|api.?key|private.?key|databaseurl/i;

function sanitize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitize);
  if (value !== null && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).reduce<Record<string, unknown>>((result, [key, child]) => {
      if (!sensitiveKeyPattern.test(key.replace(/[^a-z0-9]/gi, ''))) result[key] = sanitize(child);
      return result;
    }, {});
  }
  if (typeof value === 'bigint' || typeof value === 'function' || typeof value === 'symbol' || value === undefined) {
    throw new AppError('VALIDATION_ERROR', 'Notification metadata must contain JSON-safe values.', 400);
  }
  return value;
}

export function sanitizeNotificationMetadata(metadata?: Record<string, unknown> | null): Record<string, unknown> | null {
  if (metadata == null) return null;
  if (Array.isArray(metadata) || typeof metadata !== 'object') throw new AppError('VALIDATION_ERROR', 'Notification metadata must be an object.', 400);
  try {
    const clean = sanitize(metadata) as Record<string, unknown>;
    const serialized = JSON.stringify(clean);
    if (Buffer.byteLength(serialized, 'utf8') > 32768) throw new AppError('VALIDATION_ERROR', 'Notification metadata is too large.', 400);
    return JSON.parse(serialized) as Record<string, unknown>;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('VALIDATION_ERROR', 'Notification metadata must be JSON-safe.', 400);
  }
}

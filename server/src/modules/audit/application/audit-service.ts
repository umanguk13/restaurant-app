import { AppError } from '../../../shared/errors/app-error';
import { AuditEventInput } from '../domain/audit-event';
import { AuditLogRepository } from '../domain/repositories';
import { AuditLog } from '../domain/entities';

const MAX_SNAPSHOT_JSON_BYTES = 8192;
const MAX_METADATA_JSON_BYTES = 8192;
const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'cookie',
  'set-cookie',
  'token',
  'sessiontoken',
  'qrtoken',
  'jwt',
  'secret',
  'clientsecret',
  'apikey',
  'privatekey',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }

  if (isPlainObject(value)) {
    return Object.entries(value).reduce<Record<string, unknown>>((accumulator, [key, item]) => {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        return accumulator;
      }
      accumulator[key] = sanitizeValue(item);
      return accumulator;
    }, {});
  }

  return value;
}

function ensureJsonSize(value: unknown, maxBytes: number, fieldName: string): void {
  const serialized = JSON.stringify(value);
  if (serialized && Buffer.byteLength(serialized, 'utf8') > maxBytes) {
    throw new AppError('VALIDATION_ERROR', `${fieldName} is too large.`, 400, { [fieldName]: ['Payload is too large'] });
  }
}

function normalizeSnapshot(value: unknown, fieldName: string): Record<string, unknown> | null {
  if (value === undefined || value === null) {
    return null;
  }

  const sanitized = sanitizeValue(value);
  ensureJsonSize(sanitized, MAX_SNAPSHOT_JSON_BYTES, fieldName);
  return JSON.parse(JSON.stringify(sanitized)) as Record<string, unknown>;
}

function normalizeMetadata(value: unknown): Record<string, unknown> | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (!isPlainObject(value)) {
    throw new AppError('VALIDATION_ERROR', 'Audit metadata must be an object.', 400, { metadata: ['Metadata must be an object'] });
  }

  const sanitized = sanitizeValue(value) as Record<string, unknown>;
  ensureJsonSize(sanitized, MAX_METADATA_JSON_BYTES, 'metadata');
  return JSON.parse(JSON.stringify(sanitized)) as Record<string, unknown>;
}

function normalizeEvent(input: AuditEventInput): AuditEventInput {
  return {
    ...input,
    metadata: normalizeMetadata(input.metadata),
    beforeState: normalizeSnapshot(input.beforeState, 'beforeState'),
    afterState: normalizeSnapshot(input.afterState, 'afterState'),
  };
}

export interface AuditService {
  record(input: AuditEventInput, options?: { transaction?: unknown }): Promise<AuditLog>;
}

export function createAuditService(repository: AuditLogRepository): AuditService {
  return {
    async record(input: AuditEventInput, options?: { transaction?: unknown }): Promise<AuditLog> {
      const normalized = normalizeEvent(input);
      return repository.create(normalized, options?.transaction);
    },
  };
}

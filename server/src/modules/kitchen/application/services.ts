import { createHash } from 'node:crypto';
import { KotItem, KotItemStatus, KotPriority, KotStatus } from '../domain/entities';

export function createRequestHash(input: unknown): string {
  return createHash('sha256').update(JSON.stringify(input ?? {}), 'utf8').digest('base64url');
}

function pow10(scale: number): bigint {
  let value = 1n;
  for (let index = 0; index < scale; index += 1) {
    value *= 10n;
  }
  return value;
}

function parts(now: Date, timezone: string): Record<string, string> {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(now)
    .reduce<Record<string, string>>((accumulator, part) => {
      if (part.type !== 'literal') accumulator[part.type] = part.value;
      return accumulator;
    }, {});
}

export function periodKey(resetFrequency: string, timezone: string, now = new Date()): string {
  if (resetFrequency === 'NEVER') return 'all';
  const dateParts = parts(now, timezone);
  const year = dateParts.year ?? `${now.getUTCFullYear()}`;
  const month = dateParts.month ?? `${now.getUTCMonth() + 1}`.padStart(2, '0');
  const day = dateParts.day ?? `${now.getUTCDate()}`.padStart(2, '0');
  if (resetFrequency === 'DAILY') return `${year}${month}${day}`;
  if (resetFrequency === 'MONTHLY') return `${year}${month}`;
  return year;
}

export const allowedKotTransitions: Record<KotStatus, KotStatus[]> = {
  DRAFT: ['QUEUED', 'CANCELLED'],
  QUEUED: ['IN_PROGRESS', 'CANCELLED', 'VOIDED'],
  IN_PROGRESS: ['READY', 'CANCELLED', 'VOIDED'],
  READY: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
  VOIDED: [],
};

export const allowedKotItemTransitions: Record<KotItemStatus, KotItemStatus[]> = {
  QUEUED: ['IN_PROGRESS', 'CANCELLED', 'VOIDED'],
  IN_PROGRESS: ['READY', 'CANCELLED', 'VOIDED'],
  READY: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
  VOIDED: [],
};

export function canTransitionKotStatus(fromStatus: KotStatus, toStatus: KotStatus): boolean {
  return allowedKotTransitions[fromStatus].includes(toStatus);
}

export function canTransitionKotItemStatus(fromStatus: KotItemStatus, toStatus: KotItemStatus): boolean {
  return allowedKotItemTransitions[fromStatus].includes(toStatus);
}

export function normalizeKotPriority(priority?: string | null): KotPriority {
  if (!priority || priority === 'NORMAL' || priority === 'HIGH' || priority === 'URGENT') {
    return (priority ?? 'NORMAL') as KotPriority;
  }
  throw new Error('Invalid kot priority');
}

export function normalizeKotStatus(status: string): KotStatus {
  if (!['DRAFT', 'QUEUED', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED'].includes(status)) {
    throw new Error('Invalid kot status');
  }
  return status as KotStatus;
}

export function normalizeKotItemStatus(status: string): KotItemStatus {
  if (!['QUEUED', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED'].includes(status)) {
    throw new Error('Invalid kot item status');
  }
  return status as KotItemStatus;
}

export function deriveKotStatus(items: KotItem[]): KotStatus {
  if (items.length === 0) return 'DRAFT';
  const active = items.filter((item) => item.status !== 'CANCELLED' && item.status !== 'VOIDED');
  if (active.length === 0) {
    return items.some((item) => item.status === 'COMPLETED') ? 'COMPLETED' : 'CANCELLED';
  }
  if (active.some((item) => item.status === 'IN_PROGRESS')) return 'IN_PROGRESS';
  if (active.every((item) => item.status === 'READY' || item.status === 'COMPLETED')) {
    return active.every((item) => item.status === 'COMPLETED') ? 'COMPLETED' : 'READY';
  }
  if (active.every((item) => item.status === 'QUEUED')) return 'QUEUED';
  return 'QUEUED';
}

import { OrderDiscountType, OrderItemInput, OrderItemModifierInput, OrderStatus } from '../domain/entities';
import { createHash } from 'node:crypto';

const MONEY_SCALE = 2;
const TAX_SCALE = 4;

function pow10(scale: number): bigint {
  let result = 1n;
  for (let index = 0; index < scale; index += 1) {
    result *= 10n;
  }
  return result;
}

function parseScaled(value: string | number, scale: number): bigint {
  const text = typeof value === 'number' ? value.toString() : value.trim();
  if (!text) throw new Error('Invalid decimal value');
  const negative = text.startsWith('-');
  const normalized = negative ? text.slice(1) : text;
  const [whole = '0', fraction = ''] = normalized.split('.');
  const paddedFraction = `${fraction}${'0'.repeat(scale)}`.slice(0, scale);
  const amount = BigInt(whole || '0') * pow10(scale) + BigInt(paddedFraction || '0');
  return negative ? -amount : amount;
}

export function parseMoney(value: string | number): bigint {
  return parseScaled(value, MONEY_SCALE);
}

export function formatMoney(value: bigint): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = absolute / pow10(MONEY_SCALE);
  const fraction = (absolute % pow10(MONEY_SCALE)).toString().padStart(MONEY_SCALE, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${fraction}`;
}

export function parseRate(value: string | number): bigint {
  return parseScaled(value, TAX_SCALE);
}

export function roundRatio(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) return 0n;
  const negative = numerator < 0n;
  const absoluteNumerator = negative ? -numerator : numerator;
  const half = denominator / 2n;
  const rounded = (absoluteNumerator + half) / denominator;
  return negative ? -rounded : rounded;
}

export function addMoney(values: Array<string | number>): string {
  return formatMoney(values.reduce((total, value) => total + parseMoney(value), 0n));
}

export function subtractMoney(left: string | number, right: string | number): string {
  return formatMoney(parseMoney(left) - parseMoney(right));
}

export function multiplyMoney(value: string | number, quantity: number): string {
  return formatMoney(parseMoney(value) * BigInt(quantity));
}

export function percentageOfAmount(amount: string | number, rate: string | number): string {
  const amountMinor = parseMoney(amount);
  const rateScaled = parseRate(rate);
  const taxMinor = roundRatio(amountMinor * rateScaled, 1_000_000n);
  return formatMoney(taxMinor);
}

export function allocateMoney(total: string | number, bases: Array<string | number>): string[] {
  const totalMinor = parseMoney(total);
  const baseMinors = bases.map((base) => parseMoney(base));
  const baseTotal = baseMinors.reduce((sum, value) => sum + value, 0n);

  if (baseTotal === 0n) {
    return bases.map(() => '0.00');
  }

  const allocations = baseMinors.map((base, index) => {
    const numerator = totalMinor * base;
    const quotient = numerator / baseTotal;
    const remainder = numerator % baseTotal;
    return { index, quotient, remainder };
  });

  const initialTotal = allocations.reduce((sum, item) => sum + item.quotient, 0n);
  let remaining = totalMinor - initialTotal;
  allocations.sort((left, right) => {
    if (left.remainder === right.remainder) return left.index - right.index;
    return left.remainder > right.remainder ? -1 : 1;
  });

  for (const allocation of allocations) {
    if (remaining === 0n) break;
    const step = remaining > 0n ? 1n : -1n;
    allocation.quotient += step;
    remaining -= step;
  }

  const ordered = allocations.sort((left, right) => left.index - right.index);
  return ordered.map((allocation) => formatMoney(allocation.quotient));
}

export function normalizeDiscountAmount(type: OrderDiscountType, value: string, applicableAmount: string): string {
  if (type === 'FIXED') {
    return formatMoney(parseMoney(value));
  }
  return percentageOfAmount(applicableAmount, value);
}

export function orderPeriodKey(resetFrequency: string, timezone: string, now = new Date()): string {
  if (resetFrequency === 'NEVER') {
    return 'all';
  }

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now).reduce<Record<string, string>>((accumulator, part) => {
    if (part.type !== 'literal') {
      accumulator[part.type] = part.value;
    }
    return accumulator;
  }, {});

  const year = parts.year ?? `${now.getUTCFullYear()}`;
  const month = parts.month ?? `${now.getUTCMonth() + 1}`.padStart(2, '0');
  const day = parts.day ?? `${now.getUTCDate()}`.padStart(2, '0');

  if (resetFrequency === 'DAILY') {
    return `${year}${month}${day}`;
  }
  if (resetFrequency === 'MONTHLY') {
    return `${year}${month}`;
  }
  return year;
}

export const allowedOrderTransitions: Record<OrderStatus, OrderStatus[]> = {
  DRAFT: ['PLACED', 'CANCELLED'],
  PLACED: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY'],
  READY: ['COMPLETED'],
  COMPLETED: ['VOIDED'],
  CANCELLED: [],
  VOIDED: [],
};

export function canTransitionOrderStatus(fromStatus: OrderStatus, toStatus: OrderStatus): boolean {
  return allowedOrderTransitions[fromStatus].includes(toStatus);
}

export function normalizeQuantity(quantity: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isInteger(quantity)) {
    throw new Error('Invalid quantity');
  }
  return quantity;
}

export function normalizeModifierQuantity(quantity?: number): number {
  if (quantity === undefined || quantity === null) {
    return 1;
  }
  if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isInteger(quantity)) {
    throw new Error('Invalid modifier quantity');
  }
  return quantity;
}

export function normalizeItemDisplayOrder(input: OrderItemInput, fallback: number): number {
  return Number.isInteger(input.displayOrder ?? fallback) ? (input.displayOrder ?? fallback) : fallback;
}

export function createRequestHash(input: unknown): string {
  return createHash('sha256').update(JSON.stringify(input ?? {}), 'utf8').digest('hex');
}

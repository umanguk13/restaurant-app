import { createHash } from 'crypto';

const MONEY_SCALE = 2;
const QUANTITY_SCALE = 6;

function pow10(scale: number): bigint {
  let value = 1n;
  for (let index = 0; index < scale; index += 1) value *= 10n;
  return value;
}

function parseScaled(value: string | number, scale: number): bigint {
  const text = typeof value === 'number' ? `${value}` : value.trim();
  if (!/^[-+]?\d+(\.\d+)?$/.test(text)) throw new Error('Invalid decimal value');
  const negative = text.startsWith('-');
  const normalized = negative || text.startsWith('+') ? text.slice(1) : text;
  const [whole = '0', fraction = ''] = normalized.split('.');
  const amount = BigInt(whole || '0') * pow10(scale) + BigInt(`${fraction}${'0'.repeat(scale)}`.slice(0, scale) || '0');
  return negative ? -amount : amount;
}

function formatScaled(value: bigint, scale: number): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = absolute / pow10(scale);
  const fraction = (absolute % pow10(scale)).toString().padStart(scale, '0').replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole.toString()}${fraction ? `.${fraction}` : ''}`;
}

export function parseMoney(value: string | number): bigint { return parseScaled(value, MONEY_SCALE); }
export function formatMoney(value: bigint): string { return formatScaled(value, MONEY_SCALE); }
export function parseQuantity(value: string | number): bigint { return parseScaled(value, QUANTITY_SCALE); }
export function formatQuantity(value: bigint): string { return formatScaled(value, QUANTITY_SCALE); }
export function addMoney(values: Array<string | number>): string { return formatMoney(values.reduce((sum, value) => sum + parseMoney(value), 0n)); }
export function subtractMoney(left: string | number, right: string | number): string { return formatMoney(parseMoney(left) - parseMoney(right)); }
export function multiplyMoney(value: string | number, quantity: string | number): string { return formatMoney((parseMoney(value) * parseQuantity(quantity)) / pow10(QUANTITY_SCALE)); }
export function compareMoney(left: string | number, right: string | number): number { const diff = parseMoney(left) - parseMoney(right); return diff < 0n ? -1 : diff > 0n ? 1 : 0; }
export function compareQuantity(left: string | number, right: string | number): number { const diff = parseQuantity(left) - parseQuantity(right); return diff < 0n ? -1 : diff > 0n ? 1 : 0; }
export function addQuantity(values: Array<string | number>): string { return formatQuantity(values.reduce((sum, value) => sum + parseQuantity(value), 0n)); }
export function subtractQuantity(left: string | number, right: string | number): string { return formatQuantity(parseQuantity(left) - parseQuantity(right)); }
export function createRequestHash(input: unknown): string { const serialized = JSON.stringify(input ?? {}); const legacyHash = Buffer.from(serialized, 'utf8').toString('base64url'); return legacyHash.length <= 200 ? legacyHash : createHash('sha256').update(serialized, 'utf8').digest('hex'); }

export function procurementPeriodKey(resetFrequency: string, timezone: string, now = new Date()): string {
  if (resetFrequency === 'NEVER') return 'all';
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now).reduce<Record<string, string>>((accumulator, part) => {
    if (part.type !== 'literal') accumulator[part.type] = part.value;
    return accumulator;
  }, {});
  const year = parts.year ?? `${now.getUTCFullYear()}`;
  const month = parts.month ?? `${now.getUTCMonth() + 1}`.padStart(2, '0');
  const day = parts.day ?? `${now.getUTCDate()}`.padStart(2, '0');
  if (resetFrequency === 'DAILY') return `${year}${month}${day}`;
  if (resetFrequency === 'MONTHLY') return `${year}${month}`;
  return year;
}

export interface PurchaseOrderTotalsInput { subtotal: string; discountAmount: string; taxAmount: string; shippingAmount: string; }
export function calculateGrandTotal(input: PurchaseOrderTotalsInput): string { return addMoney([subtractMoney(input.subtotal, input.discountAmount), input.taxAmount, input.shippingAmount]); }
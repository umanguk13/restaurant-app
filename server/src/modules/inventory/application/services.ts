import { createHash } from 'crypto';

export function createRequestHash(input: unknown): string {
  return createHash('sha256').update(JSON.stringify(input ?? {}), 'utf8').digest('hex');
}

export function createLegacyRequestHash(input: unknown): string {
  return Buffer.from(JSON.stringify(input ?? {}), 'utf8').toString('base64url');
}

function parseDecimal(input: string | number, scale = 6): bigint {
  const value = typeof input === 'number' ? `${input}` : `${input}`.trim();
  if (!/^[-+]?\d+(\.\d+)?$/.test(value)) throw new Error('Invalid decimal value');
  const negative = value.startsWith('-');
  const normalized = negative || value.startsWith('+') ? value.slice(1) : value;
  const [whole, fraction = ''] = normalized.split('.');
  const padded = `${whole}${fraction.padEnd(scale, '0').slice(0, scale)}`;
  const result = BigInt(padded || '0');
  return negative ? -result : result;
}

function formatDecimal(value: bigint, scale = 6): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const factor = 10n ** BigInt(scale);
  const whole = abs / factor;
  const fraction = `${abs % factor}`.padStart(scale, '0').replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}

export function addDecimal(a: string | number, b: string | number, scale = 6): string { return formatDecimal(parseDecimal(a, scale) + parseDecimal(b, scale), scale); }
export function subtractDecimal(a: string | number, b: string | number, scale = 6): string { return formatDecimal(parseDecimal(a, scale) - parseDecimal(b, scale), scale); }
export function compareDecimal(a: string | number, b: string | number, scale = 6): number { const diff = parseDecimal(a, scale) - parseDecimal(b, scale); return diff < 0n ? -1 : diff > 0n ? 1 : 0; }
export function multiplyDecimal(a: string | number, b: string | number, scale = 6): string { return formatDecimal((parseDecimal(a, scale) * parseDecimal(b, scale)) / (10n ** BigInt(scale)), scale); }
export function divideDecimal(a: string | number, b: string | number, scale = 6): string { return formatDecimal((parseDecimal(a, scale) * (10n ** BigInt(scale))) / parseDecimal(b, scale), scale); }
export function weightedAverageCost(existingQty: string, existingCost: string, incomingQty: string, incomingCost: string): string { const totalValue = addDecimal(multiplyDecimal(existingQty, existingCost), multiplyDecimal(incomingQty, incomingCost)); const totalQty = addDecimal(existingQty, incomingQty); return compareDecimal(totalQty, 0, 6) === 0 ? '0' : divideDecimal(totalValue, totalQty); }
export function normalizeDecimalInput(value: unknown): string { if (typeof value === 'number' || typeof value === 'string') return formatDecimal(parseDecimal(value, 6), 6); throw new Error('Invalid decimal value'); }
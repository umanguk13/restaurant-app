import { formatCents, moneyCents } from '../../src/modules/stored-value/domain/money';

describe('stored-value decimal money', () => {
  it('converts and formats positive decimal values without floating point', () => {
    expect(formatCents(moneyCents('100.10') + moneyCents('0.20'))).toBe('100.30');
  });

  it('preserves signed ledger values and rejects excess decimal precision', () => {
    expect(formatCents(moneyCents('-0.30'))).toBe('-0.30');
    expect(() => moneyCents('1.001')).toThrow('Amount must be a decimal with at most two decimal places.');
  });
});

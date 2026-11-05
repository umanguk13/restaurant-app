import { canTransitionKotItemStatus, canTransitionKotStatus, createRequestHash, deriveKotStatus } from '../../src/modules/kitchen/application/services';

describe('kitchen service state machines', () => {
  it('creates stable fixed-size hashes for idempotency payloads', () => {
    const payload = { items: Array.from({ length: 100 }, (_, index) => ({ orderItemId: `item-${index}`, notes: 'x'.repeat(500) })) };
    const hash = createRequestHash(payload);
    expect(hash).toBe(createRequestHash(payload));
    expect(hash).not.toBe(createRequestHash({ value: 'different' }));
    expect(hash.length).toBe(43);
  });

  it('enforces the KOT transition matrix', () => {
    expect(canTransitionKotStatus('DRAFT', 'QUEUED')).toBe(true);
    expect(canTransitionKotStatus('QUEUED', 'IN_PROGRESS')).toBe(true);
    expect(canTransitionKotStatus('IN_PROGRESS', 'READY')).toBe(true);
    expect(canTransitionKotStatus('READY', 'COMPLETED')).toBe(true);

    expect(canTransitionKotStatus('COMPLETED', 'IN_PROGRESS')).toBe(false);
    expect(canTransitionKotStatus('CANCELLED', 'QUEUED')).toBe(false);
    expect(canTransitionKotStatus('VOIDED', 'IN_PROGRESS')).toBe(false);
  });

  it('enforces the KOT item transition matrix and aggregate status rules', () => {
    expect(canTransitionKotItemStatus('QUEUED', 'IN_PROGRESS')).toBe(true);
    expect(canTransitionKotItemStatus('IN_PROGRESS', 'READY')).toBe(true);
    expect(canTransitionKotItemStatus('READY', 'COMPLETED')).toBe(true);

    expect(canTransitionKotItemStatus('COMPLETED', 'IN_PROGRESS')).toBe(false);
    expect(canTransitionKotItemStatus('CANCELLED', 'QUEUED')).toBe(false);
    expect(canTransitionKotItemStatus('VOIDED', 'READY')).toBe(false);

    expect(deriveKotStatus([])).toBe('DRAFT');
    expect(deriveKotStatus([{ id: 'item-1', kotId: 'kot-1', orderItemId: 'order-item-1', menuItemId: null, stationId: 'station-1', itemNameSnapshot: 'Burger', quantity: 1, modifierSnapshot: [], status: 'QUEUED', priority: 'NORMAL', createdAt: new Date(), updatedAt: new Date() }])).toBe('QUEUED');
    expect(deriveKotStatus([{ id: 'item-1', kotId: 'kot-1', orderItemId: 'order-item-1', menuItemId: null, stationId: 'station-1', itemNameSnapshot: 'Burger', quantity: 1, modifierSnapshot: [], status: 'IN_PROGRESS', priority: 'NORMAL', createdAt: new Date(), updatedAt: new Date() }, { id: 'item-2', kotId: 'kot-1', orderItemId: 'order-item-2', menuItemId: null, stationId: 'station-1', itemNameSnapshot: 'Fries', quantity: 1, modifierSnapshot: [], status: 'QUEUED', priority: 'NORMAL', createdAt: new Date(), updatedAt: new Date() }])).toBe('IN_PROGRESS');
    expect(deriveKotStatus([{ id: 'item-1', kotId: 'kot-1', orderItemId: 'order-item-1', menuItemId: null, stationId: 'station-1', itemNameSnapshot: 'Burger', quantity: 1, modifierSnapshot: [], status: 'READY', priority: 'NORMAL', createdAt: new Date(), updatedAt: new Date() }, { id: 'item-2', kotId: 'kot-1', orderItemId: 'order-item-2', menuItemId: null, stationId: 'station-1', itemNameSnapshot: 'Fries', quantity: 1, modifierSnapshot: [], status: 'COMPLETED', priority: 'NORMAL', createdAt: new Date(), updatedAt: new Date() }])).toBe('READY');
    expect(deriveKotStatus([{ id: 'item-1', kotId: 'kot-1', orderItemId: 'order-item-1', menuItemId: null, stationId: 'station-1', itemNameSnapshot: 'Burger', quantity: 1, modifierSnapshot: [], status: 'COMPLETED', priority: 'NORMAL', createdAt: new Date(), updatedAt: new Date() }, { id: 'item-2', kotId: 'kot-1', orderItemId: 'order-item-2', menuItemId: null, stationId: 'station-1', itemNameSnapshot: 'Fries', quantity: 1, modifierSnapshot: [], status: 'COMPLETED', priority: 'NORMAL', createdAt: new Date(), updatedAt: new Date() }])).toBe('COMPLETED');
    expect(deriveKotStatus([{ id: 'item-1', kotId: 'kot-1', orderItemId: 'order-item-1', menuItemId: null, stationId: 'station-1', itemNameSnapshot: 'Burger', quantity: 1, modifierSnapshot: [], status: 'CANCELLED', priority: 'NORMAL', createdAt: new Date(), updatedAt: new Date() }, { id: 'item-2', kotId: 'kot-1', orderItemId: 'order-item-2', menuItemId: null, stationId: 'station-1', itemNameSnapshot: 'Fries', quantity: 1, modifierSnapshot: [], status: 'VOIDED', priority: 'NORMAL', createdAt: new Date(), updatedAt: new Date() }])).toBe('CANCELLED');
  });
});

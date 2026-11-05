import { createLogger } from '../../src/shared/logger/logger';
import { InProcessEventPublisher } from '../../src/modules/integration/application/dispatcher';
import { createDomainEvent, eventCatalog, IntegrationContext } from '../../src/modules/integration/domain/events';

const context: IntegrationContext = { requestId: 'req-1', correlationId: 'corr-1', causationId: null, organizationId: '11111111-1111-4111-8111-111111111111', workspaceId: '22222222-2222-4222-8222-222222222222', restaurantId: '33333333-3333-4333-8333-333333333333', outletId: null, userId: '44444444-4444-4444-8444-444444444444', sessionId: null, source: 'orders', timestamp: new Date().toISOString(), idempotencyKey: null };
function placedEvent() { return createDomainEvent({ eventType: 'ORDER_PLACED', aggregateType: 'Order', aggregateId: '55555555-5555-4555-8555-555555555555', context, payload: { orderId: '55555555-5555-4555-8555-555555555555', orderNumber: 'ORD-1', status: 'PLACED', outletId: null, customerId: null } }); }

describe('in-process integration dispatcher', () => {
  it('validates catalog events and dispatches sequentially with isolated handler failures', async () => {
    const publisher = new InProcessEventPublisher(createLogger('test', 'test', 'silent'));
    const calls: string[] = [];
    publisher.subscribe('ORDER_PLACED', 'first', async () => { calls.push('first'); });
    publisher.subscribe('ORDER_PLACED', 'failing', async () => { calls.push('failing'); throw Object.assign(new Error('boom'), { code: 'TEST_FAILURE' }); });
    publisher.subscribe('ORDER_PLACED', 'last', async () => { calls.push('last'); });
    const result = await publisher.publish(placedEvent());
    expect(calls).toEqual(['first', 'failing', 'last']);
    expect(result).toMatchObject({ handled: 2, duplicate: 0, failures: [{ handler: 'failing', errorCode: 'TEST_FAILURE' }] });
  });

  it('deduplicates successful in-process handler delivery and exposes the event catalog', async () => {
    const publisher = new InProcessEventPublisher(createLogger('test', 'test', 'silent'));
    const handler = jest.fn();
    publisher.subscribe('ORDER_PLACED', 'observer', handler);
    const event = placedEvent();
    await publisher.publish(event);
    const replay = await publisher.publish(event);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(replay.duplicate).toBe(1);
    expect(eventCatalog.map((entry) => entry.eventType)).toContain('ORDER_STATUS_CHANGED');
  });

  it('rejects unregistered event contracts and invalid payloads', () => {
    expect(() => createDomainEvent({ eventType: 'UNKNOWN', aggregateType: 'Order', aggregateId: 'x', context, payload: {} })).toThrow();
    expect(() => createDomainEvent({ eventType: 'ORDER_PLACED', aggregateType: 'Order', aggregateId: 'x', context, payload: { orderId: 'bad' } })).toThrow();
  });
});

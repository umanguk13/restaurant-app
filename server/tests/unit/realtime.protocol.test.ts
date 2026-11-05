import { channelRegistry, eventChannelMappings, resolveChannel, sanitizeEventPayload } from '../../src/modules/realtime/domain/channels/registry';
import { clientMessageSchema } from '../../src/modules/realtime/domain/messages/protocol';

describe('realtime channel and message contracts', () => {
  it('registers controlled operation channels and planned event mappings', () => {
    expect(channelRegistry.map((entry) => entry.channel)).toEqual(expect.arrayContaining(['operations.orders', 'operations.kitchen', 'operations.payments', 'operations.notifications', 'operations.inventory', 'operations.procurement', 'operations.customers', 'operations.loyalty', 'operations.feedback', 'operations.crm', 'operations.workforce', 'operations.stored-value']));
    expect(eventChannelMappings['KOT_READY'].channel).toBe('operations.kitchen');
    expect(eventChannelMappings['PAYMENT_CAPTURED'].channel).toBe('operations.payments');
    expect(eventChannelMappings['NOTIFICATION_CREATED'].privateTargetField).toBe('userId');
  });

  it('accepts only registered restaurant/outlet channels', () => {
    expect(resolveChannel('operations.orders')?.outletId).toBeNull();
    expect(resolveChannel('operations.orders.outlet.33333333-3333-4333-8333-333333333333')?.outletId).toBe('33333333-3333-4333-8333-333333333333');
    expect(resolveChannel('operations.arbitrary')).toBeNull();
    expect(resolveChannel('operations.orders.outlet.not-a-uuid')).toBeNull();
  });

  it('allowlists safe payload fields and validates supported v1 commands only', () => {
    expect(sanitizeEventPayload('ORDER_STATUS_CHANGED', { orderId: 'order', status: 'CONFIRMED', passwordHash: 'secret', customer: { email: 'private' } })).toEqual({ orderId: 'order', status: 'CONFIRMED' });
    expect(clientMessageSchema.validate({ type: 'subscribe', version: 1, requestId: 'sub-1', channel: 'operations.orders' }).error).toBeUndefined();
    expect(clientMessageSchema.validate({ type: 'execute', version: 1, requestId: 'bad' }).error).toBeDefined();
    expect(clientMessageSchema.validate({ type: 'ping', version: 2, requestId: 'bad' }).error).toBeDefined();
  });
});

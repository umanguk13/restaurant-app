import { transitionRecipientStatus } from '../../src/modules/notifications/domain/lifecycle';
import { notificationCategories } from '../../src/modules/notifications/domain/catalog';
import { sanitizeNotificationMetadata } from '../../src/modules/notifications/domain/sanitization';

describe('notification lifecycle and catalog', () => {
  it('supports only forward recipient transitions', () => {
    expect(transitionRecipientStatus('UNREAD', 'READ')).toBe('READ');
    expect(transitionRecipientStatus('UNREAD', 'DISMISSED')).toBe('DISMISSED');
    expect(transitionRecipientStatus('READ', 'DISMISSED')).toBe('DISMISSED');
    expect(transitionRecipientStatus('READ', 'READ')).toBe('READ');
    expect(transitionRecipientStatus('DISMISSED', 'DISMISSED')).toBe('DISMISSED');
    expect(() => transitionRecipientStatus('DISMISSED', 'READ')).toThrow('Dismissed notifications cannot be reopened.');
  });

  it('maps every controlled notification type to exactly one category', () => {
    expect(notificationCategories.LOW_STOCK).toBe('INVENTORY');
    expect(notificationCategories.OUT_OF_STOCK).toBe('INVENTORY');
    expect(notificationCategories.ORDER_DELAYED).toBe('ORDER');
    expect(notificationCategories.KOT_DELAYED).toBe('KITCHEN');
    expect(notificationCategories.PAYMENT_FAILED).toBe('PAYMENT');
    expect(Object.keys(notificationCategories)).toHaveLength(15);
  });

  it('removes credential and token metadata even with alternate key spellings', () => {
    expect(sanitizeNotificationMetadata({ orderId: 'order-1', refresh_token: 'sensitive', database_credentials: 'sensitive', nested: { jwtToken: 'sensitive', password_hash: 'sensitive', paymentId: 'payment-1' } })).toEqual({ orderId: 'order-1', nested: { paymentId: 'payment-1' } });
  });
});

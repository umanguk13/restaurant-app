export interface ChannelDefinition {
  channel: string;
  capabilityDomain: string;
  action: 'READ';
  eventTypes: string[];
}

export interface EventChannelMapping {
  channel: string;
  payloadFields: string[];
  privateTargetField?: 'userId' | 'recipientUserId';
}

const channelDefinitions: readonly Omit<ChannelDefinition, 'eventTypes'>[] = [
  { channel: 'operations.orders', capabilityDomain: 'orders', action: 'READ' },
  { channel: 'operations.kitchen', capabilityDomain: 'kot', action: 'READ' },
  { channel: 'operations.payments', capabilityDomain: 'payments', action: 'READ' },
  { channel: 'operations.notifications', capabilityDomain: 'notifications', action: 'READ' },
  { channel: 'operations.inventory', capabilityDomain: 'inventory-stock', action: 'READ' },
  { channel: 'operations.procurement', capabilityDomain: 'procurement-purchase-orders', action: 'READ' },
  { channel: 'operations.customers', capabilityDomain: 'customers', action: 'READ' },
  { channel: 'operations.loyalty', capabilityDomain: 'loyalty-accounts', action: 'READ' },
  { channel: 'operations.feedback', capabilityDomain: 'feedback', action: 'READ' },
  { channel: 'operations.crm', capabilityDomain: 'crm-analytics', action: 'READ' },
  { channel: 'operations.workforce', capabilityDomain: 'workforce-staff', action: 'READ' },
  { channel: 'operations.stored-value', capabilityDomain: 'stored-value-wallets', action: 'READ' },
];

export const eventChannelMappings: Readonly<Record<string, EventChannelMapping>> = {
  ORDER_PLACED: { channel: 'operations.orders', payloadFields: ['orderId', 'orderNumber', 'status', 'outletId'] },
  ORDER_STATUS_CHANGED: { channel: 'operations.orders', payloadFields: ['orderId', 'orderNumber', 'previousStatus', 'status', 'outletId'] },
  KOT_CREATED: { channel: 'operations.kitchen', payloadFields: ['kotId', 'orderId', 'status', 'outletId'] },
  KOT_STARTED: { channel: 'operations.kitchen', payloadFields: ['kotId', 'orderId', 'status', 'outletId'] },
  KOT_READY: { channel: 'operations.kitchen', payloadFields: ['kotId', 'orderId', 'status', 'outletId'] },
  KOT_COMPLETED: { channel: 'operations.kitchen', payloadFields: ['kotId', 'orderId', 'status', 'outletId'] },
  KOT_CANCELLED: { channel: 'operations.kitchen', payloadFields: ['kotId', 'orderId', 'status', 'outletId'] },
  PAYMENT_CAPTURED: { channel: 'operations.payments', payloadFields: ['paymentId', 'orderId', 'status', 'currency'] },
  PAYMENT_FAILED: { channel: 'operations.payments', payloadFields: ['paymentId', 'orderId', 'status'] },
  PAYMENT_REFUNDED: { channel: 'operations.payments', payloadFields: ['paymentId', 'orderId', 'status'] },
  NOTIFICATION_CREATED: { channel: 'operations.notifications', payloadFields: ['notificationId', 'type', 'createdAt', 'outletId'], privateTargetField: 'userId' },
  INVENTORY_LOW_STOCK: { channel: 'operations.inventory', payloadFields: ['itemId', 'outletId', 'status'] },
  INVENTORY_OUT_OF_STOCK: { channel: 'operations.inventory', payloadFields: ['itemId', 'outletId', 'status'] },
  PURCHASE_ORDER_APPROVED: { channel: 'operations.procurement', payloadFields: ['purchaseOrderId', 'status', 'outletId'] },
  CUSTOMER_CREATED: { channel: 'operations.customers', payloadFields: ['customerId', 'createdAt'] },
  LOYALTY_POINTS_EARNED: { channel: 'operations.loyalty', payloadFields: ['accountId', 'transactionId', 'points', 'createdAt'] },
  FEEDBACK_SUBMITTED: { channel: 'operations.feedback', payloadFields: ['feedbackId', 'categoryId', 'status', 'createdAt', 'outletId'] },
  CAMPAIGN_STARTED: { channel: 'operations.crm', payloadFields: ['campaignId', 'status', 'startedAt'] },
  WALLET_CREDITED: { channel: 'operations.stored-value', payloadFields: ['walletId', 'transactionId', 'type', 'createdAt'] },
  WALLET_DEBITED: { channel: 'operations.stored-value', payloadFields: ['walletId', 'transactionId', 'type', 'createdAt'] },
  GIFT_CARD_REDEEMED: { channel: 'operations.stored-value', payloadFields: ['giftCardId', 'transactionId', 'status', 'createdAt'] },
};

export const channelRegistry: readonly ChannelDefinition[] = channelDefinitions.map((definition) => ({
  ...definition,
  eventTypes: Object.entries(eventChannelMappings).filter(([, mapping]) => mapping.channel === definition.channel).map(([eventType]) => eventType),
}));

const outletChannelPattern = /^(operations\.(?:orders|kitchen|payments|notifications|inventory|procurement|customers|loyalty|feedback|crm|workforce|stored-value))\.outlet\.([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;

export function resolveChannel(channel: string): { definition: ChannelDefinition; outletId: string | null } | null {
  const outletMatch = outletChannelPattern.exec(channel);
  const baseChannel = outletMatch?.[1] ?? channel;
  const definition = channelRegistry.find((entry) => entry.channel === baseChannel);
  return definition ? { definition, outletId: outletMatch?.[2]?.toLowerCase() ?? null } : null;
}

export function sanitizeEventPayload(eventType: string, payload: Record<string, unknown>): Record<string, string | number | boolean | null> {
  const mapping = eventChannelMappings[eventType];
  if (!mapping) return {};
  const safe: Record<string, string | number | boolean | null> = {};
  for (const field of mapping.payloadFields) {
    const value = payload[field];
    if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') safe[field] = value;
  }
  return safe;
}

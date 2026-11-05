import { Order, OrderDiscount, OrderItem, OrderItemModifier, OrderPayment, OrderStatusHistory, OrderTax } from '../domain/entities';
import { OrderDiscountModel, OrderItemModel, OrderItemModifierModel, OrderModel, OrderPaymentModel, OrderStatusHistoryModel, OrderTaxModel } from './models';

function baseDates(model: { createdAt: Date; updatedAt: Date }) {
  return { createdAt: model.createdAt, updatedAt: model.updatedAt };
}

export function mapOrderItemModifier(model: OrderItemModifierModel): OrderItemModifier {
  return {
    id: model.id,
    orderItemId: model.orderItemId,
    modifierId: model.modifierId,
    name: model.name,
    priceAdjustment: String(model.priceAdjustment),
    quantity: model.quantity,
    totalAdjustment: String(model.totalAdjustment),
    ...baseDates(model),
  };
}

export function mapOrderItem(model: OrderItemModel): OrderItem {
  return {
    id: model.id,
    orderId: model.orderId,
    menuItemId: model.menuItemId,
    variantId: model.variantId,
    variantName: model.variantName,
    variantSku: model.variantSku,
    sku: model.sku,
    name: model.name,
    description: model.description,
    quantity: model.quantity,
    unitPrice: String(model.unitPrice),
    lineSubtotal: String(model.lineSubtotal),
    discountAmount: String(model.discountAmount),
    taxAmount: String(model.taxAmount),
    lineTotal: String(model.lineTotal),
    notes: model.notes,
    displayOrder: model.displayOrder,
    modifiers: model.modifiers?.map(mapOrderItemModifier) ?? [],
    ...baseDates(model),
  };
}

export function mapOrderDiscount(model: OrderDiscountModel): OrderDiscount {
  return {
    id: model.id,
    orderId: model.orderId,
    name: model.name,
    code: model.code,
    type: model.type,
    value: String(model.value),
    amount: String(model.amount),
    reason: model.reason,
    ...baseDates(model),
  };
}

export function mapOrderTax(model: OrderTaxModel): OrderTax {
  return {
    id: model.id,
    orderId: model.orderId,
    taxCategoryId: model.taxCategoryId,
    name: model.name,
    rate: String(model.rate),
    taxableAmount: String(model.taxableAmount),
    amount: String(model.amount),
    ...baseDates(model),
  };
}

export function mapOrderPayment(model: OrderPaymentModel): OrderPayment {
  return {
    id: model.id,
    orderId: model.orderId,
    paymentMethod: model.paymentMethod,
    amount: String(model.amount),
    status: model.status,
    reference: model.reference,
    paidAt: model.paidAt,
    ...baseDates(model),
  };
}

export function mapOrderStatusHistory(model: OrderStatusHistoryModel): OrderStatusHistory {
  return {
    id: model.id,
    orderId: model.orderId,
    fromStatus: model.fromStatus,
    toStatus: model.toStatus,
    changedBy: model.changedBy,
    reason: model.reason,
    metadata: model.metadata,
    ...baseDates(model),
  };
}

export function mapOrder(model: OrderModel): Order {
  return {
    id: model.id,
    organizationId: model.organizationId,
    workspaceId: model.workspaceId,
    restaurantId: model.restaurantId,
    outletId: model.outletId,
    orderNumber: model.orderNumber,
    orderType: model.orderType,
    status: model.status,
    customerId: model.customerId,
    tableId: model.tableId,
    orderingSessionId: model.orderingSessionId,
    source: model.source,
    currency: model.currency,
    subtotal: String(model.subtotal),
    discountTotal: String(model.discountTotal),
    taxTotal: String(model.taxTotal),
    serviceChargeTotal: String(model.serviceChargeTotal),
    roundingAdjustment: String(model.roundingAdjustment),
    grandTotal: String(model.grandTotal),
    notes: model.notes,
    placedAt: model.placedAt ?? null,
    confirmedAt: model.confirmedAt ?? null,
    completedAt: model.completedAt ?? null,
    cancelledAt: model.cancelledAt ?? null,
    cancelReason: model.cancelReason,
    voidedAt: model.voidedAt ?? null,
    voidReason: model.voidReason,
    createdBy: model.createdBy,
    updatedBy: model.updatedBy,
    operatorStaffId: model.operatorStaffId,
    items: model.items?.map(mapOrderItem) ?? [],
    discounts: model.discounts?.map(mapOrderDiscount) ?? [],
    taxes: model.taxes?.map(mapOrderTax) ?? [],
    payments: model.payments?.map(mapOrderPayment) ?? [],
    statusHistory: model.statusHistory?.map(mapOrderStatusHistory) ?? [],
    ...baseDates(model),
  };
}

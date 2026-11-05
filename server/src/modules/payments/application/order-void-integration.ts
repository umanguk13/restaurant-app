import { Transaction } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { AuditService } from '../../audit/application/audit-service';
import { Order } from '../../orders/domain/entities';
import { OrderPaymentFinancialDisposition, Payment, Refund, RequestActorContext } from '../domain/entities';
import { PaymentModuleDependencies } from '../domain/repositories';
import { addMoney, compareMoney, paymentPeriodKey, subtractMoney } from './services';

const refundableStatuses = new Set(['CAPTURED', 'PARTIALLY_REFUNDED']);

function sumRefunds(refunds: Refund[], status: 'PENDING' | 'PROCESSED'): string {
  return refunds
    .filter((refund) => refund.status === status)
    .reduce((total, refund) => addMoney([total, refund.amount]), '0.00');
}

function refundableAmount(payment: Payment, pending: string, processed: string): string {
  if (!refundableStatuses.has(payment.status)) return '0.00';
  const remaining = subtractMoney(payment.totalAmount, addMoney([pending, processed]));
  return compareMoney(remaining, '0.00') > 0 ? remaining : '0.00';
}

async function disposition(
  dependencies: PaymentModuleDependencies,
  orderId: string,
  transaction?: Transaction,
): Promise<OrderPaymentFinancialDisposition> {
  const payments = await dependencies.payments.listByOrder(orderId, transaction);
  const details = [];
  for (const payment of payments) {
    const refunds = await dependencies.refunds.listByPayment(payment.id, transaction);
    const pendingRefundAmount = sumRefunds(refunds, 'PENDING');
    const processedRefundAmount = sumRefunds(refunds, 'PROCESSED');
    details.push({
      ...payment,
      pendingRefundAmount,
      processedRefundAmount,
      refundableAmount: refundableAmount(payment, pendingRefundAmount, processedRefundAmount),
      refunds,
    });
  }

  return {
    mode: details.length === 0 ? 'NOT_APPLICABLE' : 'MANUAL',
    payments: details,
    totals: {
      capturedAmount: details
        .filter((payment) => refundableStatuses.has(payment.status) || payment.status === 'REFUNDED')
        .reduce((total, payment) => addMoney([total, payment.totalAmount]), '0.00'),
      pendingRefundAmount: details.reduce((total, payment) => addMoney([total, payment.pendingRefundAmount]), '0.00'),
      processedRefundAmount: details.reduce((total, payment) => addMoney([total, payment.processedRefundAmount]), '0.00'),
      refundableAmount: details.reduce((total, payment) => addMoney([total, payment.refundableAmount]), '0.00'),
    },
  };
}

async function nextRefundNumber(
  dependencies: PaymentModuleDependencies,
  payment: Payment,
  transaction: Transaction,
): Promise<string> {
  const outletSettings = await dependencies.settings.findOutletSettings(payment.outletId, transaction);
  const restaurantSettings = await dependencies.settings.findRestaurantSettings(payment.restaurantId, transaction);
  const numberConfig = outletSettings?.orderNumberConfiguration ?? restaurantSettings?.orderNumberConfiguration ?? null;
  const prefix = numberConfig?.prefix || 'REF-';
  const resetFrequency = numberConfig?.resetFrequency ?? 'NEVER';
  const periodKey = paymentPeriodKey(
    resetFrequency,
    outletSettings?.timezone ?? restaurantSettings?.timezone ?? 'UTC',
  );
  const sequence = await dependencies.refundCounters.allocateNextNumber({
    restaurantId: payment.restaurantId,
    outletId: payment.outletId,
    resetFrequency,
    periodKey,
    prefix,
    startingNumber: numberConfig?.startingNumber || 1,
  }, transaction);
  return `${prefix}${String(sequence).padStart(4, '0')}`;
}

async function auditPendingRefund(
  audit: AuditService,
  payment: Payment,
  refund: Refund,
  actor: RequestActorContext,
  transaction: Transaction,
): Promise<void> {
  await audit.record({
    organizationId: payment.organizationId,
    workspaceId: payment.workspaceId,
    restaurantId: payment.restaurantId,
    outletId: payment.outletId,
    actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS',
    actorUserId: actor.authenticatedUserId ?? null,
    sessionId: actor.sessionId ?? null,
    requestId: actor.requestId ?? null,
    action: 'REFUND_CREATED' as never,
    domain: 'REFUND' as never,
    resourceType: 'REFUND',
    resourceId: refund.id,
    scopeType: 'OUTLET',
    scopeId: payment.outletId,
    status: 'SUCCESS',
    ipAddress: actor.ipAddress ?? null,
    userAgent: actor.userAgent ?? null,
    metadata: {
      trigger: 'ORDER_VOID',
      orderId: payment.orderId,
      paymentId: payment.id,
      refundNumber: refund.refundNumber,
      processingMode: 'MANUAL',
    },
    afterState: refund,
  }, { transaction });
}

export function createOrderVoidPaymentIntegration(
  dependencies: PaymentModuleDependencies,
  options: {
    authorizeRefundCreation?: (order: Order, actor: RequestActorContext) => Promise<void>;
  } = {},
) {
  return {
    getDisposition: (orderId: string) => disposition(dependencies, orderId),
    preparePendingRefunds: async (
      order: Order,
      reason: string | null,
      actor: RequestActorContext,
      transaction: Transaction,
    ): Promise<OrderPaymentFinancialDisposition> => {
      const current = await disposition(dependencies, order.id, transaction);
      if (current.payments.some((payment) => compareMoney(payment.refundableAmount, '0.00') > 0)) {
        await options.authorizeRefundCreation?.(order, actor);
      }
      for (const payment of current.payments) {
        if (
          payment.organizationId !== order.organizationId ||
          payment.workspaceId !== order.workspaceId ||
          payment.restaurantId !== order.restaurantId ||
          payment.outletId !== order.outletId
        ) {
          throw new AppError('RESOURCE_CONFLICT', 'Payment scope does not match the order being voided.', 409);
        }
        if (compareMoney(payment.refundableAmount, '0.00') <= 0) continue;

        const refund = await dependencies.refunds.create({
          organizationId: payment.organizationId,
          workspaceId: payment.workspaceId,
          restaurantId: payment.restaurantId,
          outletId: payment.outletId,
          paymentId: payment.id,
          orderId: payment.orderId,
          amount: payment.refundableAmount,
          reason: reason?.trim() ? `Order void: ${reason.trim()}` : 'Order void',
          reference: null,
          refundNumber: await nextRefundNumber(dependencies, payment, transaction),
          status: 'PENDING',
          processedAt: null,
          createdByUserId: actor.authenticatedUserId ?? payment.createdByUserId,
        }, transaction);
        await auditPendingRefund(dependencies.audit, payment, refund, actor, transaction);
      }
      return disposition(dependencies, order.id, transaction);
    },
  };
}

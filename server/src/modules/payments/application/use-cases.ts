import { Transaction } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { AuditService } from '../../audit/application/audit-service';
import { Order } from '../../orders/domain/entities';
import { addMoney, calculateTotalAmount, compareMoney, createRequestHash, formatMoney, paymentPeriodKey, subtractMoney } from './services';
import { CancelPaymentInput, CancelRefundInput, CapturePaymentInput, CreatePaymentInput, CreateRefundInput, ListPaymentsQuery, ListRefundsQuery, Payment, PaymentAllocation, PaymentMethod, PaymentStatus, PaymentStatusHistory, ProcessRefundInput, Refund, RefundStatus, RequestActorContext, TransitionPaymentInput, UpdatePaymentInput, UUID } from '../domain/entities';
import { PaymentModuleDependencies } from '../domain/repositories';

function validationError(message: string, details?: Record<string, string[]>): never { throw new AppError('VALIDATION_ERROR', message, 400, details ?? {}); }
async function recordAudit(dependencies: PaymentModuleDependencies, input: Parameters<AuditService['record']>[0], transaction: Transaction): Promise<void> { await dependencies.audit.record(input, { transaction }); }
function terminalPaymentStatus(status: PaymentStatus): boolean { return status === 'CAPTURED' || status === 'PARTIALLY_REFUNDED' || status === 'REFUNDED' || status === 'FAILED' || status === 'CANCELLED'; }
function canTransitionPaymentStatus(fromStatus: PaymentStatus, toStatus: PaymentStatus): boolean {
  const allowed: Record<PaymentStatus, PaymentStatus[]> = {
    PENDING: ['AUTHORIZED', 'FAILED', 'CANCELLED'],
    AUTHORIZED: ['CAPTURED', 'FAILED', 'CANCELLED'],
    CAPTURED: ['PARTIALLY_REFUNDED', 'REFUNDED'],
    PARTIALLY_REFUNDED: ['REFUNDED'],
    REFUNDED: [], FAILED: [], CANCELLED: [],
  };
  return allowed[fromStatus].includes(toStatus);
}

function canTransitionRefundStatus(fromStatus: RefundStatus, toStatus: RefundStatus): boolean {
  const allowed: Record<RefundStatus, RefundStatus[]> = { PENDING: ['PROCESSED', 'FAILED', 'CANCELLED'], PROCESSED: [], FAILED: [], CANCELLED: [] };
  return allowed[fromStatus].includes(toStatus);
}

async function tenantCheck(dependencies: PaymentModuleDependencies, restaurantId: UUID, outletId: UUID, transaction: Transaction): Promise<void> {
  const restaurant = await dependencies.scopeLookup.findRestaurantById(restaurantId, transaction);
  if (!restaurant) throw new AppError('NOT_FOUND', 'Restaurant not found', 404);
  const outlet = await dependencies.scopeLookup.findOutletById(outletId, transaction);
  if (!outlet) throw new AppError('NOT_FOUND', 'Outlet not found', 404);
  if (outlet.restaurantId !== restaurantId) throw validationError('Outlet does not belong to the requested restaurant.');
}

async function loadOrder(dependencies: PaymentModuleDependencies, orderId: UUID, transaction: Transaction): Promise<Order> {
  const order = await dependencies.orders.findById(orderId, transaction);
  if (!order) throw new AppError('NOT_FOUND', 'Order not found', 404);
  return order;
}

async function ensureOrderScope(order: Order, restaurantId: UUID, outletId: UUID): Promise<void> {
  if (order.restaurantId !== restaurantId) throw validationError('Order does not belong to the requested restaurant.');
  if ((order.outletId ?? null) !== outletId) throw validationError('Order does not belong to the requested outlet.');
}

async function resolveNumbering(dependencies: PaymentModuleDependencies, restaurantId: UUID, outletId: UUID, kind: 'payment' | 'refund', transaction: Transaction, now = new Date()) {
  const outletSettings = await dependencies.settings.findOutletSettings(outletId, transaction);
  const restaurantSettings = await dependencies.settings.findRestaurantSettings(restaurantId, transaction);
  const config = outletSettings?.orderNumberConfiguration ?? restaurantSettings?.orderNumberConfiguration ?? null;
  const prefix = kind === 'payment' ? 'PAY-' : 'REF-';
  const resetFrequency = config?.resetFrequency ?? 'NEVER';
  return { prefix: config?.prefix || prefix, startingNumber: config?.startingNumber || 1, resetFrequency, periodKey: paymentPeriodKey(resetFrequency, outletSettings?.timezone ?? restaurantSettings?.timezone ?? 'UTC', now) };
}

async function idempotentCommand<T>(dependencies: PaymentModuleDependencies, scope: { restaurantId: UUID; outletId: UUID; idempotencyKey?: string | null; requestPayload: unknown; commandNamespace: string }, transaction: Transaction, handler: () => Promise<T>): Promise<T> {
  if (!scope.idempotencyKey) return handler();
  const namespacedKey = `${scope.commandNamespace}:${scope.idempotencyKey}`;
  const requestHash = createRequestHash({ commandNamespace: scope.commandNamespace, payload: scope.requestPayload });
  const existing = await dependencies.idempotency.findByKey({ restaurantId: scope.restaurantId, outletId: scope.outletId, idempotencyKey: namespacedKey }, transaction);
  if (existing) {
    if (existing.requestHash !== requestHash) throw new AppError('RESOURCE_CONFLICT', 'Idempotency key was already used for a different payments payload.', 409);
    if (existing.responsePayload != null) return existing.responsePayload as T;
  } else {
    await dependencies.idempotency.create({ restaurantId: scope.restaurantId, outletId: scope.outletId, idempotencyKey: namespacedKey, requestHash }, transaction);
  }
  const result = await handler();
  await dependencies.idempotency.linkResult({ restaurantId: scope.restaurantId, outletId: scope.outletId, idempotencyKey: namespacedKey, responsePayload: result }, transaction);
  return result;
}

function normalizeMoney(value?: string | null): string { return value == null || value === '' ? '0.00' : value; }

async function sumProcessedRefunds(dependencies: PaymentModuleDependencies, paymentId: UUID, transaction?: Transaction | null): Promise<string> {
  const refunds = await dependencies.refunds.listByPayment(paymentId, transaction);
  return refunds
    .filter((refund) => refund.status === 'PROCESSED')
    .reduce((sum, refund) => addMoney([sum, refund.amount]), '0.00');
}

async function sumReservedRefunds(dependencies: PaymentModuleDependencies, paymentId: UUID, transaction: Transaction): Promise<string> {
  const refunds = await dependencies.refunds.listByPayment(paymentId, transaction);
  return refunds
    .filter((refund) => refund.status === 'PENDING' || refund.status === 'PROCESSED')
    .reduce((sum, refund) => addMoney([sum, refund.amount]), '0.00');
}

async function updatePaymentStatus(dependencies: PaymentModuleDependencies, payment: Payment, previousStatus: PaymentStatus, nextStatus: PaymentStatus, actor: RequestActorContext, transaction: Transaction, reason?: string | null): Promise<Payment> {
  if (!canTransitionPaymentStatus(previousStatus, nextStatus)) throw validationError(`Cannot transition payment from ${previousStatus} to ${nextStatus}.`);
  const updated = await dependencies.payments.update(payment.id, { status: nextStatus, processedAt: nextStatus === 'CAPTURED' ? new Date() : payment.processedAt, updatedByUserId: actor.authenticatedUserId ?? payment.updatedByUserId }, transaction);
  if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to update payment.', 503);
  await dependencies.paymentStatusHistory.create({ paymentId: payment.id, previousStatus, newStatus: nextStatus, changedByUserId: actor.authenticatedUserId ?? null, reason: reason ?? null, requestId: actor.requestId ?? null }, transaction);
  const action = nextStatus === 'AUTHORIZED' ? 'PAYMENT_AUTHORIZED' : nextStatus === 'CAPTURED' ? 'PAYMENT_CAPTURED' : nextStatus === 'FAILED' ? 'PAYMENT_FAILED' : 'PAYMENT_CANCELLED';
  await recordAudit(dependencies, { organizationId: payment.organizationId, workspaceId: payment.workspaceId, restaurantId: payment.restaurantId, outletId: payment.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: action as never, domain: 'PAYMENT' as never, resourceType: 'PAYMENT', resourceId: payment.id, beforeState: payment, afterState: updated, scopeType: 'OUTLET', scopeId: payment.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, metadata: { previousStatus, nextStatus, reason: reason ?? null } }, transaction);
  return updated;
}

export function createPaymentUseCases(dependencies: PaymentModuleDependencies) {
  return {
    listPayments: (query: ListPaymentsQuery) => dependencies.payments.list(query),
    getPayment: async (id: UUID) => { const payment = await dependencies.payments.findById(id); if (!payment) throw new AppError('NOT_FOUND', 'Payment not found', 404); return payment; },
    getPaymentHistory: (paymentId: UUID, transaction?: Transaction | null) => dependencies.paymentStatusHistory.listByPayment(paymentId, transaction),
    createPayment: async (input: CreatePaymentInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => idempotentCommand(dependencies, { restaurantId: input.restaurantId, outletId: input.outletId, idempotencyKey: input.idempotencyKey ?? null, requestPayload: input, commandNamespace: 'payment:create' }, transaction, async () => {
      await tenantCheck(dependencies, input.restaurantId, input.outletId, transaction);
      const order = await loadOrder(dependencies, input.orderId, transaction);
      await ensureOrderScope(order, input.restaurantId, input.outletId);
      const settings = await resolveNumbering(dependencies, input.restaurantId, input.outletId, 'payment', transaction);
      const paymentNumber = `${settings.prefix}${String(await dependencies.paymentCounters.allocateNextNumber({ restaurantId: input.restaurantId, outletId: input.outletId, resetFrequency: settings.resetFrequency, periodKey: settings.periodKey, prefix: settings.prefix, startingNumber: settings.startingNumber }, transaction)).padStart(4, '0')}`;
      const amount = input.amount;
      const tipAmount = normalizeMoney(input.tipAmount);
      const totalAmount = calculateTotalAmount(amount, tipAmount);
      const receivedAmount = input.paymentMethod === 'CASH' ? normalizeMoney(input.receivedAmount) : normalizeMoney(input.receivedAmount ?? totalAmount);
      if (compareMoney(amount, '0') < 0 || compareMoney(tipAmount, '0') < 0) throw validationError('Payment amounts must be non-negative.');
      if (input.paymentMethod === 'CASH') {
        if (compareMoney(receivedAmount, totalAmount) < 0) throw validationError('Cash payments require receivedAmount to be at least the total amount.');
      } else if (compareMoney(receivedAmount, totalAmount) !== 0) {
        throw validationError('Non-cash payments must receive the exact total amount.');
      }
      const changeAmount = input.paymentMethod === 'CASH' ? subtractMoney(receivedAmount, totalAmount) : '0.00';
      const createdByUserId = actor.authenticatedUserId ?? input.organizationId;
      const base = await dependencies.payments.create({ ...input, paymentNumber, status: 'PENDING', totalAmount, receivedAmount, changeAmount, createdByUserId, updatedByUserId: createdByUserId }, transaction);
      const payment = await dependencies.payments.findById(base.id, transaction) ?? base;
      await dependencies.paymentAllocations.createMany([{ paymentId: payment.id, orderId: input.orderId, allocatedAmount: totalAmount }], transaction);
      await dependencies.paymentStatusHistory.create({ paymentId: payment.id, previousStatus: null, newStatus: 'PENDING', changedByUserId: actor.authenticatedUserId ?? null, reason: null, requestId: actor.requestId ?? null }, transaction);
      await recordAudit(dependencies, { organizationId: input.organizationId, workspaceId: input.workspaceId, restaurantId: input.restaurantId, outletId: input.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'PAYMENT_CREATED' as never, domain: 'PAYMENT' as never, resourceType: 'PAYMENT', resourceId: payment.id, scopeType: 'OUTLET', scopeId: input.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, metadata: { paymentNumber, orderId: input.orderId }, afterState: payment }, transaction);
      return payment;
    })),
    allocatePayment: async (paymentId: UUID, allocations: Array<{ orderId: UUID; allocatedAmount: string }>, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => {
      const payment = await dependencies.payments.findById(paymentId, transaction);
      if (!payment) throw new AppError('NOT_FOUND', 'Payment not found', 404);
      if (allocations.length === 0) throw validationError('At least one allocation is required.');

      const existingAllocations = await dependencies.paymentAllocations.listByPayment(payment.id, transaction);
      const existingTotal = existingAllocations.reduce((sum, allocation) => addMoney([sum, allocation.allocatedAmount]), '0.00');
      const requestedTotal = allocations.reduce((sum, allocation) => addMoney([sum, allocation.allocatedAmount]), '0.00');

      for (const allocation of allocations) {
        if (compareMoney(allocation.allocatedAmount, '0') <= 0) throw validationError('Allocation amount must be greater than zero.');
        if (allocation.orderId !== payment.orderId) throw validationError('Allocation must belong to the same order as the payment.');
      }
      if (compareMoney(addMoney([existingTotal, requestedTotal]), payment.totalAmount) > 0) throw validationError('Total allocations cannot exceed the payment amount.');

      const created = await dependencies.paymentAllocations.createMany(allocations.map((allocation) => ({ paymentId: payment.id, orderId: allocation.orderId, allocatedAmount: allocation.allocatedAmount })), transaction);
      await recordAudit(dependencies, { organizationId: payment.organizationId, workspaceId: payment.workspaceId, restaurantId: payment.restaurantId, outletId: payment.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'PAYMENT_UPDATED' as never, domain: 'PAYMENT' as never, resourceType: 'PAYMENT', resourceId: payment.id, beforeState: payment, afterState: payment, scopeType: 'OUTLET', scopeId: payment.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, metadata: { allocationCount: created.length, allocatedTotal: requestedTotal } }, transaction);
      return created;
    }),
    updatePayment: async (id: UUID, input: UpdatePaymentInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => {
      const current = await dependencies.payments.findById(id, transaction);
      if (!current) throw new AppError('NOT_FOUND', 'Payment not found', 404);
      if (terminalPaymentStatus(current.status) && current.status !== 'PENDING') throw validationError('Only pending payments can be updated.');
      const amount = input.amount ?? current.amount;
      const tipAmount = normalizeMoney(input.tipAmount ?? current.tipAmount);
      const totalAmount = calculateTotalAmount(amount, tipAmount);
      const receivedAmount = input.paymentMethod === 'CASH' || current.paymentMethod === 'CASH' ? normalizeMoney(input.receivedAmount ?? current.receivedAmount) : normalizeMoney(input.receivedAmount ?? totalAmount);
      const changeAmount = (input.paymentMethod ?? current.paymentMethod) === 'CASH' ? subtractMoney(receivedAmount, totalAmount) : '0.00';
      const updated = await dependencies.payments.update(id, { paymentMethod: input.paymentMethod ?? current.paymentMethod, currency: input.currency ?? current.currency, amount, tipAmount, totalAmount, receivedAmount, changeAmount, reference: input.reference ?? current.reference, notes: input.notes ?? current.notes, updatedByUserId: actor.authenticatedUserId ?? current.updatedByUserId }, transaction);
      if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to update payment.', 503);
      await recordAudit(dependencies, { organizationId: current.organizationId, workspaceId: current.workspaceId, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'PAYMENT_UPDATED' as never, domain: 'PAYMENT' as never, resourceType: 'PAYMENT', resourceId: current.id, beforeState: current, afterState: updated, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null }, transaction);
      return updated;
    }),
    transitionPayment: async (id: UUID, input: TransitionPaymentInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => idempotentCommand(dependencies, { restaurantId: actor.restaurantId ?? '', outletId: actor.outletId ?? '', idempotencyKey: input.idempotencyKey ?? null, requestPayload: { id, ...input }, commandNamespace: 'payment:transition' }, transaction, async () => {
      const current = await dependencies.payments.findById(id, transaction);
      if (!current) throw new AppError('NOT_FOUND', 'Payment not found', 404);
      if (!canTransitionPaymentStatus(current.status, input.toStatus)) throw validationError(`Cannot transition payment from ${current.status} to ${input.toStatus}.`);
      const updated = await dependencies.payments.update(id, { status: input.toStatus, processedAt: input.toStatus === 'AUTHORIZED' ? new Date() : current.processedAt, updatedByUserId: actor.authenticatedUserId ?? current.updatedByUserId }, transaction);
      if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to transition payment.', 503);
      await dependencies.paymentStatusHistory.create({ paymentId: current.id, previousStatus: current.status, newStatus: input.toStatus, changedByUserId: actor.authenticatedUserId ?? null, reason: input.reason ?? null, requestId: actor.requestId ?? null }, transaction);
      await recordAudit(dependencies, { organizationId: current.organizationId, workspaceId: current.workspaceId, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: (input.toStatus === 'AUTHORIZED' ? 'PAYMENT_AUTHORIZED' : input.toStatus === 'FAILED' ? 'PAYMENT_FAILED' : 'PAYMENT_UPDATED') as never, domain: 'PAYMENT' as never, resourceType: 'PAYMENT', resourceId: current.id, beforeState: current, afterState: updated, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, metadata: { previousStatus: current.status, nextStatus: input.toStatus, reason: input.reason ?? null } }, transaction);
      return updated;
    })),
    capturePayment: async (id: UUID, input: CapturePaymentInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => idempotentCommand(dependencies, { restaurantId: actor.restaurantId ?? '', outletId: actor.outletId ?? '', idempotencyKey: input.idempotencyKey ?? null, requestPayload: { id, ...input }, commandNamespace: 'payment:capture' }, transaction, async () => {
      const current = await dependencies.payments.findById(id, transaction);
      if (!current) throw new AppError('NOT_FOUND', 'Payment not found', 404);
      if (!canTransitionPaymentStatus(current.status, 'CAPTURED')) throw validationError(`Cannot capture payment from ${current.status}.`);
      const updated = await dependencies.payments.update(id, { status: 'CAPTURED', processedAt: new Date(), reference: input.reference ?? current.reference, updatedByUserId: actor.authenticatedUserId ?? current.updatedByUserId }, transaction);
      if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to capture payment.', 503);
      await dependencies.paymentStatusHistory.create({ paymentId: current.id, previousStatus: current.status, newStatus: 'CAPTURED', changedByUserId: actor.authenticatedUserId ?? null, reason: null, requestId: actor.requestId ?? null }, transaction);
      await recordAudit(dependencies, { organizationId: current.organizationId, workspaceId: current.workspaceId, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'PAYMENT_CAPTURED' as never, domain: 'PAYMENT' as never, resourceType: 'PAYMENT', resourceId: current.id, beforeState: current, afterState: updated, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null }, transaction);
      return updated;
    })),
    cancelPayment: async (id: UUID, input: CancelPaymentInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => idempotentCommand(dependencies, { restaurantId: actor.restaurantId ?? '', outletId: actor.outletId ?? '', idempotencyKey: input.idempotencyKey ?? null, requestPayload: { id, ...input }, commandNamespace: 'payment:cancel' }, transaction, async () => {
      const current = await dependencies.payments.findById(id, transaction);
      if (!current) throw new AppError('NOT_FOUND', 'Payment not found', 404);
      if (!canTransitionPaymentStatus(current.status, 'CANCELLED')) throw validationError(`Cannot cancel payment from ${current.status}.`);
      const updated = await dependencies.payments.update(id, { status: 'CANCELLED', updatedByUserId: actor.authenticatedUserId ?? current.updatedByUserId }, transaction);
      if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to cancel payment.', 503);
      await dependencies.paymentStatusHistory.create({ paymentId: current.id, previousStatus: current.status, newStatus: 'CANCELLED', changedByUserId: actor.authenticatedUserId ?? null, reason: input.reason ?? null, requestId: actor.requestId ?? null }, transaction);
      await recordAudit(dependencies, { organizationId: current.organizationId, workspaceId: current.workspaceId, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'PAYMENT_CANCELLED' as never, domain: 'PAYMENT' as never, resourceType: 'PAYMENT', resourceId: current.id, beforeState: current, afterState: updated, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, metadata: { reason: input.reason } }, transaction);
      return updated;
    })),
    listRefunds: (query: ListRefundsQuery) => dependencies.refunds.list(query),
    getRefund: async (id: UUID) => { const refund = await dependencies.refunds.findById(id); if (!refund) throw new AppError('NOT_FOUND', 'Refund not found', 404); return refund; },
    createRefund: async (input: CreateRefundInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => idempotentCommand(dependencies, { restaurantId: input.restaurantId, outletId: input.outletId, idempotencyKey: input.idempotencyKey ?? null, requestPayload: input, commandNamespace: 'refund:create' }, transaction, async () => {
      const payment = await dependencies.payments.findById(input.paymentId, transaction);
      if (!payment) throw new AppError('NOT_FOUND', 'Payment not found', 404);
      if (
        payment.organizationId !== input.organizationId ||
        payment.workspaceId !== input.workspaceId ||
        payment.restaurantId !== input.restaurantId ||
        payment.outletId !== input.outletId ||
        payment.orderId !== input.orderId
      ) throw validationError('Refund scope does not match the payment.');
      if (!['CAPTURED', 'PARTIALLY_REFUNDED'].includes(payment.status)) throw validationError('Only captured payments can be refunded.');
      if (compareMoney(input.amount, '0.00') <= 0) throw validationError('Refund amount must be greater than zero.');
      const reservedRefunds = await sumReservedRefunds(dependencies, payment.id, transaction);
      if (compareMoney(addMoney([reservedRefunds, input.amount]), payment.totalAmount) > 0) throw validationError('Refund amount exceeds the unreserved captured payment amount.');
      const numbering = await resolveNumbering(dependencies, input.restaurantId, input.outletId, 'refund', transaction);
      const refundNumber = `${numbering.prefix}${String(await dependencies.refundCounters.allocateNextNumber({ restaurantId: input.restaurantId, outletId: input.outletId, resetFrequency: numbering.resetFrequency, periodKey: numbering.periodKey, prefix: numbering.prefix, startingNumber: numbering.startingNumber }, transaction)).padStart(4, '0')}`;
      const createdByUserId = actor.authenticatedUserId ?? input.organizationId;
      const refund = await dependencies.refunds.create({ ...input, refundNumber, status: 'PENDING', processedAt: null, createdByUserId }, transaction);
      await recordAudit(dependencies, { organizationId: input.organizationId, workspaceId: input.workspaceId, restaurantId: input.restaurantId, outletId: input.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'REFUND_CREATED' as never, domain: 'REFUND' as never, resourceType: 'REFUND', resourceId: refund.id, scopeType: 'OUTLET', scopeId: input.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, metadata: { refundNumber: refund.refundNumber, paymentId: payment.id }, afterState: refund }, transaction);
      return refund;
    })),
    processRefund: async (id: UUID, input: ProcessRefundInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => idempotentCommand(dependencies, { restaurantId: actor.restaurantId ?? '', outletId: actor.outletId ?? '', idempotencyKey: input.idempotencyKey ?? null, requestPayload: { id, ...input }, commandNamespace: 'refund:process' }, transaction, async () => {
      const refundReference = await dependencies.refunds.findById(id);
      if (!refundReference) throw new AppError('NOT_FOUND', 'Refund not found', 404);
      const payment = await dependencies.payments.findById(refundReference.paymentId, transaction);
      if (!payment) throw new AppError('NOT_FOUND', 'Payment not found', 404);
      const refund = await dependencies.refunds.findById(id, transaction);
      if (!refund) throw new AppError('NOT_FOUND', 'Refund not found', 404);
      if (refund.paymentId !== payment.id) throw new AppError('RESOURCE_CONFLICT', 'Refund payment association changed while processing.', 409);
      if (refund.status !== 'PENDING') throw validationError('Only pending refunds can be processed.');
      if (!['CAPTURED', 'PARTIALLY_REFUNDED'].includes(payment.status)) throw validationError('Only captured payments can be refunded.');
      const previousRefunds = await sumProcessedRefunds(dependencies, payment.id, transaction);
      if (compareMoney(addMoney([previousRefunds, refund.amount]), payment.totalAmount) > 0) throw validationError('Refund amount exceeds captured payment amount.');
      const updatedRefund = await dependencies.refunds.update(id, { status: 'PROCESSED', processedAt: new Date() }, transaction);
      if (!updatedRefund) throw new AppError('DATABASE_ERROR', 'Unable to process refund.', 503);
      const processedRefunds = addMoney([previousRefunds, refund.amount]);
      const nextPaymentStatus: PaymentStatus = compareMoney(processedRefunds, payment.totalAmount) >= 0 ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
      const updatedPayment = await dependencies.payments.update(payment.id, { status: nextPaymentStatus, updatedByUserId: actor.authenticatedUserId ?? payment.updatedByUserId }, transaction);
      if (!updatedPayment) throw new AppError('DATABASE_ERROR', 'Unable to update payment refund status.', 503);
      await dependencies.paymentStatusHistory.create({
        paymentId: payment.id,
        previousStatus: payment.status,
        newStatus: nextPaymentStatus,
        changedByUserId: actor.authenticatedUserId ?? null,
        reason: `Refund ${refund.refundNumber} processed.`,
        requestId: actor.requestId ?? null,
      }, transaction);
      await recordAudit(dependencies, { organizationId: refund.organizationId, workspaceId: refund.workspaceId, restaurantId: refund.restaurantId, outletId: refund.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'REFUND_PROCESSED' as never, domain: 'REFUND' as never, resourceType: 'REFUND', resourceId: refund.id, beforeState: refund, afterState: updatedRefund, scopeType: 'OUTLET', scopeId: refund.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, metadata: { paymentId: payment.id, nextPaymentStatus } }, transaction);
      return updatedRefund;
    })),
    cancelRefund: async (id: UUID, input: CancelRefundInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => idempotentCommand(dependencies, { restaurantId: actor.restaurantId ?? '', outletId: actor.outletId ?? '', idempotencyKey: input.idempotencyKey ?? null, requestPayload: { id, ...input }, commandNamespace: 'refund:cancel' }, transaction, async () => {
      const refund = await dependencies.refunds.findById(id, transaction);
      if (!refund) throw new AppError('NOT_FOUND', 'Refund not found', 404);
      if (!canTransitionRefundStatus(refund.status, 'CANCELLED')) throw validationError(`Cannot cancel refund from ${refund.status}.`);
      const updated = await dependencies.refunds.update(id, { status: 'CANCELLED' }, transaction);
      if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to cancel refund.', 503);
      await recordAudit(dependencies, { organizationId: refund.organizationId, workspaceId: refund.workspaceId, restaurantId: refund.restaurantId, outletId: refund.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'REFUND_CANCELLED' as never, domain: 'REFUND' as never, resourceType: 'REFUND', resourceId: refund.id, beforeState: refund, afterState: updated, scopeType: 'OUTLET', scopeId: refund.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, metadata: { reason: input.reason ?? null } }, transaction);
      return updated;
    })),
  };
}
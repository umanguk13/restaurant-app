import { Transaction } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { createAuditService, AuditService } from '../../audit/application/audit-service';
import { addMoney, addQuantity, calculateGrandTotal, compareMoney, compareQuantity, createRequestHash, formatMoney, formatQuantity, multiplyMoney, procurementPeriodKey, subtractMoney, subtractQuantity } from './services';
import { ApprovePurchaseOrderInput, CancelGoodsReceiptInput, CancelPurchaseOrderInput, GoodsReceipt, GoodsReceiptCreateInput, GoodsReceiptItem, GoodsReceiptListQuery, GoodsReceiptStatus, InventoryItemLookup, InventoryUnitLookup, PostGoodsReceiptInput, ProcurementPagedResult, PurchaseOrder, PurchaseOrderCreateInput, PurchaseOrderItem, PurchaseOrderItemInput, PurchaseOrderListQuery, PurchaseOrderStatus, PurchaseOrderUpdateInput, RejectPurchaseOrderInput, RequestActorContext, Supplier, SupplierCreateInput, SupplierListQuery, SupplierUpdateInput, SubmitPurchaseOrderInput } from '../domain/entities';
import { ProcurementModuleDependencies } from '../domain/repositories';
import { addDecimal, divideDecimal, multiplyDecimal, subtractDecimal, weightedAverageCost } from '../../inventory/application/services';
import { StockMovement } from '../../inventory/domain/entities';

function validationError(message: string, details?: Record<string, string[]>): never { throw new AppError('VALIDATION_ERROR', message, 400, details ?? {}); }
async function recordAudit(dependencies: ProcurementModuleDependencies, input: Parameters<AuditService['record']>[0], transaction: Transaction): Promise<void> { await dependencies.audit.record(input, { transaction }); }

function isTerminalPurchaseOrder(status: PurchaseOrderStatus): boolean { return status === 'CANCELLED' || status === 'REJECTED' || status === 'RECEIVED'; }
function canTransitionPurchaseOrderStatus(fromStatus: PurchaseOrderStatus, toStatus: PurchaseOrderStatus): boolean {
  const allowed: Record<PurchaseOrderStatus, PurchaseOrderStatus[]> = {
    DRAFT: ['SUBMITTED', 'CANCELLED'],
    SUBMITTED: ['APPROVED', 'REJECTED', 'CANCELLED'],
    APPROVED: ['PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'],
    PARTIALLY_RECEIVED: ['RECEIVED', 'CANCELLED'],
    RECEIVED: [],
    CANCELLED: [],
    REJECTED: [],
  };
  return allowed[fromStatus].includes(toStatus);
}

function canTransitionReceiptStatus(fromStatus: GoodsReceiptStatus, toStatus: GoodsReceiptStatus): boolean {
  const allowed: Record<GoodsReceiptStatus, GoodsReceiptStatus[]> = { DRAFT: ['POSTED', 'CANCELLED'], POSTED: ['CANCELLED'], CANCELLED: [] };
  return allowed[fromStatus].includes(toStatus);
}

async function tenantCheck(dependencies: ProcurementModuleDependencies, restaurantId: string, outletId?: string | null): Promise<void> {
  const restaurant = await dependencies.scopeLookup.findRestaurantById(restaurantId);
  if (!restaurant) throw new AppError('NOT_FOUND', 'Restaurant not found', 404);
  if (outletId) {
    const outlet = await dependencies.scopeLookup.findOutletById(outletId);
    if (!outlet) throw new AppError('NOT_FOUND', 'Outlet not found', 404);
    if (outlet.restaurantId !== restaurantId) throw validationError('Outlet does not belong to the requested restaurant.');
  }
}

async function supplierCheck(dependencies: ProcurementModuleDependencies, supplierId: string, restaurantId: string, transaction?: Transaction | null): Promise<Supplier> {
  const supplier = await dependencies.suppliers.findById(supplierId, transaction);
  if (!supplier) throw new AppError('NOT_FOUND', 'Supplier not found', 404);
  if (supplier.restaurantId !== restaurantId) throw validationError('Supplier does not belong to the requested restaurant.');
  if (supplier.status !== 'ACTIVE') throw validationError('Inactive supplier cannot be used for procurement.');
  return supplier;
}

async function inventoryItemCheck(dependencies: ProcurementModuleDependencies, itemId: string, restaurantId: string, transaction?: Transaction | null): Promise<InventoryItemLookup> {
  const item = await dependencies.inventory.findInventoryItemById(itemId, transaction);
  if (!item) throw new AppError('NOT_FOUND', 'Inventory item not found', 404);
  if (item.restaurantId !== restaurantId) throw validationError('Inventory item does not belong to the requested restaurant.');
  return item;
}

async function inventoryUnitCheck(dependencies: ProcurementModuleDependencies, unitId: string, restaurantId: string, transaction?: Transaction | null): Promise<InventoryUnitLookup> {
  const unit = await dependencies.inventory.findInventoryUnitById(unitId, transaction);
  if (!unit) throw new AppError('NOT_FOUND', 'Inventory unit not found', 404);
  if (unit.restaurantId !== restaurantId) throw validationError('Inventory unit does not belong to the requested restaurant.');
  return unit;
}

function resolveNumbering(input: { prefix: string; startingNumber: number }, settings: { resetFrequency: string } | null | undefined, restaurantTimezone = 'UTC') {
  return { resetFrequency: settings?.resetFrequency ?? 'NEVER', prefix: input.prefix, startingNumber: input.startingNumber, periodKey: procurementPeriodKey(settings?.resetFrequency ?? 'NEVER', restaurantTimezone) };
}

function sumItemTotals(items: PurchaseOrderItem[]) {
  return items.reduce((accumulator, item) => ({ subtotal: addMoney([accumulator.subtotal, multiplyMoney(item.unitCost, item.orderedQuantity)]), discountAmount: addMoney([accumulator.discountAmount, item.discountAmount]), taxAmount: addMoney([accumulator.taxAmount, item.taxAmount]) }), { subtotal: '0.00', discountAmount: '0.00', taxAmount: '0.00' });
}

function purchaseOrderStatusFromItems(items: PurchaseOrderItem[]): PurchaseOrderStatus {
  if (items.length === 0) return 'DRAFT';
  const allReceived = items.every((item) => compareQuantity(item.receivedQuantity, item.orderedQuantity) === 0);
  const anyReceived = items.some((item) => compareQuantity(item.receivedQuantity, '0') > 0);
  if (allReceived) return 'RECEIVED';
  if (anyReceived) return 'PARTIALLY_RECEIVED';
  return 'APPROVED';
}

async function refreshPurchaseOrderState(dependencies: ProcurementModuleDependencies, purchaseOrderId: string, transaction: Transaction): Promise<PurchaseOrder | null> {
  const items = await dependencies.purchaseOrderItems.listByPurchaseOrder(purchaseOrderId, transaction);
  const status = purchaseOrderStatusFromItems(items);
  const purchaseOrder = await dependencies.purchaseOrders.findById(purchaseOrderId, transaction);
  if (!purchaseOrder) return null;
  return dependencies.purchaseOrders.update(purchaseOrderId, { status }, transaction);
}

async function receiveGoodsReceiptStock(dependencies: ProcurementModuleDependencies, receipt: GoodsReceipt, items: GoodsReceiptItem[], actor: RequestActorContext, transaction: Transaction): Promise<StockMovement[]> {
  const movements: StockMovement[] = [];
  for (const item of items) {
    if (compareQuantity(item.acceptedQuantity, '0') === 0) continue;
    const inventoryItem = await dependencies.inventory.findInventoryItemById(item.inventoryItemId, transaction);
    if (!inventoryItem || inventoryItem.restaurantId !== receipt.restaurantId || inventoryItem.status !== 'ACTIVE' || (inventoryItem.outletId && inventoryItem.outletId !== receipt.outletId)) {
      throw validationError('Goods receipt inventory item is inactive or outside the receipt scope.');
    }
    let balance = await dependencies.stockBalances.findByItemAndOutlet({ inventoryItemId: item.inventoryItemId, outletId: receipt.outletId }, transaction);
    if (!balance) {
      balance = await dependencies.stockBalances.create({ inventoryItemId: item.inventoryItemId, outletId: receipt.outletId, quantityOnHand: '0', quantityReserved: '0', quantityAvailable: '0', averageCost: '0', lastMovementAt: null, version: 0 }, transaction);
    }
    const before = balance.quantityOnHand;
    const after = addDecimal(before, item.acceptedQuantity);
    const averageCost = weightedAverageCost(before, balance.averageCost, item.acceptedQuantity, item.unitCost);
    const updatedBalance = await dependencies.stockBalances.update(balance.id, { quantityOnHand: after, quantityAvailable: subtractDecimal(after, balance.quantityReserved), averageCost, lastMovementAt: new Date(), version: balance.version + 1 }, transaction);
    if (!updatedBalance) throw new AppError('DATABASE_ERROR', 'Unable to update stock balance from goods receipt.', 503);
    movements.push(await dependencies.stockMovements.create({
      restaurantId: receipt.restaurantId,
      outletId: receipt.outletId,
      inventoryItemId: item.inventoryItemId,
      movementType: 'PURCHASE_RECEIPT',
      quantity: item.acceptedQuantity,
      unitCost: item.unitCost,
      totalCost: multiplyDecimal(item.acceptedQuantity, item.unitCost),
      balanceBefore: before,
      balanceAfter: after,
      referenceType: 'GOODS_RECEIPT',
      referenceId: receipt.id,
      reason: null,
      notes: item.notes,
      batchNumber: item.batchNumber,
      lotNumber: item.lotNumber,
      expiryDate: item.expiryDate ? new Date(item.expiryDate) : null,
      idempotencyKey: `procurement-receipt:${receipt.id}:${item.id}`,
      actorUserId: actor.authenticatedUserId,
    }, transaction));
  }
  return movements;
}

async function reverseGoodsReceiptStock(dependencies: ProcurementModuleDependencies, receipt: GoodsReceipt, items: GoodsReceiptItem[], actor: RequestActorContext, transaction: Transaction): Promise<void> {
  for (const item of items) {
    if (compareQuantity(item.acceptedQuantity, '0') === 0) continue;
    const balance = await dependencies.stockBalances.findByItemAndOutlet({ inventoryItemId: item.inventoryItemId, outletId: receipt.outletId }, transaction);
    if (!balance || compareQuantity(subtractDecimal(balance.quantityOnHand, balance.quantityReserved), item.acceptedQuantity) < 0) {
      throw new AppError('BUSINESS_RULE_VIOLATION', 'Cannot cancel receipt because its accepted quantity is no longer available in stock.', 400);
    }
    const before = balance.quantityOnHand;
    const after = subtractDecimal(before, item.acceptedQuantity);
    const remainingValue = subtractDecimal(
      multiplyDecimal(before, balance.averageCost),
      multiplyDecimal(item.acceptedQuantity, item.unitCost),
    );
    const averageCost = compareQuantity(after, '0') === 0 ? '0' : divideDecimal(remainingValue, after);
    const updatedBalance = await dependencies.stockBalances.update(balance.id, { quantityOnHand: after, quantityAvailable: subtractDecimal(after, balance.quantityReserved), averageCost, lastMovementAt: new Date(), version: balance.version + 1 }, transaction);
    if (!updatedBalance) throw new AppError('DATABASE_ERROR', 'Unable to reverse stock from cancelled goods receipt.', 503);
    await dependencies.stockMovements.create({
      restaurantId: receipt.restaurantId,
      outletId: receipt.outletId,
      inventoryItemId: item.inventoryItemId,
      movementType: 'ADJUSTMENT_OUT',
      quantity: item.acceptedQuantity,
      unitCost: item.unitCost,
      totalCost: multiplyDecimal(item.acceptedQuantity, item.unitCost),
      balanceBefore: before,
      balanceAfter: after,
      referenceType: 'GOODS_RECEIPT_CANCELLATION',
      referenceId: receipt.id,
      reason: 'Goods receipt cancelled',
      notes: item.notes,
      batchNumber: item.batchNumber,
      lotNumber: item.lotNumber,
      expiryDate: item.expiryDate ? new Date(item.expiryDate) : null,
      idempotencyKey: `procurement-receipt-cancel:${receipt.id}:${item.id}`,
      actorUserId: actor.authenticatedUserId,
    }, transaction);
  }
}

async function idempotentCommand<T>(dependencies: ProcurementModuleDependencies, input: { restaurantId: string; outletId?: string | null; idempotencyKey?: string | null; requestPayload: unknown }, transaction: Transaction, handler: (idempotencyKey?: string | null) => Promise<T>): Promise<T> {
  if (!input.idempotencyKey) return handler(null);
  const requestHash = createRequestHash(input.requestPayload);
  const existing = await dependencies.idempotency.findByKey({ restaurantId: input.restaurantId, outletId: input.outletId ?? null, idempotencyKey: input.idempotencyKey }, transaction);
  if (existing) {
    if (existing.requestHash !== requestHash) throw new AppError('RESOURCE_CONFLICT', 'Idempotency key was already used for a different procurement payload.', 409);
    if (existing.responsePayload != null) return existing.responsePayload as T;
  } else {
    await dependencies.idempotency.create({ restaurantId: input.restaurantId, outletId: input.outletId ?? null, idempotencyKey: input.idempotencyKey, requestHash }, transaction);
  }
  const result = await handler(input.idempotencyKey);
  await dependencies.idempotency.linkResult({ restaurantId: input.restaurantId, outletId: input.outletId ?? null, idempotencyKey: input.idempotencyKey, responsePayload: result }, transaction);
  return result;
}

function normalizeOptionalMoney(value?: string | null): string { return value == null || value === '' ? '0.00' : value; }

function calculatePurchaseOrderItemTotals(input: { orderedQuantity: string; unitCost: string; discountAmount?: string | null; taxAmount?: string | null }) {
  const subtotal = multiplyMoney(input.unitCost, input.orderedQuantity);
  const discountAmount = normalizeOptionalMoney(input.discountAmount);
  const taxAmount = normalizeOptionalMoney(input.taxAmount);
  const totalAmount = addMoney([subtractMoney(subtotal, discountAmount), taxAmount]);
  return { subtotal, discountAmount, taxAmount, totalAmount };
}

export function createProcurementUseCases(dependencies: ProcurementModuleDependencies) {
  return {
    listSuppliers: (query: SupplierListQuery) => dependencies.suppliers.list(query),
    getSupplier: async (id: string) => { const supplier = await dependencies.suppliers.findById(id); if (!supplier) throw new AppError('NOT_FOUND', 'Supplier not found', 404); return supplier; },
    createSupplier: async (input: SupplierCreateInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => {
      await tenantCheck(dependencies, input.restaurantId);
      if (input.creditLimit != null && compareMoney(input.creditLimit, '0') < 0) throw validationError('creditLimit must be non-negative.');
      const duplicate = await dependencies.suppliers.findByCode(input.restaurantId, input.code, transaction);
      if (duplicate) throw new AppError('RESOURCE_CONFLICT', 'Supplier code already exists for this restaurant.', 409);
      const created = await dependencies.suppliers.create(input, transaction);
      await recordAudit(dependencies, { organizationId: actor.organizationId ?? input.restaurantId, workspaceId: actor.workspaceId ?? null, restaurantId: input.restaurantId, outletId: null, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'SUPPLIER_CREATED' as any, domain: 'PROCUREMENT' as any, resourceType: 'SUPPLIER', resourceId: created.id, scopeType: 'RESTAURANT', scopeId: input.restaurantId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, afterState: created }, transaction);
      return created;
    }),
    updateSupplier: async (id: string, input: SupplierUpdateInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => {
      const current = await dependencies.suppliers.findById(id, transaction);
      if (!current) throw new AppError('NOT_FOUND', 'Supplier not found', 404);
      if (input.creditLimit != null && compareMoney(input.creditLimit, '0') < 0) throw validationError('creditLimit must be non-negative.');
      if (input.code && input.code !== current.code) { const duplicate = await dependencies.suppliers.findByCode(current.restaurantId, input.code, transaction); if (duplicate && duplicate.id !== current.id) throw new AppError('RESOURCE_CONFLICT', 'Supplier code already exists for this restaurant.', 409); }
      const updated = await dependencies.suppliers.update(id, input, transaction);
      if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to update supplier.', 503);
      await recordAudit(dependencies, { organizationId: actor.organizationId ?? current.restaurantId, workspaceId: actor.workspaceId ?? null, restaurantId: current.restaurantId, outletId: null, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'SUPPLIER_UPDATED' as any, domain: 'PROCUREMENT' as any, resourceType: 'SUPPLIER', resourceId: current.id, scopeType: 'RESTAURANT', scopeId: current.restaurantId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, beforeState: current, afterState: updated }, transaction);
      return updated;
    }),
    listPurchaseOrders: (query: PurchaseOrderListQuery) => dependencies.purchaseOrders.list(query),
    getPurchaseOrder: async (id: string) => {
      const purchaseOrder = await dependencies.purchaseOrders.findById(id);
      if (!purchaseOrder) throw new AppError('NOT_FOUND', 'Purchase order not found', 404);
      const items = await dependencies.purchaseOrderItems.listByPurchaseOrder(id);
      return { ...purchaseOrder, items };
    },
    createPurchaseOrder: async (input: PurchaseOrderCreateInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => idempotentCommand(dependencies, { restaurantId: input.restaurantId, outletId: input.outletId, idempotencyKey: input.idempotencyKey, requestPayload: { ...input, idempotencyKey: undefined } }, transaction, async () => {
      await tenantCheck(dependencies, input.restaurantId, input.outletId);
      await supplierCheck(dependencies, input.supplierId, input.restaurantId, transaction);
      if (!input.items?.length) throw validationError('At least one purchase order item is required.');
      const purchaseOrderSettings = await dependencies.settings.findRestaurantSettings(input.restaurantId);
      const numberConfig = resolveNumbering({ prefix: 'PO-', startingNumber: 1 }, purchaseOrderSettings?.orderNumberConfiguration ?? null, purchaseOrderSettings?.timezone ?? 'UTC');
      const poNumber = `PO-${String(await dependencies.purchaseOrderCounters.allocateNextNumber({ ...numberConfig, restaurantId: input.restaurantId }, transaction)).padStart(6, '0')}`;
      const createdItems: Array<Omit<PurchaseOrderItem, 'id' | 'createdAt' | 'updatedAt'>> = [];
      for (const itemInput of input.items) {
        if (compareQuantity(itemInput.orderedQuantity, '0') <= 0) throw validationError('orderedQuantity must be positive.');
        if (compareMoney(itemInput.unitCost, '0') < 0) throw validationError('unitCost must be non-negative.');
        const inventoryItem = await inventoryItemCheck(dependencies, itemInput.inventoryItemId, input.restaurantId, transaction);
        const unit = await inventoryUnitCheck(dependencies, itemInput.unitId, input.restaurantId, transaction);
        if ((inventoryItem as any).unitId && (inventoryItem as any).unitId !== unit.id) {
          throw validationError('Purchase order unit must match the inventory item unit.');
        }
        const totals = calculatePurchaseOrderItemTotals(itemInput);
        createdItems.push({ purchaseOrderId: '', inventoryItemId: inventoryItem.id, descriptionSnapshot: inventoryItem.name, skuSnapshot: inventoryItem.sku ?? null, unitId: unit.id, orderedQuantity: itemInput.orderedQuantity, receivedQuantity: '0', unitCost: itemInput.unitCost, discountAmount: totals.discountAmount, taxAmount: totals.taxAmount, totalAmount: totals.totalAmount, notes: itemInput.notes ?? null });
      }
      const subtotal = createdItems.reduce((sum, item) => addMoney([sum, multiplyMoney(item.unitCost, item.orderedQuantity)]), '0.00');
      const discountAmount = createdItems.reduce((sum, item) => addMoney([sum, item.discountAmount]), '0.00');
      const taxAmount = createdItems.reduce((sum, item) => addMoney([sum, item.taxAmount]), '0.00');
      const shippingAmount = normalizeOptionalMoney(input.shippingAmount);
      if (compareMoney(shippingAmount, '0') < 0) throw validationError('shippingAmount must be non-negative.');
      const totalAmount = calculateGrandTotal({ subtotal, discountAmount, taxAmount, shippingAmount });
      const created = await dependencies.purchaseOrders.create({ ...input, poNumber, subtotal, discountAmount, taxAmount, shippingAmount, totalAmount, status: 'DRAFT', createdByUserId: actor.authenticatedUserId ?? input.restaurantId } as never, transaction);
      const insertedItems = await dependencies.purchaseOrderItems.createMany(createdItems.map((item) => ({ ...item, purchaseOrderId: created.id })), transaction);
      const result = { ...created, items: insertedItems };
      await recordAudit(dependencies, { organizationId: actor.organizationId ?? input.restaurantId, workspaceId: actor.workspaceId ?? null, restaurantId: input.restaurantId, outletId: input.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'PURCHASE_ORDER_CREATED' as any, domain: 'PROCUREMENT' as any, resourceType: 'PURCHASE_ORDER', resourceId: created.id, scopeType: 'OUTLET', scopeId: input.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, afterState: result }, transaction);
      return result;
    })),
    updatePurchaseOrder: async (id: string, input: PurchaseOrderUpdateInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => {
      const current = await dependencies.purchaseOrders.findById(id, transaction);
      if (!current) throw new AppError('NOT_FOUND', 'Purchase order not found', 404);
      if (current.status !== 'DRAFT') throw validationError('Only draft purchase orders can be edited through the generic update endpoint.');
      if (input.outletId && input.outletId !== current.outletId) await tenantCheck(dependencies, current.restaurantId, input.outletId);
      if (input.supplierId) await supplierCheck(dependencies, input.supplierId, current.restaurantId, transaction);
      const itemsInput: PurchaseOrderItemInput[] = input.items ?? await dependencies.purchaseOrderItems.listByPurchaseOrder(id, transaction).then((items) => items.map((item) => ({ inventoryItemId: item.inventoryItemId, unitId: item.unitId, orderedQuantity: item.orderedQuantity, unitCost: item.unitCost, discountAmount: item.discountAmount, taxAmount: item.taxAmount, notes: item.notes })));
      const nextItems: Array<Omit<PurchaseOrderItem, 'id' | 'createdAt' | 'updatedAt'>> = [];
      for (const itemInput of itemsInput) {
        if (compareQuantity(itemInput.orderedQuantity, '0') <= 0) throw validationError('orderedQuantity must be positive.');
        if (compareMoney(itemInput.unitCost, '0') < 0) throw validationError('unitCost must be non-negative.');
        const inventoryItem = await inventoryItemCheck(dependencies, itemInput.inventoryItemId, current.restaurantId, transaction);
        const unit = await inventoryUnitCheck(dependencies, itemInput.unitId, current.restaurantId, transaction);
        if ((inventoryItem as any).unitId && (inventoryItem as any).unitId !== unit.id) throw validationError('Purchase order unit must match the inventory item unit.');
        const totals = calculatePurchaseOrderItemTotals(itemInput);
        nextItems.push({ purchaseOrderId: id, inventoryItemId: inventoryItem.id, descriptionSnapshot: inventoryItem.name, skuSnapshot: inventoryItem.sku ?? null, unitId: unit.id, orderedQuantity: itemInput.orderedQuantity, receivedQuantity: '0', unitCost: itemInput.unitCost, discountAmount: totals.discountAmount, taxAmount: totals.taxAmount, totalAmount: totals.totalAmount, notes: itemInput.notes ?? null });
      }
      const subtotal = nextItems.reduce((sum, item) => addMoney([sum, multiplyMoney(item.unitCost, item.orderedQuantity)]), '0.00');
      const discountAmount = nextItems.reduce((sum, item) => addMoney([sum, item.discountAmount]), '0.00');
      const taxAmount = nextItems.reduce((sum, item) => addMoney([sum, item.taxAmount]), '0.00');
      const shippingAmount = input.shippingAmount != null ? input.shippingAmount : current.shippingAmount;
      if (compareMoney(shippingAmount, '0') < 0) throw validationError('shippingAmount must be non-negative.');
      const totalAmount = calculateGrandTotal({ subtotal, discountAmount, taxAmount, shippingAmount });
      const updated = await dependencies.purchaseOrders.update(id, { outletId: input.outletId ?? current.outletId, supplierId: input.supplierId ?? current.supplierId, orderDate: input.orderDate ?? current.orderDate, expectedDeliveryDate: input.expectedDeliveryDate !== undefined ? input.expectedDeliveryDate : current.expectedDeliveryDate, currencyCode: input.currencyCode ?? current.currencyCode, subtotal, discountAmount, taxAmount, shippingAmount, totalAmount, notes: input.notes !== undefined ? input.notes : current.notes, termsAndConditions: input.termsAndConditions !== undefined ? input.termsAndConditions : current.termsAndConditions }, transaction);
      if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to update purchase order.', 503);
      const replacedItems = await dependencies.purchaseOrderItems.replaceForPurchaseOrder(id, nextItems, transaction);
      const result = { ...updated, items: replacedItems };
      await recordAudit(dependencies, { organizationId: actor.organizationId ?? current.restaurantId, workspaceId: actor.workspaceId ?? null, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'PURCHASE_ORDER_UPDATED' as any, domain: 'PROCUREMENT' as any, resourceType: 'PURCHASE_ORDER', resourceId: current.id, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, beforeState: current, afterState: result }, transaction);
      return result;
    }),
    submitPurchaseOrder: async (id: string, _input: SubmitPurchaseOrderInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => idempotentCommand(dependencies, { restaurantId: (await dependencies.purchaseOrders.findById(id, transaction))?.restaurantId ?? '', outletId: (await dependencies.purchaseOrders.findById(id, transaction))?.outletId ?? null, requestPayload: { id }, idempotencyKey: _input.idempotencyKey }, transaction, async () => {
      const current = await dependencies.purchaseOrders.findById(id, transaction); if (!current) throw new AppError('NOT_FOUND', 'Purchase order not found', 404); if (!canTransitionPurchaseOrderStatus(current.status, 'SUBMITTED')) throw validationError('Invalid purchase order transition.'); const updated = await dependencies.purchaseOrders.update(id, { status: 'SUBMITTED' }, transaction); if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to submit purchase order.', 503); await recordAudit(dependencies, { organizationId: actor.organizationId ?? current.restaurantId, workspaceId: actor.workspaceId ?? null, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'PURCHASE_ORDER_SUBMITTED' as any, domain: 'PROCUREMENT' as any, resourceType: 'PURCHASE_ORDER', resourceId: current.id, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, beforeState: current, afterState: updated }, transaction); return updated; })),
    approvePurchaseOrder: async (id: string, _input: ApprovePurchaseOrderInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => idempotentCommand(dependencies, { restaurantId: (await dependencies.purchaseOrders.findById(id, transaction))?.restaurantId ?? '', outletId: (await dependencies.purchaseOrders.findById(id, transaction))?.outletId ?? null, requestPayload: { id }, idempotencyKey: _input.idempotencyKey }, transaction, async () => {
      const current = await dependencies.purchaseOrders.findById(id, transaction); if (!current) throw new AppError('NOT_FOUND', 'Purchase order not found', 404); if (!canTransitionPurchaseOrderStatus(current.status, 'APPROVED')) throw validationError('Invalid purchase order transition.'); const updated = await dependencies.purchaseOrders.update(id, { status: 'APPROVED', approvedByUserId: actor.authenticatedUserId ?? null, approvedAt: new Date() }, transaction); if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to approve purchase order.', 503); await recordAudit(dependencies, { organizationId: actor.organizationId ?? current.restaurantId, workspaceId: actor.workspaceId ?? null, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'PURCHASE_ORDER_APPROVED' as any, domain: 'PROCUREMENT' as any, resourceType: 'PURCHASE_ORDER', resourceId: current.id, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, beforeState: current, afterState: updated }, transaction); return updated; })),
    rejectPurchaseOrder: async (id: string, input: RejectPurchaseOrderInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => idempotentCommand(dependencies, { restaurantId: (await dependencies.purchaseOrders.findById(id, transaction))?.restaurantId ?? '', outletId: (await dependencies.purchaseOrders.findById(id, transaction))?.outletId ?? null, requestPayload: { id, reason: input.reason }, idempotencyKey: input.idempotencyKey }, transaction, async () => {
      const current = await dependencies.purchaseOrders.findById(id, transaction); if (!current) throw new AppError('NOT_FOUND', 'Purchase order not found', 404); if (!input.reason?.trim()) throw validationError('Rejection reason is required.'); if (!canTransitionPurchaseOrderStatus(current.status, 'REJECTED')) throw validationError('Invalid purchase order transition.'); const updated = await dependencies.purchaseOrders.update(id, { status: 'REJECTED', rejectionReason: input.reason }, transaction); if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to reject purchase order.', 503); await recordAudit(dependencies, { organizationId: actor.organizationId ?? current.restaurantId, workspaceId: actor.workspaceId ?? null, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'PURCHASE_ORDER_REJECTED' as any, domain: 'PROCUREMENT' as any, resourceType: 'PURCHASE_ORDER', resourceId: current.id, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, beforeState: current, afterState: updated }, transaction); return updated; })),
    cancelPurchaseOrder: async (id: string, input: CancelPurchaseOrderInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => idempotentCommand(dependencies, { restaurantId: (await dependencies.purchaseOrders.findById(id, transaction))?.restaurantId ?? '', outletId: (await dependencies.purchaseOrders.findById(id, transaction))?.outletId ?? null, requestPayload: { id, reason: input.reason }, idempotencyKey: input.idempotencyKey }, transaction, async () => {
      const current = await dependencies.purchaseOrders.findById(id, transaction); if (!current) throw new AppError('NOT_FOUND', 'Purchase order not found', 404); if (!input.reason?.trim()) throw validationError('Cancellation reason is required.'); if (!canTransitionPurchaseOrderStatus(current.status, 'CANCELLED')) throw validationError('Invalid purchase order transition.'); const updated = await dependencies.purchaseOrders.update(id, { status: 'CANCELLED', cancelledByUserId: actor.authenticatedUserId ?? null, cancelledAt: new Date(), cancellationReason: input.reason }, transaction); if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to cancel purchase order.', 503); await recordAudit(dependencies, { organizationId: actor.organizationId ?? current.restaurantId, workspaceId: actor.workspaceId ?? null, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'PURCHASE_ORDER_CANCELLED' as any, domain: 'PROCUREMENT' as any, resourceType: 'PURCHASE_ORDER', resourceId: current.id, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, beforeState: current, afterState: updated }, transaction); return updated; })),
    listGoodsReceipts: (query: GoodsReceiptListQuery) => dependencies.goodsReceipts.list(query),
    getGoodsReceipt: async (id: string) => { const receipt = await dependencies.goodsReceipts.findById(id); if (!receipt) throw new AppError('NOT_FOUND', 'Goods receipt not found', 404); const items = await dependencies.goodsReceiptItems.listByGoodsReceipt(id); return { ...receipt, items }; },
    createGoodsReceipt: async (input: GoodsReceiptCreateInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => idempotentCommand(dependencies, { restaurantId: input.restaurantId, outletId: input.outletId, requestPayload: { ...input, idempotencyKey: undefined }, idempotencyKey: input.idempotencyKey }, transaction, async () => {
      await tenantCheck(dependencies, input.restaurantId, input.outletId);
      const purchaseOrder = await dependencies.purchaseOrders.findById(input.purchaseOrderId, transaction);
      if (!purchaseOrder) throw new AppError('NOT_FOUND', 'Purchase order not found', 404);
      if (purchaseOrder.restaurantId !== input.restaurantId || purchaseOrder.outletId !== input.outletId) throw validationError('Purchase order must belong to the goods receipt restaurant and outlet.');
      if (!['APPROVED', 'PARTIALLY_RECEIVED'].includes(purchaseOrder.status)) throw validationError('Goods receipt can only reference approved or partially received purchase orders.');
      if (!input.items?.length) throw validationError('At least one goods receipt item is required.');
      const purchaseOrderItems = await dependencies.purchaseOrderItems.listByPurchaseOrder(purchaseOrder.id, transaction);
      const itemMap = new Map(purchaseOrderItems.map((item) => [item.id, item]));
      const createdItems: Array<Omit<GoodsReceiptItem, 'id' | 'createdAt' | 'updatedAt'>> = [];
      const receivedPurchaseOrderItemIds = new Set<string>();
      for (const itemInput of input.items) {
        const poItem = itemMap.get(itemInput.purchaseOrderItemId);
        if (!poItem) throw validationError('Receipt item must reference a purchase order item from the same purchase order.');
        if (receivedPurchaseOrderItemIds.has(poItem.id)) throw validationError('A purchase order item can only appear once in a goods receipt.');
        receivedPurchaseOrderItemIds.add(poItem.id);
        if (poItem.inventoryItemId !== itemInput.inventoryItemId) throw validationError('Receipt inventory item must match the purchase order item.');
        if (compareQuantity(itemInput.receivedQuantity, '0') < 0 || compareQuantity(itemInput.acceptedQuantity, '0') < 0 || compareQuantity(itemInput.rejectedQuantity, '0') < 0) throw validationError('Receipt quantities cannot be negative.');
        if (compareQuantity(addQuantity([itemInput.acceptedQuantity, itemInput.rejectedQuantity]), itemInput.receivedQuantity) !== 0) throw validationError('acceptedQuantity plus rejectedQuantity must equal receivedQuantity.');
        const remaining = subtractQuantity(poItem.orderedQuantity, poItem.receivedQuantity);
        if (compareQuantity(itemInput.acceptedQuantity, remaining) > 0) throw validationError('Over-receipt is not allowed.');
        createdItems.push({ goodsReceiptId: '', purchaseOrderItemId: poItem.id, inventoryItemId: poItem.inventoryItemId, orderedQuantitySnapshot: poItem.orderedQuantity, receivedQuantity: itemInput.receivedQuantity, acceptedQuantity: itemInput.acceptedQuantity, rejectedQuantity: itemInput.rejectedQuantity, unitCost: itemInput.unitCost, batchNumber: itemInput.batchNumber ?? null, lotNumber: itemInput.lotNumber ?? null, expiryDate: itemInput.expiryDate ?? null, rejectionReason: itemInput.rejectionReason ?? null, notes: itemInput.notes ?? null });
      }
      const receiptSettings = await dependencies.settings.findRestaurantSettings(input.restaurantId);
      const numberConfig = resolveNumbering({ prefix: 'GRN-', startingNumber: 1 }, receiptSettings?.orderNumberConfiguration ?? null, receiptSettings?.timezone ?? 'UTC');
      const receiptNumber = `GRN-${String(await dependencies.goodsReceiptCounters.allocateNextNumber({ ...numberConfig, restaurantId: input.restaurantId }, transaction)).padStart(6, '0')}`;
      const created = await dependencies.goodsReceipts.create({ ...input, receiptNumber, status: 'DRAFT', receivedByUserId: actor.authenticatedUserId ?? input.restaurantId } as never, transaction);
      const receiptItems = await dependencies.goodsReceiptItems.createMany(createdItems.map((item) => ({ ...item, goodsReceiptId: created.id })), transaction);
      const result = { ...created, items: receiptItems };
      await recordAudit(dependencies, { organizationId: actor.organizationId ?? input.restaurantId, workspaceId: actor.workspaceId ?? null, restaurantId: input.restaurantId, outletId: input.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'GOODS_RECEIPT_CREATED' as any, domain: 'PROCUREMENT' as any, resourceType: 'GOODS_RECEIPT', resourceId: created.id, scopeType: 'OUTLET', scopeId: input.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, afterState: result }, transaction);
      return result;
    })),
    postGoodsReceipt: async (id: string, _input: PostGoodsReceiptInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => idempotentCommand(dependencies, { restaurantId: (await dependencies.goodsReceipts.findById(id, transaction))?.restaurantId ?? '', outletId: (await dependencies.goodsReceipts.findById(id, transaction))?.outletId ?? null, requestPayload: { id }, idempotencyKey: _input.idempotencyKey }, transaction, async () => {
      const current = await dependencies.goodsReceipts.findById(id, transaction); if (!current) throw new AppError('NOT_FOUND', 'Goods receipt not found', 404); if (!canTransitionReceiptStatus(current.status, 'POSTED')) throw validationError('Invalid goods receipt transition.'); const items = await dependencies.goodsReceiptItems.listByGoodsReceipt(id, transaction); const po = await dependencies.purchaseOrders.findById(current.purchaseOrderId, transaction); if (!po) throw new AppError('NOT_FOUND', 'Purchase order not found', 404); const poItems = await dependencies.purchaseOrderItems.listByPurchaseOrder(po.id, transaction); const poItemMap = new Map(poItems.map((item) => [item.id, item])); const acceptedByPurchaseOrderItem = new Map<string, string>(); for (const item of items) { const poItem = poItemMap.get(item.purchaseOrderItemId); if (!poItem) throw validationError('Receipt item must reference purchase order items from the same purchase order.'); acceptedByPurchaseOrderItem.set(poItem.id, addQuantity([acceptedByPurchaseOrderItem.get(poItem.id) ?? '0', item.acceptedQuantity])); } for (const [poItemId, acceptedQuantity] of acceptedByPurchaseOrderItem) { const poItem = poItemMap.get(poItemId)!; if (compareQuantity(addQuantity([poItem.receivedQuantity, acceptedQuantity]), poItem.orderedQuantity) > 0) throw validationError('Over-receipt is not allowed.'); }
      for (const [poItemId, acceptedQuantity] of acceptedByPurchaseOrderItem) { const poItem = poItemMap.get(poItemId)!; await dependencies.purchaseOrderItems.updateReceivedQuantity(poItem.id, addQuantity([poItem.receivedQuantity, acceptedQuantity]), transaction); }
      const stockMovements = await receiveGoodsReceiptStock(dependencies, current, items, actor, transaction);
      const updated = await dependencies.goodsReceipts.update(id, { status: 'POSTED' }, transaction); if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to post goods receipt.', 503); const refreshedPurchaseOrder = await refreshPurchaseOrderState(dependencies, po.id, transaction); const result = { ...updated, items };
      await recordAudit(dependencies, { organizationId: actor.organizationId ?? current.restaurantId, workspaceId: actor.workspaceId ?? null, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'GOODS_RECEIPT_POSTED' as any, domain: 'PROCUREMENT' as any, resourceType: 'GOODS_RECEIPT', resourceId: current.id, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, beforeState: current, afterState: { receipt: result, purchaseOrder: refreshedPurchaseOrder, stockMovements } }, transaction);
      return result;
    })),
    cancelGoodsReceipt: async (id: string, _input: CancelGoodsReceiptInput, actor: RequestActorContext) => dependencies.sequelize.transaction(async (transaction) => idempotentCommand(dependencies, { restaurantId: (await dependencies.goodsReceipts.findById(id, transaction))?.restaurantId ?? '', outletId: (await dependencies.goodsReceipts.findById(id, transaction))?.outletId ?? null, requestPayload: { id, reason: _input.reason }, idempotencyKey: _input.idempotencyKey }, transaction, async () => {
      const current = await dependencies.goodsReceipts.findById(id, transaction); if (!current) throw new AppError('NOT_FOUND', 'Goods receipt not found', 404); if (!canTransitionReceiptStatus(current.status, 'CANCELLED')) throw validationError('Invalid goods receipt transition.'); const receiptItems = await dependencies.goodsReceiptItems.listByGoodsReceipt(id, transaction); const po = await dependencies.purchaseOrders.findById(current.purchaseOrderId, transaction); if (!po) throw new AppError('NOT_FOUND', 'Purchase order not found', 404); if (current.status === 'POSTED') { await reverseGoodsReceiptStock(dependencies, current, receiptItems, actor, transaction); const poItems = await dependencies.purchaseOrderItems.listByPurchaseOrder(po.id, transaction); const poItemMap = new Map(poItems.map((item) => [item.id, item])); for (const item of receiptItems) { const poItem = poItemMap.get(item.purchaseOrderItemId); if (!poItem) throw validationError('Receipt item must reference purchase order items from the same purchase order.'); const nextReceived = subtractQuantity(poItem.receivedQuantity, item.acceptedQuantity); if (compareQuantity(nextReceived, '0') < 0) throw validationError('Cannot cancel receipt because it would make purchase order item receipts negative.'); await dependencies.purchaseOrderItems.updateReceivedQuantity(poItem.id, nextReceived, transaction); } const refreshedPurchaseOrder = await refreshPurchaseOrderState(dependencies, po.id, transaction); await recordAudit(dependencies, { organizationId: actor.organizationId ?? current.restaurantId, workspaceId: actor.workspaceId ?? null, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'GOODS_RECEIPT_CANCELLED' as any, domain: 'PROCUREMENT' as any, resourceType: 'GOODS_RECEIPT', resourceId: current.id, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, beforeState: current, afterState: { status: 'CANCELLED', purchaseOrder: refreshedPurchaseOrder } }, transaction); } const updated = await dependencies.goodsReceipts.update(id, { status: 'CANCELLED', notes: current.notes }, transaction); if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to cancel goods receipt.', 503); return updated; })),
    listSupplierPurchaseHistory: (supplierId: string, query: Omit<PurchaseOrderListQuery, 'supplierId'>) => dependencies.purchaseOrders.list({ ...query, supplierId }),
  };
}
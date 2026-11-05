import { createHash } from 'node:crypto';
import { Op, Transaction } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { AuditService } from '../../audit/application/audit-service';
import { OrderModel } from '../../orders/infrastructure/models';
import { OrganizationModel, OutletModel, RestaurantModel, WorkspaceModel } from '../../tenancy/infrastructure/models';
import { RequestActorContext } from '../../orders/domain/entities';
import { InventoryConsumptionLineModel, InventoryConsumptionModel, InventoryConsumptionReversalLineModel, InventoryConsumptionReversalModel } from '../infrastructure/recipe-models';
import { StockBalanceModel, StockMovementModel } from '../infrastructure/models';
import { addDecimal, compareDecimal, multiplyDecimal, subtractDecimal, weightedAverageCost } from './services';

interface ReversalComponent {
  quantity: string;
  unitCode: string;
}

export function createOrderConsumptionReversal(audit: AuditService) {
  return async (
    orderId: string,
    actor: RequestActorContext,
    transaction: Transaction,
    options: { expectedOrderStatus?: 'CANCELLED' | 'COMPLETED'; allowMissingConsumption?: boolean } = {},
  ): Promise<InventoryConsumptionReversalModel | null> => {
    const order = await OrderModel.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!order) throw new AppError('NOT_FOUND', 'Order not found.', 404);
    const expectedOrderStatus = options.expectedOrderStatus ?? 'CANCELLED';
    if (order.status !== expectedOrderStatus) {
      throw new AppError('BUSINESS_RULE_VIOLATION', 'Inventory consumption cannot be reversed from the current order status.', 409);
    }
    if (actor.organizationId !== order.organizationId ||
        actor.workspaceId !== order.workspaceId ||
        actor.restaurantId !== order.restaurantId ||
        actor.outletId !== order.outletId) {
      throw new AppError('FORBIDDEN', 'Inventory reversal actor scope does not match the order.', 403);
    }
    const outlet = order.outletId ? await OutletModel.findOne({
      where: { id: order.outletId, restaurantId: order.restaurantId },
      transaction,
      lock: transaction.LOCK.SHARE,
    }) : null;
    const restaurant = await RestaurantModel.findOne({
      where: { id: order.restaurantId, workspaceId: order.workspaceId },
      transaction,
      lock: transaction.LOCK.SHARE,
    });
    const workspace = await WorkspaceModel.findOne({
      where: { id: order.workspaceId, organizationId: order.organizationId },
      transaction,
      lock: transaction.LOCK.SHARE,
    });
    const organization = await OrganizationModel.findByPk(order.organizationId, { transaction, lock: transaction.LOCK.SHARE });
    if ((order.outletId && !outlet) || !restaurant || !workspace || !organization) {
      throw new AppError('RESOURCE_CONFLICT', 'Order tenant, restaurant, and outlet ownership do not match.', 409);
    }

    const consumption = await InventoryConsumptionModel.findOne({
      where: { orderId: order.id },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!consumption) {
      if (options.allowMissingConsumption) return null;
      throw new AppError('RESOURCE_CONFLICT', 'The order has no completed inventory consumption.', 409);
    }
    if (!order.outletId) throw new AppError('BUSINESS_RULE_VIOLATION', 'Inventory reversal requires an order outlet.', 409);
    if (consumption.status !== 'COMPLETED' ||
        consumption.organizationId !== order.organizationId ||
        consumption.workspaceId !== order.workspaceId ||
        consumption.restaurantId !== order.restaurantId ||
        consumption.outletId !== order.outletId) {
      throw new AppError('RESOURCE_CONFLICT', 'Original inventory consumption does not match the order scope.', 409);
    }

    const priorReversal = await InventoryConsumptionReversalModel.findOne({
      where: { consumptionId: consumption.id },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (priorReversal) throw new AppError('RESOURCE_CONFLICT', 'Inventory consumption has already been reversed.', 409);

    const lines = await InventoryConsumptionLineModel.findAll({
      where: { consumptionId: consumption.id },
      order: [['inventoryItemId', 'ASC'], ['id', 'ASC']],
      transaction,
      lock: transaction.LOCK.SHARE,
    });
    if (lines.length === 0) throw new AppError('RESOURCE_CONFLICT', 'Original inventory consumption has no lines to reverse.', 409);

    const components = new Map<string, ReversalComponent>();
    for (const line of lines) {
      const current = components.get(line.inventoryItemId);
      if (current && current.unitCode !== line.consumedUnitCode) {
        throw new AppError('RESOURCE_CONFLICT', 'Consumption lines for an inventory item have inconsistent units.', 409);
      }
      components.set(line.inventoryItemId, {
        quantity: current ? addDecimal(current.quantity, line.consumedQuantity) : line.consumedQuantity,
        unitCode: line.consumedUnitCode,
      });
    }

    const originalMovements = await StockMovementModel.findAll({
      where: {
        restaurantId: order.restaurantId,
        outletId: order.outletId,
        referenceType: 'ORDER',
        referenceId: order.id,
        movementType: 'SALE_CONSUMPTION',
        inventoryItemId: { [Op.in]: [...components.keys()] },
      },
      order: [['inventoryItemId', 'ASC'], ['id', 'ASC']],
      transaction,
      lock: transaction.LOCK.SHARE,
    });
    const movementByItem = new Map<string, StockMovementModel>();
    for (const movement of originalMovements) {
      if (movementByItem.has(movement.inventoryItemId)) {
        throw new AppError('RESOURCE_CONFLICT', 'Original sale contains duplicate movement rows for an inventory item.', 409);
      }
      const component = components.get(movement.inventoryItemId);
      if (!component || compareDecimal(movement.quantity, component.quantity) !== 0 || movement.unitCost === null) {
        throw new AppError('RESOURCE_CONFLICT', 'Original sale movement does not match the persisted consumption snapshot.', 409);
      }
      movementByItem.set(movement.inventoryItemId, movement);
    }
    if (movementByItem.size !== components.size) {
      throw new AppError('RESOURCE_CONFLICT', 'Original sale movements are incomplete for this consumption.', 409);
    }

    const requestHash = createHash('sha256').update(JSON.stringify(lines.map((line) => ({
      consumptionLineId: line.id,
      inventoryItemId: line.inventoryItemId,
      quantity: line.consumedQuantity,
      unitCode: line.consumedUnitCode,
    })))).digest('hex');
    const idempotencyKey = `consumption-reversal:${consumption.id}`;
    const reversal = await InventoryConsumptionReversalModel.create({
      organizationId: order.organizationId,
      workspaceId: order.workspaceId,
      restaurantId: order.restaurantId,
      outletId: order.outletId,
      orderId: order.id,
      consumptionId: consumption.id,
      status: 'REVERSED',
      idempotencyKey,
      requestHash,
      createdBy: actor.authenticatedUserId ?? null,
    }, { transaction });

    for (const inventoryItemId of [...components.keys()].sort()) {
      const component = components.get(inventoryItemId)!;
      const originalMovement = movementByItem.get(inventoryItemId)!;
      const balance = await StockBalanceModel.findOne({
        where: { inventoryItemId, outletId: order.outletId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!balance) throw new AppError('RESOURCE_CONFLICT', 'Stock balance for an original consumption line no longer exists.', 409);

      const before = balance.quantityOnHand;
      const after = addDecimal(before, component.quantity);
      if (compareDecimal(after, balance.quantityReserved) < 0) {
        throw new AppError('RESOURCE_CONFLICT', 'Restored stock would be below the quantity reserved at this outlet.', 409);
      }
      const nextAverageCost = weightedAverageCost(
        before,
        balance.averageCost,
        component.quantity,
        originalMovement.unitCost!,
      );
      await balance.update({
        quantityOnHand: after,
        quantityAvailable: subtractDecimal(after, balance.quantityReserved),
        averageCost: nextAverageCost,
        lastMovementAt: new Date(),
        version: balance.version + 1,
      }, { transaction });
      await StockMovementModel.create({
        restaurantId: order.restaurantId,
        outletId: order.outletId,
        inventoryItemId,
        movementType: 'SALE_CONSUMPTION_REVERSAL',
        quantity: component.quantity,
        unitCost: originalMovement.unitCost,
        totalCost: multiplyDecimal(component.quantity, originalMovement.unitCost!),
        balanceBefore: before,
        balanceAfter: after,
        referenceType: 'ORDER_CONSUMPTION_REVERSAL',
        referenceId: reversal.id,
        reason: `Sale consumption reversal for ${order.orderNumber}`,
        notes: `orderId=${order.id}; consumptionId=${consumption.id}`,
        batchNumber: null,
        lotNumber: null,
        expiryDate: null,
        idempotencyKey: `${idempotencyKey}:${inventoryItemId}`,
        actorUserId: actor.authenticatedUserId ?? null,
      }, { transaction });
    }

    await InventoryConsumptionReversalLineModel.bulkCreate(lines.map((line) => ({
      reversalId: reversal.id,
      consumptionLineId: line.id,
      inventoryItemId: line.inventoryItemId,
      reversedQuantity: line.consumedQuantity,
      unitCode: line.consumedUnitCode,
    })), { transaction });
    await audit.record({
      organizationId: order.organizationId,
      workspaceId: order.workspaceId,
      restaurantId: order.restaurantId,
      outletId: order.outletId,
      actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS',
      actorUserId: actor.authenticatedUserId ?? null,
      sessionId: actor.sessionId ?? null,
      requestId: actor.requestId ?? null,
      action: 'INVENTORY_SALE_CONSUMPTION_REVERSED',
      domain: 'INVENTORY',
      resourceType: 'INVENTORY_CONSUMPTION_REVERSAL',
      resourceId: reversal.id,
      scopeType: 'OUTLET',
      scopeId: order.outletId,
      status: 'SUCCESS',
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
      metadata: {
        orderId: order.id,
        consumptionId: consumption.id,
        reversalId: reversal.id,
        orderNumber: order.orderNumber,
        lineCount: lines.length,
        inventoryItemCount: components.size,
      },
    }, { transaction });
    return reversal;
  };
}

import { createHash } from 'node:crypto';
import { Op, Transaction } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { AuditService } from '../../audit/application/audit-service';
import { RequestActorContext, Order } from '../../orders/domain/entities';
import { compareDecimal, multiplyDecimal, subtractDecimal } from './services';
import { RecipeConsumptionService, buildRecipeView } from './recipes';
import { InventoryItemModel, InventoryUnitModel, StockBalanceModel, StockMovementModel } from '../infrastructure/models';
import { InventoryConsumptionLineModel, InventoryConsumptionModel, InventoryRecipeModel } from '../infrastructure/recipe-models';

const SCALE = 1_000_000n;

function parseFixed(value: string): bigint {
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * SCALE + BigInt(fraction.padEnd(6, '0'));
}

function formatFixed(value: bigint): string {
  const whole = value / SCALE;
  const fraction = `${value % SCALE}`.padStart(6, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : `${whole}`;
}

function divideBaseByUnitFactor(baseQuantity: string, factor: string): string {
  return formatFixed((parseFixed(baseQuantity) * SCALE) / parseFixed(factor));
}

export function createCompletedOrderConsumption(audit: AuditService) {
  const calculator = new RecipeConsumptionService();

  return async (order: Order, actor: RequestActorContext, transaction: Transaction): Promise<void> => {
    if (!order.outletId) throw new AppError('BUSINESS_RULE_VIOLATION', 'Inventory consumption requires an order outlet.', 409);
    const existing = await InventoryConsumptionModel.findOne({ where: { orderId: order.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (existing) {
      if (existing.restaurantId !== order.restaurantId || existing.outletId !== order.outletId) {
        throw new AppError('RESOURCE_CONFLICT', 'Existing inventory consumption does not match the order scope.', 409);
      }
      throw new AppError('RESOURCE_CONFLICT', 'Inventory consumption already exists for this order.', 409);
    }

    const orderItems = order.items ?? [];
    if (orderItems.length === 0) throw new AppError('BUSINESS_RULE_VIOLATION', 'An order without items cannot be completed.', 409);
    const saleDate = (order.completedAt ?? new Date()).toISOString().slice(0, 10);
    const snapshots: Array<{
      orderItemId: string; menuItemId: string; menuItemName: string; recipeId: string; recipeVersion: number;
      recipeName: string; recipeComponentId: string; inventoryItemId: string; inventoryItemName: string;
      sku: string; soldQuantity: string; sourceQuantity: string; sourceUnitCode: string; sourceUnitSymbol: string | null;
      conversionFactor: string; wastePercent: string; convertedQuantity: string; convertedUnitCode: string;
      consumedQuantity: string; consumedUnitCode: string;
    }> = [];
    const totals = new Map<string, { quantity: string; itemName: string; sku: string }>();
    const unitFactors = new Map<string, { rootCode: string; itemUnitCode: string; factor: string }>();

    for (const orderItem of orderItems) {
      if (!orderItem.menuItemId) throw new AppError('BUSINESS_RULE_VIOLATION', `Order item "${orderItem.name}" is not linked to a menu item and has no consumable recipe.`, 409);
      const recipe = await InventoryRecipeModel.findOne({
        where: {
          restaurantId: order.restaurantId,
          outletId: order.outletId,
          menuItemId: orderItem.menuItemId,
          status: 'ACTIVE',
          [Op.and]: [
            { [Op.or]: [{ effectiveFrom: null }, { effectiveFrom: { [Op.lte]: saleDate } }] },
            { [Op.or]: [{ effectiveTo: null }, { effectiveTo: { [Op.gte]: saleDate } }] },
          ],
        },
        order: [['version', 'DESC'], ['id', 'ASC']],
        transaction,
        lock: transaction.LOCK.SHARE,
      });
      if (!recipe) throw new AppError('BUSINESS_RULE_VIOLATION', `No active recipe is effective for "${orderItem.name}" at the sale date.`, 409);
      const recipeView = await buildRecipeView(recipe, transaction);
      const preview = calculator.calculate(recipeView, `${orderItem.quantity}`);
      for (const [componentIndex, line] of preview.lines.entries()) {
        const component = recipeView.components[componentIndex];
        if (!component || component.inventoryItemId !== line.inventoryItemId) {
          throw new AppError('DATABASE_ERROR', 'Recipe consumption calculation returned an unknown component.', 500);
        }
        const item = await InventoryItemModel.findOne({
          where: { id: line.inventoryItemId, restaurantId: order.restaurantId, status: 'ACTIVE' },
          transaction,
          lock: transaction.LOCK.SHARE,
        });
        if (!item || (item.outletId && item.outletId !== order.outletId)) {
          throw new AppError('BUSINESS_RULE_VIOLATION', `Recipe inventory item "${line.itemName}" is unavailable at this outlet.`, 409);
        }
        let unitFactor = unitFactors.get(item.id);
        if (!unitFactor) {
          const itemUnit = await InventoryUnitModel.findOne({
            where: { id: item.unitId, restaurantId: order.restaurantId, status: 'ACTIVE' },
            transaction,
            lock: transaction.LOCK.SHARE,
          });
          if (!itemUnit) throw new AppError('DATABASE_ERROR', `Inventory unit for "${item.name}" could not be loaded.`, 500);
          let current = itemUnit;
          let factor = SCALE;
          const visited = new Set<string>();
          for (let step = 0; current.baseUnitCode && step < 8; step += 1) {
            if (visited.has(current.code)) throw new AppError('BUSINESS_RULE_VIOLATION', 'Inventory unit conversion contains a cycle.', 409);
            visited.add(current.code);
            factor = (factor * parseFixed(current.conversionFactor)) / SCALE;
            const next = await InventoryUnitModel.findOne({
              where: { restaurantId: order.restaurantId, code: current.baseUnitCode, status: 'ACTIVE' },
              transaction,
              lock: transaction.LOCK.SHARE,
            });
            if (!next || next.unitType !== itemUnit.unitType) throw new AppError('BUSINESS_RULE_VIOLATION', `Inventory unit conversion for "${item.name}" is invalid.`, 409);
            current = next;
          }
          if (current.baseUnitCode) throw new AppError('BUSINESS_RULE_VIOLATION', `Inventory unit conversion for "${item.name}" is too long.`, 409);
          unitFactor = { rootCode: current.code, itemUnitCode: itemUnit.code, factor: formatFixed(factor) };
          unitFactors.set(item.id, unitFactor);
        }
        if (unitFactor.rootCode !== component.baseUnit) {
          throw new AppError('BUSINESS_RULE_VIOLATION', `Recipe unit for "${item.name}" is incompatible with the stock unit.`, 409);
        }
        const consumedQuantity = divideBaseByUnitFactor(line.requiredBaseQuantity, unitFactor.factor);
        if (compareDecimal(consumedQuantity, 0) <= 0) {
          throw new AppError('BUSINESS_RULE_VIOLATION', `Calculated consumption for "${item.name}" is below the supported stock precision.`, 409);
        }
        const total = totals.get(item.id);
        totals.set(item.id, {
          quantity: total ? formatFixed(parseFixed(total.quantity) + parseFixed(consumedQuantity)) : consumedQuantity,
          itemName: item.name,
          sku: item.sku,
        });
        snapshots.push({
          orderItemId: orderItem.id,
          menuItemId: recipe.menuItemId,
          menuItemName: recipeView.menuItemName,
          recipeId: recipe.id,
          recipeVersion: recipe.version,
          recipeName: recipe.name,
          recipeComponentId: component.id,
          inventoryItemId: item.id,
          inventoryItemName: item.name,
          sku: item.sku,
          soldQuantity: `${orderItem.quantity}`,
          sourceQuantity: component.quantity,
          sourceUnitCode: component.unit.code,
          sourceUnitSymbol: component.unit.symbol,
          conversionFactor: component.unit.conversionFactor,
          wastePercent: component.wastePercent,
          convertedQuantity: line.requiredQuantity,
          convertedUnitCode: line.unit.code,
          consumedQuantity,
          consumedUnitCode: unitFactor.itemUnitCode,
        });
      }
    }

    const requestHash = createHash('sha256').update(JSON.stringify({
      orderId: order.id,
      items: orderItems.map((item) => ({ id: item.id, menuItemId: item.menuItemId, quantity: item.quantity })),
      recipes: snapshots.map((line) => ({ orderItemId: line.orderItemId, recipeId: line.recipeId, recipeVersion: line.recipeVersion, componentId: line.recipeComponentId, quantity: line.consumedQuantity })),
    })).digest('hex');
    const consumption = await InventoryConsumptionModel.create({
      organizationId: order.organizationId,
      workspaceId: order.workspaceId,
      restaurantId: order.restaurantId,
      outletId: order.outletId,
      orderId: order.id,
      status: 'COMPLETED',
      idempotencyKey: `order:${order.id}`,
      requestHash,
      createdBy: actor.authenticatedUserId ?? null,
    }, { transaction });

    for (const inventoryItemId of [...totals.keys()].sort()) {
      const total = totals.get(inventoryItemId)!;
      const balance = await StockBalanceModel.findOne({
        where: { inventoryItemId, outletId: order.outletId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!balance || compareDecimal(balance.quantityAvailable, total.quantity) < 0) {
        throw new AppError('BUSINESS_RULE_VIOLATION', `Insufficient available stock for "${total.itemName}".`, 409, {
          inventoryItemId: [`Requires ${total.quantity}; available ${balance?.quantityAvailable ?? '0'}.`],
        });
      }
      const before = balance.quantityOnHand;
      const after = subtractDecimal(before, total.quantity);
      await balance.update({
        quantityOnHand: after,
        quantityAvailable: subtractDecimal(balance.quantityAvailable, total.quantity),
        lastMovementAt: new Date(),
        version: balance.version + 1,
      }, { transaction });
      await StockMovementModel.create({
        restaurantId: order.restaurantId,
        outletId: order.outletId,
        inventoryItemId,
        movementType: 'SALE_CONSUMPTION',
        quantity: total.quantity,
        unitCost: balance.averageCost,
        totalCost: multiplyDecimal(total.quantity, balance.averageCost),
        balanceBefore: before,
        balanceAfter: after,
        referenceType: 'ORDER',
        referenceId: order.id,
        reason: `Sale ${order.orderNumber}`,
        notes: null,
        batchNumber: null,
        lotNumber: null,
        expiryDate: null,
        idempotencyKey: `order:${order.id}:${inventoryItemId}`,
        actorUserId: actor.authenticatedUserId ?? null,
      }, { transaction });
    }

    await InventoryConsumptionLineModel.bulkCreate(snapshots.map((line) => ({
      consumptionId: consumption.id,
      ...line,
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
      action: 'STOCK_CONSUMED_FOR_ORDER',
      domain: 'INVENTORY',
      resourceType: 'INVENTORY_CONSUMPTION',
      resourceId: consumption.id,
      scopeType: 'OUTLET',
      scopeId: order.outletId,
      status: 'SUCCESS',
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
      metadata: { orderId: order.id, orderNumber: order.orderNumber, lineCount: snapshots.length, inventoryItemCount: totals.size },
    }, { transaction });
  };
}

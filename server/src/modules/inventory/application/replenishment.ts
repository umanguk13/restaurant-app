import { Transaction } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { compareDecimal, normalizeDecimalInput, subtractDecimal } from './services';
import {
  ReorderConfigurationInput,
  ReorderConfigurationView,
  ReplenishmentActor,
  ReplenishmentDependencies,
  ReplenishmentListQuery,
  ReplenishmentListResult,
  StockAlert,
} from '../domain/replenishment';
import {
  InventoryItemModel,
  InventoryReorderConfigModel,
} from '../infrastructure/models';
import { OutletModel } from '../../tenancy/infrastructure/models';
import { SequelizeReplenishmentRepository } from '../infrastructure/replenishment-repository';

function validationError(message: string, details: Record<string, string[]> = {}): never {
  throw new AppError('VALIDATION_ERROR', message, 400, details);
}

function normalizeThreshold(value: string, field: string, allowZero: boolean): string {
  if (!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?$/.test(value)) {
    return validationError(`${field} must be a valid decimal value.`, { [field]: ['Enter a valid decimal value.'] });
  }
  const normalized = normalizeDecimalInput(value);
  if (compareDecimal(normalized, 0) < 0 || (!allowZero && compareDecimal(normalized, 0) === 0)) {
    return validationError(`${field} must be ${allowZero ? 'non-negative' : 'greater than zero'}.`, {
      [field]: [`Value must be ${allowZero ? 'non-negative' : 'greater than zero'}.`],
    });
  }
  return normalized;
}

export function normalizeReorderConfiguration(input: ReorderConfigurationInput): ReorderConfigurationInput {
  const reorderPoint = normalizeThreshold(input.reorderPoint, 'reorderPoint', true);
  const reorderQuantity = normalizeThreshold(input.reorderQuantity, 'reorderQuantity', false);
  const maximumStockLevel = input.maximumStockLevel == null
    ? null
    : normalizeThreshold(input.maximumStockLevel, 'maximumStockLevel', true);

  if (maximumStockLevel !== null &&
      (compareDecimal(maximumStockLevel, reorderPoint) < 0 || compareDecimal(maximumStockLevel, reorderQuantity) < 0)) {
    return validationError(
      'maximumStockLevel must be greater than or equal to reorderPoint and reorderQuantity.',
      { maximumStockLevel: ['Must be at least the reorder point and reorder quantity.'] },
    );
  }

  return { ...input, reorderPoint, reorderQuantity, maximumStockLevel };
}

export function evaluateStockAlert(
  configuration: Pick<ReorderConfigurationView, 'availableStock' | 'reorderPoint' | 'reorderQuantity' | 'maximumStockLevel'>,
): Pick<StockAlert, 'status' | 'recommendedReplenishmentQuantity'> {
  if (configuration.reorderPoint === null || configuration.reorderQuantity === null) {
    throw new AppError('VALIDATION_ERROR', 'Enabled reorder configuration is incomplete.', 400);
  }
  const low = compareDecimal(configuration.availableStock, configuration.reorderPoint) <= 0;
  if (!low) return { status: 'NORMAL', recommendedReplenishmentQuantity: null };
  const recommended = configuration.maximumStockLevel === null
    ? configuration.reorderQuantity
    : subtractDecimal(configuration.maximumStockLevel, configuration.availableStock);
  return {
    status: 'LOW',
    recommendedReplenishmentQuantity: compareDecimal(recommended, 0) < 0 ? '0' : recommended,
  };
}

function auditActor(actor: ReplenishmentActor, restaurantId: string, outletId: string) {
  return {
    organizationId: actor.organizationId ?? restaurantId,
    workspaceId: actor.workspaceId ?? null,
    restaurantId,
    outletId,
    actorType: actor.authenticatedUserId ? 'USER' as const : 'ANONYMOUS' as const,
    actorUserId: actor.authenticatedUserId ?? null,
    sessionId: actor.sessionId ?? null,
    requestId: actor.requestId ?? null,
    scopeType: 'OUTLET' as const,
    scopeId: outletId,
    status: 'SUCCESS' as const,
    ipAddress: actor.ipAddress ?? null,
    userAgent: actor.userAgent ?? null,
  };
}

export function createReplenishmentUseCases(dependencies: ReplenishmentDependencies) {
  const repository = new SequelizeReplenishmentRepository(dependencies.sequelize);

  return {
    listConfigurations(query: ReplenishmentListQuery): Promise<ReplenishmentListResult<ReorderConfigurationView>> {
      return repository.listConfigurations(query);
    },

    async listAlerts(query: ReplenishmentListQuery): Promise<ReplenishmentListResult<StockAlert>> {
      const result = await repository.listAlerts(query);
      return {
        ...result,
        data: result.data.map((row) => ({ ...row, ...evaluateStockAlert(row) })),
      };
    },

    async upsertConfiguration(
      input: ReorderConfigurationInput,
      context: { restaurantId: string; outletId: string },
      actor: ReplenishmentActor,
    ): Promise<ReorderConfigurationView> {
      const normalized = normalizeReorderConfiguration(input);
      return dependencies.sequelize.transaction(async (transaction: Transaction) => {
        const item = await InventoryItemModel.findByPk(normalized.inventoryItemId, { transaction, lock: transaction.LOCK.UPDATE });
        if (!item || item.restaurantId !== context.restaurantId ||
            (item.outletId && item.outletId !== context.outletId) || item.status !== 'ACTIVE') {
          throw new AppError('NOT_FOUND', 'Active inventory item not found in the selected restaurant and outlet.', 404);
        }
        const outlet = await OutletModel.findByPk(context.outletId, { transaction });
        if (!outlet || outlet.restaurantId !== context.restaurantId) {
          throw new AppError('NOT_FOUND', 'Outlet not found in the selected restaurant.', 404);
        }

        const current = await InventoryReorderConfigModel.findOne({
          where: { inventoryItemId: item.id, outletId: context.outletId, restaurantId: context.restaurantId },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        const saved = current
          ? await current.update({
            reorderPoint: normalized.reorderPoint,
            reorderQuantity: normalized.reorderQuantity,
            maximumStockLevel: normalized.maximumStockLevel ?? null,
            enabled: normalized.enabled,
          }, { transaction })
          : await InventoryReorderConfigModel.create({
            inventoryItemId: item.id,
            restaurantId: context.restaurantId,
            outletId: context.outletId,
            reorderPoint: normalized.reorderPoint,
            reorderQuantity: normalized.reorderQuantity,
            maximumStockLevel: normalized.maximumStockLevel ?? null,
            enabled: normalized.enabled,
          }, { transaction });

        await dependencies.audit.record({
          ...auditActor(actor, context.restaurantId, context.outletId),
          action: current ? 'REORDER_CONFIG_UPDATED' : 'REORDER_CONFIG_CREATED',
          domain: 'INVENTORY',
          resourceType: 'INVENTORY_REORDER_CONFIG',
          resourceId: saved.id,
          beforeState: current ? current.toJSON() : null,
          afterState: saved.toJSON(),
        }, { transaction });

        const view = await repository.findConfiguration(item.id, context.restaurantId, context.outletId, transaction);
        if (!view) throw new AppError('DATABASE_ERROR', 'Saved reorder configuration could not be reloaded.', 500);
        return view;
      });
    },
  };
}

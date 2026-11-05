import { Transaction } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { NotificationSettings, NotificationSettingsUpdateInput, OutletSettings, OutletSettingsUpdateInput, RestaurantSettings, RestaurantSettingsUpdateInput, UUID } from '../domain/entities';
import { NotificationSettingsRepository, OutletSettingsRepository, RestaurantSettingsRepository } from '../domain/repositories';
import { mapNotificationSettings, mapOutletSettings, mapRestaurantSettings } from './mappers';
import { NotificationSettingsModel, OutletSettingsModel, RestaurantSettingsModel } from './models';

function mapSequelizeConflict(error: unknown): never {
  if (error instanceof Error && /unique/i.test(error.message)) {
    throw new AppError('RESOURCE_CONFLICT', 'A settings record with the same scope already exists.', 409, {}, error);
  }
  throw error;
}

async function saveModel<TModel extends { update: (values: Record<string, unknown>) => Promise<unknown> }>(model: TModel, values: Record<string, unknown>): Promise<void> {
  await model.update(values);
}

export class SequelizeRestaurantSettingsRepository implements RestaurantSettingsRepository {
  async findByRestaurantId(restaurantId: UUID, transaction?: Transaction | null): Promise<RestaurantSettings | null> {
    const model = await RestaurantSettingsModel.findOne({ where: { restaurantId }, transaction: transaction ?? undefined });
    return model ? mapRestaurantSettings(model) : null;
  }

  async save(restaurantId: UUID, input: RestaurantSettingsUpdateInput): Promise<RestaurantSettings> {
    const existing = await RestaurantSettingsModel.findOne({ where: { restaurantId } });
    if (existing) {
      await saveModel(existing, input as Record<string, unknown>);
      return mapRestaurantSettings(existing);
    }

    try {
      const model = await RestaurantSettingsModel.create({ restaurantId, ...input } as never);
      return mapRestaurantSettings(model);
    } catch (error) {
      mapSequelizeConflict(error);
    }
  }
}

export class SequelizeOutletSettingsRepository implements OutletSettingsRepository {
  async findByOutletId(outletId: UUID, transaction?: Transaction | null): Promise<OutletSettings | null> {
    const model = await OutletSettingsModel.findOne({ where: { outletId }, transaction: transaction ?? undefined });
    return model ? mapOutletSettings(model) : null;
  }

  async save(outletId: UUID, input: OutletSettingsUpdateInput): Promise<OutletSettings> {
    const existing = await OutletSettingsModel.findOne({ where: { outletId } });
    if (existing) {
      await saveModel(existing, input as Record<string, unknown>);
      return mapOutletSettings(existing);
    }

    try {
      const model = await OutletSettingsModel.create({ outletId, ...input } as never);
      return mapOutletSettings(model);
    } catch (error) {
      mapSequelizeConflict(error);
    }
  }
}

export class SequelizeNotificationSettingsRepository implements NotificationSettingsRepository {
  async findByRestaurantId(restaurantId: UUID, transaction?: Transaction | null): Promise<NotificationSettings | null> {
    const model = await NotificationSettingsModel.findOne({ where: { restaurantId }, transaction: transaction ?? undefined });
    return model ? mapNotificationSettings(model) : null;
  }

  async save(restaurantId: UUID, input: NotificationSettingsUpdateInput): Promise<NotificationSettings> {
    const existing = await NotificationSettingsModel.findOne({ where: { restaurantId } });
    if (existing) {
      await saveModel(existing, input as Record<string, unknown>);
      return mapNotificationSettings(existing);
    }

    try {
      const model = await NotificationSettingsModel.create({ restaurantId, ...input } as never);
      return mapNotificationSettings(model);
    } catch (error) {
      mapSequelizeConflict(error);
    }
  }
}
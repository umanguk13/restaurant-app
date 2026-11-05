import { Op, Transaction } from 'sequelize';
import { SettingsRepository } from '../domain/repositories';
import { SettingRecord, SettingsScope, SettingsScopeType } from '../domain/entities';
import { ScopedSettingModel } from './models';

function mapSetting(model: ScopedSettingModel): SettingRecord {
  return {
    id: model.id,
    scopeType: model.scopeType,
    scopeId: model.scopeId,
    organizationId: model.organizationId,
    workspaceId: model.workspaceId,
    restaurantId: model.restaurantId,
    outletId: model.outletId,
    key: model.key,
    value: model.value,
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
  };
}

function ownership(scope: SettingsScope) {
  return {
    scopeType: scope.scopeType,
    scopeId: scope.scopeId,
    organizationId: scope.organizationId,
    workspaceId: scope.workspaceId ?? null,
    restaurantId: scope.restaurantId ?? null,
    outletId: scope.outletId ?? null,
  };
}

export class SequelizeSettingsRepository implements SettingsRepository {
  async listForScopes(scopes: SettingsScope[], transaction?: Transaction | null): Promise<SettingRecord[]> {
    if (scopes.length === 0) return [];
    const rows = await ScopedSettingModel.findAll({
      where: {
        [Op.or]: scopes.map(({ scopeType, scopeId }) => ({ scopeType, scopeId })),
      },
      transaction: transaction ?? undefined,
    });
    return rows.map(mapSetting);
  }

  async find(scopeType: SettingsScopeType, scopeId: string, key: string, transaction?: Transaction | null): Promise<SettingRecord | null> {
    const row = await ScopedSettingModel.findOne({ where: { scopeType, scopeId, key }, transaction: transaction ?? undefined });
    return row ? mapSetting(row) : null;
  }

  async save(scope: SettingsScope, key: string, value: boolean, transaction?: Transaction | null): Promise<SettingRecord> {
    const [row] = await ScopedSettingModel.findOrCreate({
      where: { scopeType: scope.scopeType, scopeId: scope.scopeId, key },
      defaults: { ...ownership(scope), key, value } as never,
      transaction: transaction ?? undefined,
    });
    if (row.value !== value || row.organizationId !== scope.organizationId || row.workspaceId !== (scope.workspaceId ?? null) ||
        row.restaurantId !== (scope.restaurantId ?? null) || row.outletId !== (scope.outletId ?? null)) {
      await row.update({ ...ownership(scope), value }, { transaction: transaction ?? undefined });
    }
    return mapSetting(row);
  }

  async remove(scopeType: SettingsScopeType, scopeId: string, key: string, transaction?: Transaction | null): Promise<boolean> {
    const removed = await ScopedSettingModel.destroy({ where: { scopeType, scopeId, key }, transaction: transaction ?? undefined });
    return removed > 0;
  }
}

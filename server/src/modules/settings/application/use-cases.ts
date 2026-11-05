import { AppError } from '../../../shared/errors/app-error';
import { Transaction } from 'sequelize';
import { ResolvedSetting, SETTINGS_CATALOG, SettingDefinition, SettingsScope } from '../domain/entities';
import { SettingsRepository } from '../domain/repositories';

function scopeOrder(scope: SettingsScope): Array<Pick<SettingsScope, 'scopeType' | 'scopeId'>> {
  const scopes: Array<Pick<SettingsScope, 'scopeType' | 'scopeId'>> = [
    { scopeType: 'ORGANIZATION', scopeId: scope.organizationId },
  ];
  if (scope.workspaceId) scopes.push({ scopeType: 'WORKSPACE', scopeId: scope.workspaceId });
  if (scope.restaurantId) scopes.push({ scopeType: 'RESTAURANT', scopeId: scope.restaurantId });
  if (scope.outletId) scopes.push({ scopeType: 'OUTLET', scopeId: scope.outletId });
  return scopes;
}

function findDefinition(key: string): SettingDefinition {
  const definition = SETTINGS_CATALOG.find((item) => item.key === key);
  if (!definition) {
    throw new AppError('NOT_FOUND', 'Setting is not in the supported configuration catalog.', 404);
  }
  return definition;
}

function resolveValue(
  definition: SettingDefinition,
  scopes: Array<Pick<SettingsScope, 'scopeType' | 'scopeId'>>,
  records: Map<string, boolean>,
  requestedScope: SettingsScope,
): ResolvedSetting {
  const eligible = scopes.filter((item) => definition.allowedScopes.includes(item.scopeType));
  const applicable = definition.inheritable ? eligible : eligible.filter((item) => item.scopeType === requestedScope.scopeType && item.scopeId === requestedScope.scopeId);
  const found = applicable
    .map((item) => ({ scope: item, value: records.get(`${item.scopeType}:${item.scopeId}:${definition.key}`) }))
    .filter((item): item is { scope: typeof item.scope; value: boolean } => item.value !== undefined);
  const nearest = found[found.length - 1];
  const blockingAncestor = definition.inheritable
    ? found.find((item) => item.value === false)
    : undefined;
  const value = blockingAncestor ? false : (nearest?.value ?? null);
  const sourceScope = blockingAncestor?.scope ?? nearest?.scope ?? null;
  const localOverride = records.has(`${requestedScope.scopeType}:${requestedScope.scopeId}:${definition.key}`);

  return {
    definition,
    value,
    sourceScope,
    isOverridden: localOverride,
    isRestrictedByAncestor: Boolean(blockingAncestor && (blockingAncestor.scope.scopeType !== requestedScope.scopeType || blockingAncestor.scope.scopeId !== requestedScope.scopeId)),
  };
}

export function createSettingsUseCases(repository: SettingsRepository) {
  async function get(scope: SettingsScope, transaction?: Transaction | null): Promise<ResolvedSetting[]> {
    const scopes = scopeOrder(scope);
    const records = await repository.listForScopes(scopes.map((item) => ({
      ...scope,
      scopeType: item.scopeType,
      scopeId: item.scopeId,
    })), transaction);
    const values = new Map(records.map((record) => [`${record.scopeType}:${record.scopeId}:${record.key}`, record.value]));

    return SETTINGS_CATALOG
        .filter((definition) => scopes.some((item) => definition.allowedScopes.includes(item.scopeType)))
      .map((definition) => resolveValue(definition, scopes, values, scope));
  }

  async function save(scope: SettingsScope, key: string, value: boolean, transaction?: Transaction | null): Promise<ResolvedSetting[]> {
    const definition = findDefinition(key);
    if (!definition.allowedScopes.includes(scope.scopeType)) {
      throw new AppError('FORBIDDEN', 'This setting cannot be configured at the requested scope.', 403);
    }

    if (value && definition.inheritable) {
      const current = await get(scope, transaction);
      const setting = current.find((item) => item.definition.key === key);
      if (setting?.isRestrictedByAncestor) {
        throw new AppError('FORBIDDEN', 'An inherited restriction cannot be overridden at a lower scope.', 403);
      }
    }

    await repository.save(scope, key, value, transaction);
    return get(scope, transaction);
  }

  async function reset(scope: SettingsScope, key: string, transaction?: Transaction | null): Promise<ResolvedSetting[]> {
    const definition = findDefinition(key);
    if (!definition.allowedScopes.includes(scope.scopeType)) {
      throw new AppError('FORBIDDEN', 'This setting cannot be configured at the requested scope.', 403);
    }
    await repository.remove(scope.scopeType, scope.scopeId, key, transaction);
    return get(scope, transaction);
  }

  return { get, save, reset };
}

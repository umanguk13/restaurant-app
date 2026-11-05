import { Transaction } from 'sequelize';
import { SettingRecord, SettingsScope } from './entities';

export interface SettingsRepository {
  listForScopes(scopes: SettingsScope[], transaction?: Transaction | null): Promise<SettingRecord[]>;
  find(scopeType: SettingsScope['scopeType'], scopeId: string, key: string, transaction?: Transaction | null): Promise<SettingRecord | null>;
  save(scope: SettingsScope, key: string, value: boolean, transaction?: Transaction | null): Promise<SettingRecord>;
  remove(scopeType: SettingsScope['scopeType'], scopeId: string, key: string, transaction?: Transaction | null): Promise<boolean>;
}

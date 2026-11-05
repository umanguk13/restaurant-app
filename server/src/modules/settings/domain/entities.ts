export type SettingsScopeType = 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET';
export type SettingsValue = boolean;

export interface SettingsScope {
  scopeType: SettingsScopeType;
  scopeId: string;
  organizationId: string;
  workspaceId?: string;
  restaurantId?: string;
  outletId?: string;
}

export interface SettingDefinition {
  key: string;
  label: string;
  description: string;
  category: 'Feature availability';
  allowedScopes: SettingsScopeType[];
  inheritable: boolean;
}

export interface SettingRecord {
  id: string;
  scopeType: SettingsScopeType;
  scopeId: string;
  organizationId: string;
  workspaceId: string | null;
  restaurantId: string | null;
  outletId: string | null;
  key: string;
  value: SettingsValue;
  createdAt: Date;
  updatedAt: Date;
}

export interface ResolvedSetting {
  definition: SettingDefinition;
  value: SettingsValue | null;
  sourceScope: Pick<SettingsScope, 'scopeType' | 'scopeId'> | null;
  isOverridden: boolean;
  isRestrictedByAncestor: boolean;
}

export const SETTINGS_CATALOG: SettingDefinition[] = [
  {
    key: 'features.onlineOrderingEnabled',
    label: 'Online ordering',
    description: 'Hierarchical restriction for online ordering. Restaurant settings and channel configuration must also enable ordering.',
    category: 'Feature availability',
    allowedScopes: ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'],
    inheritable: true,
  },
  {
    key: 'features.qrOrderingEnabled',
    label: 'QR ordering',
    description: 'Hierarchical restriction for QR ordering. Restaurant or outlet QR configuration must also enable ordering.',
    category: 'Feature availability',
    allowedScopes: ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'],
    inheritable: true,
  },
];

import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { ApiResponse, OwnershipScope } from '../../core/api/api.types';

export interface SettingsScope {
  scopeType: OwnershipScope;
  scopeId: string;
}

export interface SettingDefinition {
  key: string;
  label: string;
  description: string;
  category: string;
  allowedScopes: OwnershipScope[];
  inheritable: boolean;
}

export interface ResolvedSetting {
  definition: SettingDefinition;
  value: boolean | null;
  sourceScope: Pick<SettingsScope, 'scopeType' | 'scopeId'> | null;
  isOverridden: boolean;
  isRestrictedByAncestor: boolean;
}

@Injectable({ providedIn: 'root' })
export class SettingsService {
  constructor(private readonly api: ApiClientService) {}

  list(scope: SettingsScope): Observable<ApiResponse<ResolvedSetting[]>> {
    return this.api.getRaw<ApiResponse<ResolvedSetting[]>>('settings', { scopeType: scope.scopeType, scopeId: scope.scopeId });
  }

  update(scope: SettingsScope, key: string, value: boolean): Observable<ApiResponse<ResolvedSetting[]>> {
    return this.api.put<ResolvedSetting[]>(`settings/${encodeURIComponent(key)}`, { ...scope, value });
  }

  reset(scope: SettingsScope, key: string): Observable<ApiResponse<ResolvedSetting[]>> {
    return this.api.post<ResolvedSetting[]>(`settings/${encodeURIComponent(key)}/reset`, scope);
  }
}

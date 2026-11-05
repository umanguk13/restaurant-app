import { InjectionToken } from '@angular/core';
import { ApiConfig } from './api.types';
import { environment } from '../../../environments/environment';

export const API_CONFIG = new InjectionToken<ApiConfig>('API_CONFIG');

export const defaultApiConfig: ApiConfig = {
  baseUrl: environment.apiBaseUrl.replace(/\/v1$/, ''),
  version: 'v1',
  environment: environment.environmentName,
  timeoutMs: 30000,
};

export function buildApiUrl(config: ApiConfig, path: string): string {
  const normalizedBase = config.baseUrl.replace(/\/$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const versionPath = config.version ? `/${config.version}` : '';
  return `${normalizedBase}${versionPath}${normalizedPath}`;
}

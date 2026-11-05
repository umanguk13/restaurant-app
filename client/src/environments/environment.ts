export type FrontendEnvironmentName = 'development' | 'test' | 'staging' | 'production';

export interface FrontendEnvironment {
  environmentName: FrontendEnvironmentName;
  apiBaseUrl: string;
  enableApiMocks: boolean;
  enableApiLogging: boolean;
}

declare global {
  interface Window {
    __RESTAURANT_APP_CONFIG__?: Partial<FrontendEnvironment>;
  }
}

export const environment: FrontendEnvironment = {
  environmentName: 'development',
  apiBaseUrl: 'http://localhost:3000/api/v1',
  enableApiMocks: false,
  enableApiLogging: true,
};

export function getFrontendEnvironment(): FrontendEnvironment {
  const runtimeConfig = typeof window === 'undefined' ? undefined : window.__RESTAURANT_APP_CONFIG__;
  const config = { ...environment, ...runtimeConfig };

  if (!['development', 'test', 'staging', 'production'].includes(config.environmentName)) {
    throw new Error('Invalid frontend environment name.');
  }
  if (typeof config.apiBaseUrl !== 'string' || !config.apiBaseUrl.trim()) {
    throw new Error('A frontend API base URL is required.');
  }
  if (config.environmentName === 'production') {
    if (!runtimeConfig?.apiBaseUrl) {
      throw new Error('Production must provide an API base URL through runtime configuration.');
    }
    const apiUrl = new URL(config.apiBaseUrl, typeof window === 'undefined' ? 'https://localhost' : window.location.origin);
    if (apiUrl.protocol !== 'https:') {
      throw new Error('Production API traffic must use HTTPS.');
    }
  }
  if (config.enableApiMocks !== true && config.enableApiMocks !== false) {
    throw new Error('Frontend API mock mode must be explicitly configured.');
  }
  if (config.enableApiLogging !== true && config.enableApiLogging !== false) {
    throw new Error('Frontend API logging must be explicitly configured.');
  }

  return {
    environmentName: config.environmentName,
    apiBaseUrl: config.apiBaseUrl.replace(/\/+$/, ''),
    enableApiMocks: config.enableApiMocks,
    enableApiLogging: config.enableApiLogging,
  };
}

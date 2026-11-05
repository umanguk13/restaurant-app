import { ApplicationConfig, isDevMode, provideZoneChangeDetection } from '@angular/core';
import { provideRouter, withInMemoryScrolling, withRouterConfig } from '@angular/router';
import { provideAnimations } from '@angular/platform-browser/animations';
import { routes } from './app.routes';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideServiceWorker } from '@angular/service-worker';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { API_BASE_URL } from './core/tokens/api-base-url.token';
import { API_CONFIG } from './core/api/api-config';
import { ApiConfig } from './core/api/api.types';
import { API_LOGGING_ENABLED, API_MOCKS_ENABLED } from './core/api/api-runtime.tokens';
import { getFrontendEnvironment } from '../environments/environment';

function frontendConfiguration() {
  return getFrontendEnvironment();
}

export const appConfig: ApplicationConfig = {
  providers: [
    {
      provide: API_BASE_URL,
      useFactory: () => frontendConfiguration().apiBaseUrl,
    },
    {
      provide: API_MOCKS_ENABLED,
      useFactory: () => frontendConfiguration().enableApiMocks,
    },
    {
      provide: API_LOGGING_ENABLED,
      useFactory: () => frontendConfiguration().enableApiLogging,
    },
    {
      provide: API_CONFIG,
      useFactory: (): ApiConfig => {
        const config = frontendConfiguration();
        return {
          baseUrl: config.apiBaseUrl.replace(/\/v1$/, ''),
          version: 'v1',
          environment: config.environmentName,
          timeoutMs: 30000,
        };
      },
    },
    provideAnimations(),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withInMemoryScrolling({
        scrollPositionRestoration: 'top',
      }),
      withRouterConfig({ onSameUrlNavigation: 'reload' }),
    ),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode() && frontendConfiguration().environmentName !== 'test',
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};

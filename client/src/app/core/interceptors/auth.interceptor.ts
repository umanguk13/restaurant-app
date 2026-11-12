import { HttpErrorResponse, HttpInterceptorFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, tap, throwError } from 'rxjs';
import { normalizeApiError } from '../api/api-error';
import { ApiDiagnosticsService } from '../api/api-diagnostics.service';
import { API_LOGGING_ENABLED } from '../api/api-runtime.tokens';
import { AuthService } from '../services/auth.service';
import { TenantContextService } from '../services/tenant-context.service';
import { API_BASE_URL } from '../tokens/api-base-url.token';
import { BYPASS_AUTH, NO_REFRESH_ON_401, ORGANIZATION_SCOPE_REQUEST, RETRIED_AFTER_REFRESH } from './http-context.tokens';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const tenant = inject(TenantContextService);
  const apiBaseUrl = inject(API_BASE_URL);
  const diagnostics = inject(ApiDiagnosticsService);
  const loggingEnabled = inject(API_LOGGING_ENABLED);
  const startedAt = Date.now();
  const isApiRequest = isUnderApiBase(request.url, apiBaseUrl);
  const isPublicRequest = isApiRequest && isPublicApiPath(request.url, apiBaseUrl);
  const bypassAuth = request.context.get(BYPASS_AUTH) || isPublicRequest;
  const preparedRequest = isApiRequest ? prepareRequest(request, auth, tenant, bypassAuth) : request;

  return next(preparedRequest).pipe(
    tap((event) => {
      if (!(event instanceof HttpResponse) || !isApiRequest) return;
      const correlationId = event.headers.get('X-Correlation-Id');
      const requestId = event.headers.get('X-Request-Id');
      diagnostics.capture(correlationId, requestId);
      if (loggingEnabled) logRequest(request, event.status, startedAt, correlationId);
    }),
    catchError((error: unknown) => {
      if (!isApiRequest) return throwError(() => error);
      const normalized = normalizeApiError(error);
      diagnostics.capture(normalized.correlationId ?? null, normalized.requestId ?? null);
      if (loggingEnabled) logRequest(request, error instanceof HttpErrorResponse ? error.status : 0, startedAt, normalized.correlationId);
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 ||
          !isApiRequest || bypassAuth || request.context.get(NO_REFRESH_ON_401)) {
        return throwError(() => normalized);
      }

      if (request.context.get(RETRIED_AFTER_REFRESH)) {
        auth.handleAuthenticationFailure();
        return throwError(() => normalized);
      }

      if (!auth.getToken()) return throwError(() => normalizeApiError(error));

      const requestAuthorization = preparedRequest.headers.get('Authorization');
      const currentToken = auth.getToken();
      if (requestAuthorization && currentToken && requestAuthorization !== `Bearer ${currentToken}`) {
        return retryWithToken(preparedRequest, currentToken, auth, tenant, next);
      }

      return auth.refreshAccessToken().pipe(
        switchMap((accessToken) => retryWithToken(preparedRequest, accessToken, auth, tenant, next)),
        catchError((refreshError: unknown) => {
          auth.handleAuthenticationFailure();
          return throwError(() => normalizeApiError(refreshError));
        }),
      );
    }),
  );
};

function retryWithToken(
  request: HttpRequest<unknown>,
  accessToken: string,
  auth: AuthService,
  tenant: TenantContextService,
  next: Parameters<HttpInterceptorFn>[1],
) {
  const retried = prepareRequest(
    request.clone({ context: request.context.set(RETRIED_AFTER_REFRESH, true) }),
    auth,
    tenant,
    false,
    accessToken,
  );
  return next(retried).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) auth.handleAuthenticationFailure();
      return throwError(() => normalizeApiError(error));
    }),
  );
}

function prepareRequest(
  request: HttpRequest<unknown>,
  auth: AuthService,
  tenant: TenantContextService,
  bypassAuth: boolean,
  accessToken = auth.getToken(),
) {
  let headers = request.headers
    .delete('Authorization')
    .delete('X-Organization-Id')
    .delete('X-Workspace-Id')
    .delete('X-Restaurant-Id')
    .delete('X-Outlet-Id');
  if (!headers.has('X-Correlation-Id')) {
    headers = headers.set('X-Correlation-Id', createCorrelationId());
  }

  if (!bypassAuth && accessToken) {
    headers = headers.set('Authorization', `Bearer ${accessToken}`);
    const context = tenant.context();
    const organizationScopeOnly = request.context.get(ORGANIZATION_SCOPE_REQUEST);
    if (context.organizationId) headers = headers.set('X-Organization-Id', context.organizationId);
    if (!organizationScopeOnly) {
      if (context.workspaceId) headers = headers.set('X-Workspace-Id', context.workspaceId);
      if (context.restaurantId) headers = headers.set('X-Restaurant-Id', context.restaurantId);
      if (context.outletId) headers = headers.set('X-Outlet-Id', context.outletId);
    }
  }

  return request.clone({ headers });
}

function isUnderApiBase(requestUrl: string, apiBaseUrl: string): boolean {
  try {
    const base = new URL(apiBaseUrl, browserOrigin());
    const candidate = new URL(requestUrl, browserOrigin());
    const basePath = base.pathname.replace(/\/+$/, '');
    return candidate.origin === base.origin &&
      (candidate.pathname === basePath || candidate.pathname.startsWith(`${basePath}/`));
  } catch {
    return false;
  }
}

function isPublicApiPath(requestUrl: string, apiBaseUrl: string): boolean {
  try {
    const base = new URL(apiBaseUrl, browserOrigin());
    const candidate = new URL(requestUrl, browserOrigin());
    const path = candidate.pathname.slice(base.pathname.replace(/\/+$/, '').length);
    return path === '/auth/login' || path === '/auth/refresh' ||
      path === '/health' || path === '/health/readiness' ||
      path === '/public/ordering-sessions' || path.startsWith('/public/ordering-sessions/');
  } catch {
    return false;
  }
}

function browserOrigin(): string {
  return typeof location === 'undefined' ? 'http://localhost' : location.origin;
}

function logRequest(request: HttpRequest<unknown>, status: number, startedAt: number, correlationId?: string | null): void {
  let route = request.url;
  try {
    route = new URL(request.url, browserOrigin()).pathname;
  } catch {
    route = request.url.split('?')[0];
  }
  console.debug('API request', {
    method: request.method,
    route,
    status,
    durationMs: Date.now() - startedAt,
    correlationId: correlationId ?? request.headers.get('X-Correlation-Id'),
  });
}

function createCorrelationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    throw new Error('Secure random generation is required for API correlation IDs.');
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

import { HttpClient, HttpContext } from '@angular/common/http';
import { Inject, Injectable, PLATFORM_ID, computed, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import {
  Observable,
  Subject,
  catchError,
  finalize,
  map,
  of,
  shareReplay,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { ApiError, normalizeApiError } from '../api/api-error';
import { ApiEnvelope, AuthStatus, AuthTokens, AuthUser, LoginCredentials } from '../auth/auth.models';
import { CapabilityService } from '../auth/capability.service';
import { BYPASS_AUTH, NO_REFRESH_ON_401 } from '../interceptors/http-context.tokens';
import { TenantContextService } from './tenant-context.service';
import { API_BASE_URL } from '../tokens/api-base-url.token';

const REFRESH_TOKEN_KEY = 'restaurant-os-refresh-token';
const LEGACY_STORAGE_KEYS = ['infra_erp_token', 'infra_erp_user', 'infra_erp_active_company', 'restaurant-os-context'];

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly browser: boolean;
  private readonly statusSignal = signal<AuthStatus>('loading');
  private readonly userSignal = signal<AuthUser | null>(null);
  private accessToken: string | null = null;
  private initialization$: Observable<boolean> | null = null;
  private refreshInFlight$: Observable<string> | null = null;
  private readonly logoutErrorSignal = signal<ApiError | null>(null);
  readonly status = this.statusSignal.asReadonly();
  readonly user = this.userSignal.asReadonly();
  readonly logoutError = this.logoutErrorSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.statusSignal() === 'authenticated');
  readonly sessionChanges$ = new Subject<'authenticated' | 'loggedOut'>();

  constructor(
    private readonly http: HttpClient,
    @Inject(API_BASE_URL) private readonly apiBaseUrl: string,
    private readonly router: Router,
    private readonly tenantContext: TenantContextService,
    private readonly capabilityService: CapabilityService,
    @Inject(PLATFORM_ID) platformId: object,
  ) {
    this.browser = isPlatformBrowser(platformId);
    this.removeLegacyStorage();
  }

  login(credentials: LoginCredentials): Observable<AuthUser> {
    this.statusSignal.set('authenticating');
    this.logoutErrorSignal.set(null);
    this.clearCredentials();
    this.userSignal.set(null);
    this.tenantContext.clear();
    this.capabilityService.clear();

    return this.http.post<ApiEnvelope<AuthTokens>>(
      `${this.apiBaseUrl}/auth/login`,
      { email: credentials.email.trim().toLowerCase(), password: credentials.password },
      { context: new HttpContext().set(BYPASS_AUTH, true) },
    ).pipe(
      map((response) => this.validateTokens(response.data)),
      tap((tokens) => this.acceptTokens(tokens)),
      switchMap(() => this.fetchCurrentUser()),
      tap((user) => this.completeAuthentication(user, true)),
      catchError((error: unknown) => {
        this.clearSession('authentication-error');
        return throwError(() => normalizeApiError(error));
      }),
    );
  }

  initialize(): Observable<boolean> {
    if (this.statusSignal() === 'authenticated') return of(true);
    if (this.initialization$) return this.initialization$;

    const refreshToken = this.readRefreshToken();
    if (!refreshToken) {
      this.statusSignal.set('anonymous');
      return of(false);
    }

    this.statusSignal.set('refreshing');
    this.initialization$ = this.refreshAccessToken().pipe(
      switchMap(() => this.fetchCurrentUser()),
      tap((user) => this.completeAuthentication(user, false)),
      map(() => true),
      catchError(() => {
        this.statusSignal.set('anonymous');
        return of(false);
      }),
      finalize(() => { this.initialization$ = null; }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.initialization$;
  }

  refreshAccessToken(): Observable<string> {
    if (this.refreshInFlight$) return this.refreshInFlight$;
    const refreshToken = this.readRefreshToken();
    if (!refreshToken) {
      return throwError(() => new ApiError(401, 'SESSION_INVALID', 'Authentication is required.'));
    }

    this.statusSignal.set('refreshing');
    this.refreshInFlight$ = this.http.post<ApiEnvelope<AuthTokens>>(
      `${this.apiBaseUrl}/auth/refresh`,
      { refreshToken },
      { context: new HttpContext().set(BYPASS_AUTH, true) },
    ).pipe(
      map((response) => this.validateTokens(response.data)),
      tap((tokens) => this.acceptTokens(tokens)),
      map((tokens) => tokens.accessToken),
      catchError((error: unknown) => {
        this.clearSession('authentication-error');
        return throwError(() => normalizeApiError(error));
      }),
      finalize(() => { this.refreshInFlight$ = null; }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.refreshInFlight$;
  }

  fetchCurrentUser(): Observable<AuthUser> {
    return this.http.get<ApiEnvelope<AuthUser>>(`${this.apiBaseUrl}/auth/me`).pipe(
      map((response) => this.validateUser(response.data)),
      tap((user) => {
        this.userSignal.set(user);
        if (this.tenantContext.organizationId() !== user.organizationId) {
          this.tenantContext.initializeFromUser(user);
        }
      }),
    );
  }

  logout(): Observable<void> {
    const token = this.accessToken;
    this.statusSignal.set('logging-out');
    this.logoutErrorSignal.set(null);
    const request = token
      ? this.http.post<ApiEnvelope<{ revoked: boolean }>>(
        `${this.apiBaseUrl}/auth/logout`,
        {},
        { context: new HttpContext().set(NO_REFRESH_ON_401, true) },
      ).pipe(
        map(() => undefined),
        catchError((error: unknown) => {
          const normalized = normalizeApiError(error);
          if (normalized.status !== 401) this.logoutErrorSignal.set(normalized);
          return of(undefined);
        }),
      )
      : of(undefined);

    return request.pipe(finalize(() => this.clearSession('anonymous')));
  }

  getToken(): string | null {
    return this.accessToken;
  }

  handleAuthenticationFailure(): void {
    const shouldRedirect = this.statusSignal() !== 'anonymous' || !!this.accessToken || !!this.userSignal();
    if (shouldRedirect) this.clearSession('anonymous');
    if (shouldRedirect && this.router.url !== '/login') void this.router.navigateByUrl('/login');
  }

  private completeAuthentication(user: AuthUser, notifySession: boolean): void {
    this.userSignal.set(user);
    if (this.tenantContext.organizationId() !== user.organizationId) {
      this.tenantContext.initializeFromUser(user);
    }
    this.statusSignal.set('authenticated');
    if (notifySession) this.sessionChanges$.next('authenticated');
  }

  private acceptTokens(tokens: AuthTokens): void {
    this.accessToken = tokens.accessToken;
    if (this.browser) {
      try {
        window.sessionStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
      } catch {
        throw new Error('The browser session does not permit secure session storage.');
      }
    }
    this.userSignal.set(tokens.user);
    if (this.tenantContext.organizationId() !== tokens.user.organizationId) {
      this.tenantContext.initializeFromUser(tokens.user);
    }
    this.statusSignal.set('authenticated');
  }

  private clearSession(status: AuthStatus): void {
    this.clearCredentials();
    this.userSignal.set(null);
    this.tenantContext.clear();
    this.capabilityService.clear();
    this.statusSignal.set(status);
    this.sessionChanges$.next('loggedOut');
  }

  private clearCredentials(): void {
    this.accessToken = null;
    if (!this.browser) return;
    try {
      window.sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    } catch {
      this.logoutErrorSignal.set(new ApiError(0, 'SESSION_STORAGE_UNAVAILABLE', 'Unable to clear the browser session.'));
    }
  }

  private readRefreshToken(): string | null {
    if (!this.browser) return null;
    try {
      return window.sessionStorage.getItem(REFRESH_TOKEN_KEY);
    } catch {
      this.statusSignal.set('authentication-error');
      this.logoutErrorSignal.set(new ApiError(0, 'SESSION_STORAGE_UNAVAILABLE', 'Unable to read the browser session.'));
      return null;
    }
  }

  private removeLegacyStorage(): void {
    if (!this.browser) return;
    for (const key of LEGACY_STORAGE_KEYS) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        this.logoutErrorSignal.set(new ApiError(0, 'LEGACY_STORAGE_CLEANUP_FAILED', 'Unable to clear legacy session data.'));
      }
    }
  }

  private validateTokens(tokens: AuthTokens): AuthTokens {
    if (!tokens || typeof tokens.accessToken !== 'string' || typeof tokens.refreshToken !== 'string' ||
        tokens.tokenType !== 'Bearer' || typeof tokens.expiresIn !== 'number' ||
        typeof tokens.sessionId !== 'string') {
      throw new ApiError(502, 'INVALID_AUTH_RESPONSE', 'The authentication service returned an invalid response.');
    }
    this.validateUser(tokens.user);
    return tokens;
  }

  private validateUser(user: AuthUser): AuthUser {
    if (!user || typeof user.id !== 'string' || typeof user.organizationId !== 'string' ||
        typeof user.email !== 'string' || typeof user.firstName !== 'string' ||
        typeof user.lastName !== 'string' || !['ACTIVE', 'INACTIVE'].includes(user.status)) {
      throw new ApiError(502, 'INVALID_USER_RESPONSE', 'The authentication service returned an invalid user.');
    }
    return user;
  }
}

import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../tokens/api-base-url.token';
import { API_LOGGING_ENABLED } from '../api/api-runtime.tokens';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { AuthService } from './auth.service';
import { AuthTokens, AuthUser } from '../auth/auth.models';

describe('AuthService', () => {
  const apiBaseUrl = 'https://api.example.test/api/v1';
  const user: AuthUser = {
    id: 'user-1',
    organizationId: 'organization-1',
    email: 'user@example.test',
    firstName: 'Test',
    lastName: 'User',
    status: 'ACTIVE',
  };
  const tokens: AuthTokens = {
    accessToken: 'access-token-1',
    refreshToken: 'refresh-token-1',
    tokenType: 'Bearer',
    expiresIn: 300,
    sessionId: 'session-1',
    user,
  };
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: apiBaseUrl },
        { provide: API_LOGGING_ENABLED, useValue: false },
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    sessionStorage.removeItem('restaurant-os-refresh-token');
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem('restaurant-os-refresh-token');
  });

  it('logs in with the backend contract, loads /auth/me, and stores only the refresh token in session storage', () => {
    let result: AuthUser | undefined;
    auth.login({ email: ' USER@EXAMPLE.TEST ', password: 'password123' }).subscribe((value) => result = value);

    const login = http.expectOne(`${apiBaseUrl}/auth/login`);
    expect(login.request.body).toEqual({ email: 'user@example.test', password: 'password123' });
    expect(login.request.headers.has('Authorization')).toBeFalse();
    login.flush({ data: tokens });

    const me = http.expectOne(`${apiBaseUrl}/auth/me`);
    expect(me.request.headers.get('Authorization')).toBe('Bearer access-token-1');
    me.flush({ data: user });

    expect(result).toEqual(user);
    expect(auth.status()).toBe('authenticated');
    expect(auth.user()).toEqual(user);
    expect(auth.getToken()).toBe('access-token-1');
    expect(sessionStorage.getItem('restaurant-os-refresh-token')).toBe('refresh-token-1');
  });

  it('shares one refresh request between concurrent callers and persists the rotated refresh token', () => {
    const loginSubscription = auth.login({ email: user.email, password: 'password123' }).subscribe();
    http.expectOne(`${apiBaseUrl}/auth/login`).flush({ data: tokens });
    http.expectOne(`${apiBaseUrl}/auth/me`).flush({ data: user });
    loginSubscription.unsubscribe();

    const firstValue: string[] = [];
    const secondValue: string[] = [];
    auth.refreshAccessToken().subscribe((value) => firstValue.push(value));
    auth.refreshAccessToken().subscribe((value) => secondValue.push(value));

    const refresh = http.expectOne(`${apiBaseUrl}/auth/refresh`);
    expect(refresh.request.body).toEqual({ refreshToken: 'refresh-token-1' });
    refresh.flush({ data: { ...tokens, accessToken: 'access-token-2', refreshToken: 'refresh-token-2' } });

    expect(firstValue).toEqual(['access-token-2']);
    expect(secondValue).toEqual(['access-token-2']);
    expect(auth.getToken()).toBe('access-token-2');
    expect(sessionStorage.getItem('restaurant-os-refresh-token')).toBe('refresh-token-2');
  });

  it('clears local state when the backend reports an already-revoked logout session', () => {
    const loginSubscription = auth.login({ email: user.email, password: 'password123' }).subscribe();
    http.expectOne(`${apiBaseUrl}/auth/login`).flush({ data: tokens });
    http.expectOne(`${apiBaseUrl}/auth/me`).flush({ data: user });
    loginSubscription.unsubscribe();

    let completed = false;
    auth.logout().subscribe({ complete: () => completed = true });
    const logout = http.expectOne(`${apiBaseUrl}/auth/logout`);
    logout.flush({ error: { code: 'SESSION_INVALID', message: 'Session is invalid.' } }, {
      status: 401,
      statusText: 'Unauthorized',
    });

    expect(completed).toBeTrue();
    expect(auth.status()).toBe('anonymous');
    expect(auth.user()).toBeNull();
    expect(auth.getToken()).toBeNull();
    expect(sessionStorage.getItem('restaurant-os-refresh-token')).toBeNull();
  });

  it('surfaces server logout failures after still clearing local authentication', () => {
    const loginSubscription = auth.login({ email: user.email, password: 'password123' }).subscribe();
    http.expectOne(`${apiBaseUrl}/auth/login`).flush({ data: tokens });
    http.expectOne(`${apiBaseUrl}/auth/me`).flush({ data: user });
    loginSubscription.unsubscribe();

    auth.logout().subscribe();
    http.expectOne(`${apiBaseUrl}/auth/logout`).flush({
      error: { code: 'SERVICE_UNAVAILABLE', message: 'Unavailable.' },
    }, { status: 503, statusText: 'Service Unavailable' });

    expect(auth.status()).toBe('anonymous');
    expect(auth.getToken()).toBeNull();
    expect(auth.logoutError()?.status).toBe(503);
  });
});

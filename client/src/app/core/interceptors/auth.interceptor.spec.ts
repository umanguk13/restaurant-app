import { provideHttpClient, withInterceptors, HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../tokens/api-base-url.token';
import { API_LOGGING_ENABLED } from '../api/api-runtime.tokens';
import { AuthTokens, AuthUser } from '../auth/auth.models';
import { TenantContextService } from '../services/tenant-context.service';
import { AuthService } from '../services/auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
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
  let httpClient: HttpClient;
  let http: HttpTestingController;
  let auth: AuthService;
  let tenant: TenantContextService;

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
    httpClient = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    tenant = TestBed.inject(TenantContextService);
    sessionStorage.removeItem('restaurant-os-refresh-token');
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem('restaurant-os-refresh-token');
  });

  it('does not attach authentication or tenant headers to public endpoints', () => {
    let complete = false;
    httpClient.get(`${apiBaseUrl}/public/menu`).subscribe(() => complete = true);
    const request = http.expectOne(`${apiBaseUrl}/public/menu`);
    expect(request.request.headers.has('Authorization')).toBeFalse();
    expect(request.request.headers.has('X-Organization-Id')).toBeFalse();
    expect(request.request.headers.has('X-Correlation-Id')).toBeTrue();
    request.flush({ data: [] });
    expect(complete).toBeTrue();
  });

  it('does not treat unknown public-prefixed routes as public and does not refresh on 403', () => {
    authenticate();
    let failed = false;
    httpClient.get(`${apiBaseUrl}/public/private-admin`).subscribe({ error: () => failed = true });
    const request = http.expectOne(`${apiBaseUrl}/public/private-admin`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer access-token-1');
    request.flush({ error: { code: 'FORBIDDEN', message: 'Forbidden.' } }, {
      status: 403,
      statusText: 'Forbidden',
    });

    expect(failed).toBeTrue();
    http.expectNone(`${apiBaseUrl}/auth/refresh`);
    expect(auth.status()).toBe('authenticated');
  });

  it('overwrites manually supplied context with the backend-derived selected context', () => {
    authenticate();
    tenant.setWorkspaces([{
      id: 'workspace-1',
      organizationId: user.organizationId,
      name: 'Workspace',
      code: 'workspace',
      status: 'ACTIVE',
      createdAt: '',
      updatedAt: '',
    }]);
    tenant.selectWorkspace('workspace-1');
    tenant.setRestaurants([{
      id: 'restaurant-1',
      workspaceId: 'workspace-1',
      name: 'Restaurant',
      code: 'restaurant',
      status: 'ACTIVE',
      timeZone: 'UTC',
      currency: 'USD',
      createdAt: '',
      updatedAt: '',
    }]);
    tenant.selectRestaurant('restaurant-1');
    tenant.setOutlets([{
      id: 'outlet-1',
      restaurantId: 'restaurant-1',
      name: 'Outlet',
      code: 'outlet',
      status: 'ACTIVE',
      timezone: 'UTC',
      createdAt: '',
      updatedAt: '',
    }]);
    tenant.selectOutlet('outlet-1');
    let complete = false;
    httpClient.get(`${apiBaseUrl}/protected`, {
      headers: {
        'X-Organization-Id': 'forged-organization',
        'X-Workspace-Id': 'forged-workspace',
        'X-Restaurant-Id': 'forged-restaurant',
        'X-Outlet-Id': 'forged-outlet',
      },
    }).subscribe(() => complete = true);

    const request = http.expectOne(`${apiBaseUrl}/protected`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer access-token-1');
    expect(request.request.headers.get('X-Organization-Id')).toBe(user.organizationId);
    expect(request.request.headers.get('X-Workspace-Id')).toBe('workspace-1');
    expect(request.request.headers.get('X-Restaurant-Id')).toBe('restaurant-1');
    expect(request.request.headers.get('X-Outlet-Id')).toBe('outlet-1');
    request.flush({ data: true });
    expect(complete).toBeTrue();
  });

  it('shares refresh across ten simultaneous unauthorized requests and retries each once', () => {
    authenticate();
    const urls = Array.from({ length: 10 }, (_, index) => `${apiBaseUrl}/protected/${index}`);
    let completed = 0;
    for (const url of urls) httpClient.get(url).subscribe(() => completed++);

    const initialRequests = urls.map((url) => http.expectOne(url));
    for (const request of initialRequests) {
      request.flush({ error: { code: 'TOKEN_EXPIRED', message: 'Token is expired.' } }, {
        status: 401,
        statusText: 'Unauthorized',
      });
    }

    const refresh = http.expectOne(`${apiBaseUrl}/auth/refresh`);
    refresh.flush({
      data: {
        ...tokens,
        accessToken: 'access-token-2',
        refreshToken: 'refresh-token-2',
      },
    });

    const retries = urls.map((url) => http.expectOne(url));
    for (const request of retries) {
      expect(request.request.headers.get('Authorization')).toBe('Bearer access-token-2');
      request.flush({ data: true });
    }
    expect(completed).toBe(10);
    expect(auth.status()).toBe('authenticated');
  });

  it('does not retry protected requests when refresh fails and clears the session', () => {
    authenticate();
    let failed = false;
    httpClient.get(`${apiBaseUrl}/protected`).subscribe({ error: () => failed = true });
    http.expectOne(`${apiBaseUrl}/protected`).flush({
      error: { code: 'TOKEN_EXPIRED', message: 'Token is expired.' },
    }, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(`${apiBaseUrl}/auth/refresh`).flush({
      error: { code: 'REFRESH_TOKEN_INVALID', message: 'Refresh token is invalid.' },
    }, { status: 401, statusText: 'Unauthorized' });

    expect(failed).toBeTrue();
    expect(auth.status()).toBe('anonymous');
    expect(auth.user()).toBeNull();
    expect(auth.getToken()).toBeNull();
    expect(sessionStorage.getItem('restaurant-os-refresh-token')).toBeNull();
  });

  function authenticate(): void {
    const subscription = auth.login({ email: user.email, password: 'password123' }).subscribe();
    http.expectOne(`${apiBaseUrl}/auth/login`).flush({ data: tokens });
    http.expectOne(`${apiBaseUrl}/auth/me`).flush({ data: user });
    subscription.unsubscribe();
  }
});

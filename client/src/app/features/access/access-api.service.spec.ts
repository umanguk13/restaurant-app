import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { AccessApiService } from './access-api.service';

describe('AccessApiService', () => {
  const apiBaseUrl = 'https://api.example.test/api/v1';
  let service: AccessApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: apiBaseUrl },
      ],
    });
    service = TestBed.inject(AccessApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses server-side user search, filters, and pagination', async () => {
    const result = firstValueFrom(service.listUsers({ page: 2, pageSize: 20, search: 'Ada', status: 'ACTIVE' }));
    const request = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/users` &&
      candidate.params.get('page') === '2' &&
      candidate.params.get('pageSize') === '20' &&
      candidate.params.get('search') === 'Ada' &&
      candidate.params.get('status') === 'ACTIVE');
    expect(request.request.method).toBe('GET');
    request.flush({
      data: [{ id: 'user-1', email: 'ada@example.test' }],
      pagination: { page: 2, pageSize: 20, total: 21, totalPages: 2 },
    });
    expect((await result).pagination.totalPages).toBe(2);
  });

  it('loads the complete permission catalog across server pages', async () => {
    const result = firstValueFrom(service.listPermissions());
    http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/permissions` &&
      candidate.params.get('page') === '1' &&
      candidate.params.get('pageSize') === '100')
      .flush({
        data: [{ id: 'permission-1', code: 'users.read.organization' }],
        pagination: { page: 1, pageSize: 100, total: 101, totalPages: 2 },
      });
    http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/permissions` &&
      candidate.params.get('page') === '2' &&
      candidate.params.get('pageSize') === '100')
      .flush({
        data: [{ id: 'permission-2', code: 'roles.read.organization' }],
        pagination: { page: 2, pageSize: 100, total: 101, totalPages: 2 },
      });
    expect((await result).map((permission) => permission.id)).toEqual(['permission-1', 'permission-2']);
  });

  it('includes scope when assigning and removing a user role', async () => {
    const scope = { scopeType: 'RESTAURANT' as const, scopeId: 'restaurant-1' };
    const assigned = firstValueFrom(service.assignUserRole('user-1', 'role-1', scope));
    const assignRequest = http.expectOne(`${apiBaseUrl}/users/user-1/roles`);
    expect(assignRequest.request.method).toBe('POST');
    expect(assignRequest.request.body).toEqual({ roleId: 'role-1', ...scope });
    assignRequest.flush({ data: { id: 'assignment-1' } });
    await assigned;

    const removed = firstValueFrom(service.removeUserRole('user-1', 'role-1', scope));
    const removeRequest = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/users/user-1/roles/role-1` &&
      candidate.params.get('scopeType') === scope.scopeType &&
      candidate.params.get('scopeId') === scope.scopeId);
    expect(removeRequest.request.method).toBe('DELETE');
    removeRequest.flush({ data: { removed: true } });
    await removed;
  });
});

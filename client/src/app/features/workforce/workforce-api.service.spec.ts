import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { WorkforceApiService } from './workforce-api.service';

describe('WorkforceApiService', () => {
  const apiBaseUrl = 'https://api.example.test/api/v1';
  let service: WorkforceApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: apiBaseUrl },
        { provide: TenantContextService, useValue: { restaurantId: signal('restaurant-1'), organizationId: signal('organization-1') } },
      ],
    });
    service = TestBed.inject(WorkforceApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends supported server-side staff filters and pagination', async () => {
    const result = firstValueFrom(service.listStaff({
      page: 2,
      pageSize: 10,
      search: 'Ada',
      outletId: 'outlet-1',
      employmentStatus: 'ACTIVE',
      employmentType: 'FULL_TIME',
      departmentId: 'department-1',
      jobTitleId: 'job-title-1',
    }));
    const request = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/workforce/staff` &&
      candidate.params.get('page') === '2' &&
      candidate.params.get('pageSize') === '10' &&
      candidate.params.get('search') === 'Ada' &&
      candidate.params.get('outletId') === 'outlet-1' &&
      candidate.params.get('employmentStatus') === 'ACTIVE' &&
      candidate.params.get('employmentType') === 'FULL_TIME' &&
      candidate.params.get('departmentId') === 'department-1' &&
      candidate.params.get('jobTitleId') === 'job-title-1');
    request.flush({
      data: [{ id: 'staff-1', employeeNumber: 'EMP-000001' }],
      pagination: { page: 2, pageSize: 10, total: 11, totalPages: 2 },
    });
    expect((await result).pagination.totalPages).toBe(2);
  });

  it('uses canonical staff, outlet assignment, and catalog routes', async () => {
    const create = firstValueFrom(service.createStaff({
      userId: 'user-1',
      primaryOutletId: 'outlet-1',
      firstName: 'Ada',
      lastName: 'Lovelace',
      joiningDate: '2026-10-15',
      employmentType: 'FULL_TIME',
    }));
    const createRequest = http.expectOne(`${apiBaseUrl}/workforce/staff`);
    expect(createRequest.request.method).toBe('POST');
    createRequest.flush({ data: { id: 'staff-1', employeeNumber: 'EMP-000001' } });
    expect((await create).data.id).toBe('staff-1');

    const detail = firstValueFrom(service.getStaff('staff-1'));
    http.expectOne(`${apiBaseUrl}/workforce/staff/staff-1`).flush({ data: { id: 'staff-1', firstName: 'Ada' } });
    expect((await detail).data.firstName).toBe('Ada');

    const assignments = firstValueFrom(service.listOutletAssignments('staff-1'));
    http.expectOne(`${apiBaseUrl}/workforce/staff/staff-1/outlets`).flush({ data: [] });
    expect((await assignments).data).toEqual([]);

    const departments = firstValueFrom(service.listCatalog('departments'));
    http.expectOne(`${apiBaseUrl}/workforce/departments`).flush({ data: [{ id: 'dept-1', name: 'Front of House' }] });
    expect((await departments).data[0].name).toBe('Front of House');

    const update = firstValueFrom(service.updateOutletAssignment('staff-1', 'assignment-2', { endDate: '2026-10-31' }));
    const updateRequest = http.expectOne(`${apiBaseUrl}/workforce/staff/staff-1/outlets/assignment-2`);
    expect(updateRequest.request.method).toBe('PATCH');
    updateRequest.flush({ data: { id: 'assignment-2', endDate: '2026-10-31' } });
    expect((await update).data.endDate).toBe('2026-10-31');

    const remove = firstValueFrom(service.removeOutletAssignment('staff-1', 'assignment-2'));
    const removeRequest = http.expectOne(`${apiBaseUrl}/workforce/staff/staff-1/outlets/assignment-2`);
    expect(removeRequest.request.method).toBe('DELETE');
    removeRequest.flush({ data: { id: 'assignment-2', status: 'INACTIVE' } });
    expect((await remove).data.status).toBe('INACTIVE');

    const users = firstValueFrom(service.listEligibleUsers());
    const usersRequest = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/users` &&
      candidate.params.get('status') === 'ACTIVE' &&
      candidate.params.get('page') === '1' &&
      candidate.params.get('pageSize') === '100');
    usersRequest.flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 1 } });
    expect((await users).data).toEqual([]);
  });
});

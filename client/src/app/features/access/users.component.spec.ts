import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { AccessApiService, AccessRole, AccessUser } from './access-api.service';
import { UsersComponent } from './users.component';

describe('UsersComponent', () => {
  let fixture: ComponentFixture<UsersComponent>;
  let api: jasmine.SpyObj<AccessApiService>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<AccessApiService>('AccessApiService', ['listUsers', 'listRoles']);
    api.listUsers.and.returnValue(of({
      data: [{
        id: 'user-1',
        organizationId: 'organization-1',
        email: 'ada@example.test',
        firstName: 'Ada',
        lastName: 'Lovelace',
        displayName: 'Ada Lovelace',
        phone: null,
        status: 'INVITED',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      } satisfies AccessUser],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    }));
    api.listRoles.and.returnValue(of({ data: [] satisfies AccessRole[], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 0 } }));

    await TestBed.configureTestingModule({
      imports: [UsersComponent],
      providers: [
        provideRouter([]),
        { provide: AccessApiService, useValue: api },
        { provide: TenantContextService, useValue: { contextChanged$: new Subject<void>(), context: () => ({ organizationId: 'organization-1', workspaceId: null, restaurantId: null, outletId: null }), organizationId: () => 'organization-1' } },
        { provide: CapabilityService, useValue: { refreshCapabilities: () => of(true) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UsersComponent);
    fixture.detectChanges();
  });

  it('loads user records and pagination from the access API', () => {
    expect(api.listUsers).toHaveBeenCalledWith({ page: 1, pageSize: 20, search: '', status: '' });
    expect(fixture.componentInstance.users().map((user) => user.id)).toEqual(['user-1']);
    expect(fixture.componentInstance.totalUsers()).toBe(1);
  });
});

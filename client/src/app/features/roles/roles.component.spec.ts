import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { AccessApiService, AccessRole } from '../access/access-api.service';
import { RolesComponent } from './roles.component';

describe('RolesComponent', () => {
  let fixture: ComponentFixture<RolesComponent>;
  let api: jasmine.SpyObj<AccessApiService>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<AccessApiService>('AccessApiService', ['listRoles']);
    api.listRoles.and.returnValue(of({
      data: [{
        id: 'role-1',
        organizationId: 'organization-1',
        name: 'Manager',
        code: 'manager',
        description: null,
        status: 'ACTIVE',
      } satisfies AccessRole],
      pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    }));

    await TestBed.configureTestingModule({
      imports: [RolesComponent],
      providers: [
        provideRouter([]),
        { provide: AccessApiService, useValue: api },
        { provide: TenantContextService, useValue: { contextChanged$: new Subject<void>(), context: () => ({ organizationId: 'organization-1', workspaceId: null, restaurantId: null, outletId: null }), organizationId: () => 'organization-1' } },
        { provide: CapabilityService, useValue: { refreshCapabilities: () => of(true) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RolesComponent);
    fixture.detectChanges();
  });

  it('loads organization roles from the access API', () => {
    expect(api.listRoles).toHaveBeenCalledWith({ page: 1, pageSize: 100, search: '' });
    expect(fixture.componentInstance.roles().map((role) => role.id)).toEqual(['role-1']);
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RestaurantDashboardComponent } from './dashboard-restaurant.component';
import { TenantContextService } from '../../core/services/tenant-context.service';

describe('RestaurantDashboardComponent context', () => {
  let fixture: ComponentFixture<RestaurantDashboardComponent>;
  let tenant: TenantContextService;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [RestaurantDashboardComponent] });
    tenant = TestBed.inject(TenantContextService);
    tenant.initializeFromUser({
      id: 'user-1',
      organizationId: 'organization-1',
      email: 'user@example.test',
      firstName: 'Test',
      lastName: 'User',
      status: 'ACTIVE',
    });
    tenant.setContextOptions({
      organizations: [{
        id: 'organization-1', name: 'Authorized Organization', code: 'ORG', status: 'ACTIVE',
        createdAt: '', updatedAt: '',
      }],
      workspaces: [{
        id: 'workspace-1', organizationId: 'organization-1', name: 'Authorized Workspace',
        code: 'WS', status: 'ACTIVE', createdAt: '', updatedAt: '',
      }],
      restaurants: [{
        id: 'restaurant-1', workspaceId: 'workspace-1', name: 'Authorized Restaurant',
        code: 'REST', status: 'ACTIVE', currency: 'USD', timeZone: 'UTC',
        createdAt: '', updatedAt: '',
      }],
      outlets: [{
        id: 'outlet-1', restaurantId: 'restaurant-1', name: 'Authorized Outlet',
        code: 'OUT', status: 'ACTIVE', timezone: 'UTC', createdAt: '', updatedAt: '',
      }],
    });
    tenant.selectWorkspace('workspace-1');
    tenant.selectRestaurant('restaurant-1');
    fixture = TestBed.createComponent(RestaurantDashboardComponent);
  });

  afterEach(() => tenant.clear());

  it('displays authorized context names rather than mock values or internal IDs', () => {
    fixture.detectChanges();

    const context = fixture.nativeElement.querySelector('.context-strip').textContent as string;
    expect(context).toContain('Authorized Organization');
    expect(context).toContain('Authorized Workspace');
    expect(context).toContain('Authorized Restaurant');
    expect(context).toContain('Restaurant-wide');
    expect(context).not.toContain('organization-1');
    expect(context).not.toContain('All organizations');

    tenant.selectOutlet('outlet-1');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.context-strip').textContent).toContain('Authorized Outlet');
  });
});

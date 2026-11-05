import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal, WritableSignal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { Customer, CustomersApiService } from './customers-api.service';
import { CustomerCrudComponent } from './customer-crud.component';

describe('CustomerCrudComponent', () => {
  const customer: Customer = {
    id: 'customer-1',
    organizationId: 'organization-1',
    workspaceId: 'workspace-1',
    restaurantId: 'restaurant-1',
    customerNumber: 'CUS-000001',
    firstName: 'Ada',
    lastName: 'Lovelace',
    displayName: null,
    phone: '555-0100',
    email: 'ada@example.test',
    dateOfBirth: null,
    gender: null,
    notes: null,
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  let fixture: ComponentFixture<CustomerCrudComponent>;
  let api: jasmine.SpyObj<CustomersApiService>;
  let capabilityList: WritableSignal<Array<{ domain: string; action: string; scope: 'RESTAURANT' }>>;
  let sessionChanges: Subject<'authenticated' | 'loggedOut'>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<CustomersApiService>('CustomersApiService', [
      'list', 'get', 'create', 'update', 'deactivate', 'listAddresses',
      'createAddress', 'updateAddress', 'deleteAddress', 'listOrders',
    ]);
    api.get.and.returnValue(of({ data: customer }));
    api.list.and.returnValue(of({
      data: [customer],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    }));
    api.listAddresses.and.returnValue(of({
      data: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
    }));
    api.listOrders.and.returnValue(of({
      data: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
    }));

    const context = signal({
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: null,
    });
    sessionChanges = new Subject<'authenticated' | 'loggedOut'>();
    capabilityList = signal([{ domain: 'customers', action: 'READ', scope: 'RESTAURANT' as const }]);
    const capabilities = {
      capabilities: capabilityList,
      loadForCurrentContext: () => of(true),
      loadForScope: () => of(true),
      canForScope: (required: { domain: string; action: string; scope: 'RESTAURANT' }, scopeId: string) =>
        scopeId === 'restaurant-1' && capabilityList().some((granted) =>
          granted.domain === required.domain &&
          granted.action === required.action &&
          granted.scope === required.scope,
        ),
      refreshForScope: () => of(true),
      authorizationDenied: () => false,
      hasError: () => false,
      loading: () => false,
    };
    const route = {
      snapshot: { routeConfig: { path: 'customers/:id' }, paramMap: convertToParamMap({ id: customer.id }) },
      paramMap: of(convertToParamMap({ id: customer.id })),
    };
    await TestBed.configureTestingModule({
      imports: [CustomerCrudComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: route },
        { provide: CustomersApiService, useValue: api },
        { provide: TenantContextService, useValue: { context, contextChanged$: new Subject() } },
        { provide: AuthService, useValue: { sessionChanges$: sessionChanges } },
        { provide: CapabilityService, useValue: capabilities },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CustomerCrudComponent);
    fixture.detectChanges();
  });

  it('loads the customer profile without requesting separately authorized address or order history', () => {
    expect(api.get).toHaveBeenCalledWith(customer.id);
    expect(api.listAddresses).not.toHaveBeenCalled();
    expect(api.listOrders).not.toHaveBeenCalled();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Ada Lovelace');
    expect(text).toContain('Address access requires a separate customer-addresses permission.');
    expect(text).toContain('Order history requires the separate customer-orders read permission.');
    expect(text).not.toContain('Loyalty');
    expect(text).not.toContain('Total spend');
  });

  it('requests address and order data only when their capabilities are present', () => {
    capabilityList.set([
      { domain: 'customers', action: 'READ', scope: 'RESTAURANT' },
      { domain: 'customer-addresses', action: 'READ', scope: 'RESTAURANT' },
      { domain: 'customer-orders', action: 'READ', scope: 'RESTAURANT' },
    ]);
    fixture.destroy();
    fixture = TestBed.createComponent(CustomerCrudComponent);
    fixture.detectChanges();

    expect(api.listAddresses).toHaveBeenCalledWith(customer.id);
    expect(api.listOrders).toHaveBeenCalledWith(customer.id, { page: 1, pageSize: 20 });
  });

  it('clears customer data when the authenticated session ends', () => {
    sessionChanges.next('loggedOut');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Ada Lovelace');
    expect(fixture.componentInstance.selectedCustomer()).toBeNull();
  });
});

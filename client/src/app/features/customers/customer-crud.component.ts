import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { normalizeApiError } from '../../core/api/api-error';
import { AuthService } from '../../core/services/auth.service';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import {
  Customer,
  CustomerAddress,
  CustomerAddressInput,
  CustomerInput,
  CustomerOrder,
  CustomerStatus,
  CustomersApiService,
} from './customers-api.service';

type PageMode = 'list' | 'detail' | 'create' | 'edit';
type LoadState = 'idle' | 'loading' | 'ready' | 'error' | 'forbidden' | 'unauthenticated' | 'not-found';

@Component({
  selector: 'app-customer-crud',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './customer-crud.component.html',
  styleUrl: './customer-crud.component.scss',
})
export class CustomerCrudComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(CustomersApiService);
  private readonly tenant = inject(TenantContextService);
  private readonly auth = inject(AuthService);
  private readonly capabilities = inject(CapabilityService);
  private readonly searchChanges = new Subject<string>();
  private listGeneration = 0;
  private profileGeneration = 0;
  private workspaceGeneration = 0;

  readonly mode = signal<PageMode>('list');
  readonly customerId = signal<string | null>(null);
  readonly customers = signal<Customer[]>([]);
  readonly addresses = signal<CustomerAddress[]>([]);
  readonly orders = signal<CustomerOrder[]>([]);
  readonly pagination = signal({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  readonly orderPagination = signal({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  readonly searchTerm = signal('');
  readonly statusFilter = signal<CustomerStatus | ''>('');
  readonly listState = signal<LoadState>('idle');
  readonly profileState = signal<LoadState>('idle');
  readonly addressState = signal<LoadState>('idle');
  readonly orderState = signal<LoadState>('idle');
  readonly pageError = signal<string | null>(null);
  readonly formError = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly addressError = signal<string | null>(null);
  readonly formBusy = signal(false);
  readonly addressBusy = signal(false);
  readonly addressFormOpen = signal(false);
  readonly editingAddressId = signal<string | null>(null);
  readonly selectedCustomer = signal<Customer | null>(null);
  readonly title = computed(() => {
    switch (this.mode()) {
      case 'list': return 'Customers';
      case 'create': return 'Create customer';
      case 'edit': return 'Edit customer';
      case 'detail': return 'Customer profile';
    }
  });

  readonly customerForm = this.fb.nonNullable.group({
    firstName: ['', [Validators.required, Validators.maxLength(120)]],
    lastName: ['', [Validators.required, Validators.maxLength(120)]],
    displayName: ['', Validators.maxLength(250)],
    phone: ['', Validators.maxLength(30)],
    email: ['', [Validators.email, Validators.maxLength(255)]],
    dateOfBirth: [''],
    gender: ['', Validators.maxLength(40)],
    status: ['ACTIVE' as CustomerStatus, Validators.required],
    notes: ['', Validators.maxLength(1000)],
  });

  readonly addressForm = this.fb.nonNullable.group({
    label: ['', Validators.maxLength(80)],
    recipientName: ['', Validators.maxLength(200)],
    phone: ['', Validators.maxLength(30)],
    addressLine1: ['', [Validators.required, Validators.maxLength(250)]],
    addressLine2: ['', Validators.maxLength(250)],
    landmark: ['', Validators.maxLength(200)],
    city: ['', [Validators.required, Validators.maxLength(120)]],
    state: ['', Validators.maxLength(120)],
    postalCode: ['', Validators.maxLength(20)],
    country: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    latitude: ['', Validators.maxLength(30)],
    longitude: ['', Validators.maxLength(30)],
    isDefault: [false],
  });

  ngOnInit(): void {
    this.searchChanges.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((term) => {
      this.searchTerm.set(term);
      if (this.mode() === 'list') this.loadCustomers(1);
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.customerId.set(params.get('id'));
      this.updateMode();
      this.prepareRoute();
    });

    this.tenant.contextChanged$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.clearWorkspace();
      this.ensureCapabilitiesAndLoad();
    });

    this.auth.sessionChanges$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((change) => {
      if (change === 'loggedOut') this.clearWorkspace();
    });
  }

  get canCreate(): boolean {
    return this.hasCapability('customers', 'CREATE');
  }

  get canUpdate(): boolean {
    return this.hasCapability('customers', 'UPDATE');
  }

  get canDeactivate(): boolean {
    return this.hasCapability('customers', 'DELETE');
  }

  get canReadAddresses(): boolean {
    return this.hasCapability('customer-addresses', 'READ');
  }

  get canCreateAddresses(): boolean {
    return this.hasCapability('customer-addresses', 'CREATE');
  }

  get canUpdateAddresses(): boolean {
    return this.hasCapability('customer-addresses', 'UPDATE');
  }

  get canDeleteAddresses(): boolean {
    return this.hasCapability('customer-addresses', 'DELETE');
  }

  get canReadOrders(): boolean {
    return this.hasCapability('customer-orders', 'READ');
  }

  get hasRestaurantContext(): boolean {
    return Boolean(this.tenant.context().restaurantId);
  }

  onSearchChange(value: string): void {
    this.searchChanges.next(value);
  }

  onStatusChange(value: string): void {
    this.statusFilter.set(value as CustomerStatus | '');
    this.loadCustomers(1);
  }

  loadCustomers(page: number): void {
    if (!this.tenant.context().restaurantId || !this.hasCapability('customers', 'READ')) return;
    const generation = ++this.listGeneration;
    this.listState.set('loading');
    this.pageError.set(null);
    this.api.list({
      page,
      pageSize: this.pagination().pageSize,
      search: this.searchTerm().trim() || undefined,
      status: this.statusFilter() || undefined,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (generation !== this.listGeneration) return;
        this.customers.set(response.data);
        this.pagination.set(response.pagination);
        this.listState.set('ready');
      },
      error: (error: unknown) => {
        if (generation !== this.listGeneration) return;
        this.customers.set([]);
        this.listState.set(this.setErrorState(error));
        this.pageError.set(this.errorMessage(error));
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  openCreate(): void {
    if (this.canCreate) void this.router.navigateByUrl('/customers/new');
  }

  openDetail(customer: Customer): void {
    void this.router.navigateByUrl(`/customers/${encodeURIComponent(customer.id)}`);
  }

  openEdit(customer: Customer): void {
    if (this.canUpdate) void this.router.navigateByUrl(`/customers/${encodeURIComponent(customer.id)}/edit`);
  }

  changePage(page: number): void {
    if (page >= 1 && page <= this.pagination().totalPages) this.loadCustomers(page);
  }

  submitCustomer(): void {
    if (this.customerForm.invalid || this.formBusy()) {
      this.customerForm.markAllAsTouched();
      return;
    }
    const mode = this.mode();
    if (mode !== 'create' && mode !== 'edit') return;
    if (mode === 'create' && !this.canCreate) return;
    if (mode === 'edit' && !this.canUpdate) return;
    const customerId = this.customerId();
    if (mode === 'edit' && !customerId) return;

    const generation = this.workspaceGeneration;
    this.formBusy.set(true);
    this.formError.set(null);
    this.fieldErrors.set({});
    const input = this.customerInput();
    const request = mode === 'create' ? this.api.create(input) : this.api.update(customerId!, input);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (generation !== this.workspaceGeneration) return;
        this.formBusy.set(false);
        void this.router.navigateByUrl(`/customers/${encodeURIComponent(response.data.id)}`);
      },
      error: (error: unknown) => {
        if (generation !== this.workspaceGeneration) return;
        this.formBusy.set(false);
        this.formError.set(this.errorMessage(error));
        this.fieldErrors.set(this.extractFieldErrors(error));
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  deactivateCustomer(): void {
    const customer = this.selectedCustomer();
    if (!customer || !this.canDeactivate || customer.status === 'INACTIVE') return;
    if (!window.confirm(`Deactivate ${this.customerName(customer)}?`)) return;
    const generation = this.workspaceGeneration;
    this.formBusy.set(true);
    this.api.deactivate(customer.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (generation !== this.workspaceGeneration) return;
        this.formBusy.set(false);
        void this.router.navigateByUrl('/customers');
      },
      error: (error: unknown) => {
        if (generation !== this.workspaceGeneration) return;
        this.formBusy.set(false);
        this.pageError.set(this.errorMessage(error));
        if (normalizeApiError(error).status === 403) this.profileState.set('forbidden');
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  startAddressCreate(): void {
    if (!this.canCreateAddresses) return;
    this.editingAddressId.set(null);
    this.addressForm.reset({ isDefault: false });
    this.addressError.set(null);
    this.addressFormOpen.set(true);
  }

  startAddressEdit(address: CustomerAddress): void {
    if (!this.canUpdateAddresses) return;
    this.editingAddressId.set(address.id);
    this.addressForm.patchValue({
      label: address.label ?? '',
      recipientName: address.recipientName ?? '',
      phone: address.phone ?? '',
      addressLine1: address.addressLine1,
      addressLine2: address.addressLine2 ?? '',
      landmark: address.landmark ?? '',
      city: address.city,
      state: address.state ?? '',
      postalCode: address.postalCode ?? '',
      country: address.country,
      latitude: address.latitude ?? '',
      longitude: address.longitude ?? '',
      isDefault: address.isDefault,
    });
    this.addressError.set(null);
    this.addressFormOpen.set(true);
  }

  cancelAddressEdit(): void {
    this.addressFormOpen.set(false);
    this.editingAddressId.set(null);
    this.addressForm.reset({ isDefault: false });
  }

  submitAddress(): void {
    const customer = this.selectedCustomer();
    if (!customer || this.addressForm.invalid || this.addressBusy()) {
      this.addressForm.markAllAsTouched();
      return;
    }
    const id = this.editingAddressId();
    if (id && !this.canUpdateAddresses) return;
    if (!id && !this.canCreateAddresses) return;

    const generation = this.workspaceGeneration;
    const profileGeneration = this.profileGeneration;
    this.addressBusy.set(true);
    this.addressError.set(null);
    const input = this.addressInput();
    const request = id
      ? this.api.updateAddress(customer.id, id, input)
      : this.api.createAddress(customer.id, input);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (generation !== this.workspaceGeneration || profileGeneration !== this.profileGeneration) return;
        this.addressBusy.set(false);
        this.cancelAddressEdit();
        this.loadAddresses(customer.id, profileGeneration);
      },
      error: (error: unknown) => {
        if (generation !== this.workspaceGeneration || profileGeneration !== this.profileGeneration) return;
        this.addressBusy.set(false);
        this.addressError.set(this.errorMessage(error));
        if (normalizeApiError(error).status === 403) this.addressState.set('forbidden');
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  deleteAddress(address: CustomerAddress): void {
    const customer = this.selectedCustomer();
    if (!customer || !this.canDeleteAddresses) return;
    if (!window.confirm(`Remove the ${address.label || 'saved'} address?`)) return;
    const generation = this.workspaceGeneration;
    const profileGeneration = this.profileGeneration;
    this.addressBusy.set(true);
    this.addressError.set(null);
    this.api.deleteAddress(customer.id, address.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (generation !== this.workspaceGeneration || profileGeneration !== this.profileGeneration) return;
        this.addressBusy.set(false);
        this.loadAddresses(customer.id, profileGeneration);
      },
      error: (error: unknown) => {
        if (generation !== this.workspaceGeneration || profileGeneration !== this.profileGeneration) return;
        this.addressBusy.set(false);
        this.addressError.set(this.errorMessage(error));
        if (normalizeApiError(error).status === 403) this.addressState.set('forbidden');
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  changeOrderPage(page: number): void {
    const customerId = this.customerId();
    if (customerId && page >= 1 && page <= this.orderPagination().totalPages) {
      this.loadOrders(customerId, this.profileGeneration, page);
    }
  }

  customerName(customer: Customer): string {
    return customer.displayName || [customer.firstName, customer.lastName].filter(Boolean).join(' ');
  }

  back(): void {
    void this.router.navigateByUrl('/customers');
  }

  private updateMode(): void {
    const path = this.route.snapshot.routeConfig?.path ?? '';
    this.mode.set(path.includes('new') ? 'create' : path.includes('edit') ? 'edit' : this.customerId() ? 'detail' : 'list');
  }

  private prepareRoute(): void {
    this.clearWorkspace();
    this.ensureCapabilitiesAndLoad();
  }

  private ensureCapabilitiesAndLoad(): void {
    if (!this.tenant.context().restaurantId) {
      this.listState.set('error');
      this.profileState.set('error');
      this.pageError.set('Select an authorized restaurant to view customer records.');
      return;
    }
    const restaurantId = this.tenant.context().restaurantId;
    if (!restaurantId) return;
    const generation = this.workspaceGeneration;
    this.capabilities.loadForScope('RESTAURANT', restaurantId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((loaded) => {
      if (generation !== this.workspaceGeneration) return;
      if (!loaded) {
        this.pageError.set(this.capabilities.authorizationDenied()
          ? "You don't have permission to access this restaurant."
          : 'Customer permissions could not be loaded. Try again.');
        this.listState.set(this.capabilities.authorizationDenied() ? 'forbidden' : 'error');
        this.profileState.set(this.capabilities.authorizationDenied() ? 'forbidden' : 'error');
        return;
      }
      switch (this.mode()) {
        case 'list':
          if (this.hasCapability('customers', 'READ')) this.loadCustomers(1);
          else this.listState.set('forbidden');
          break;
        case 'create':
          if (!this.hasCapability('customers', 'CREATE')) this.profileState.set('forbidden');
          break;
        case 'edit':
          if (!this.hasCapability('customers', 'UPDATE')) this.profileState.set('forbidden');
          else this.loadProfile();
          break;
        case 'detail':
          if (!this.hasCapability('customers', 'READ')) this.profileState.set('forbidden');
          else this.loadProfile();
          break;
      }
    });
  }

  private loadProfile(): void {
    const id = this.customerId();
    if (!id) {
      this.profileState.set('not-found');
      return;
    }
    const generation = ++this.profileGeneration;
    this.selectedCustomer.set(null);
    this.addresses.set([]);
    this.orders.set([]);
    this.profileState.set('loading');
    this.pageError.set(null);
    this.api.get(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (generation !== this.profileGeneration) return;
        this.selectedCustomer.set(response.data);
        this.profileState.set('ready');
        if (this.mode() === 'edit') this.patchCustomerForm(response.data);
        if (this.mode() === 'detail') {
          if (this.canReadAddresses) this.loadAddresses(id, generation);
          else this.addressState.set('forbidden');
          if (this.canReadOrders) this.loadOrders(id, generation);
          else this.orderState.set('forbidden');
        }
      },
      error: (error: unknown) => {
        if (generation !== this.profileGeneration) return;
        this.profileState.set(this.setErrorState(error));
        this.pageError.set(this.errorMessage(error));
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  private loadAddresses(customerId: string, generation: number): void {
    this.addressState.set('loading');
    this.api.listAddresses(customerId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (generation !== this.profileGeneration) return;
        this.addresses.set(response.data);
        this.addressState.set('ready');
      },
      error: (error: unknown) => {
        if (generation !== this.profileGeneration) return;
        this.addresses.set([]);
        this.addressState.set(this.setErrorState(error));
        this.addressError.set(this.errorMessage(error));
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  private loadOrders(customerId: string, generation: number, page = 1): void {
    this.orderState.set('loading');
    this.api.listOrders(customerId, { page, pageSize: this.orderPagination().pageSize }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (generation !== this.profileGeneration) return;
        this.orders.set(response.data);
        this.orderPagination.set(response.pagination);
        this.orderState.set('ready');
      },
      error: (error: unknown) => {
        if (generation !== this.profileGeneration) return;
        this.orders.set([]);
        this.orderState.set(this.setErrorState(error));
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  private customerInput(): CustomerInput {
    const value = this.customerForm.getRawValue();
    return {
      firstName: value.firstName.trim(),
      lastName: value.lastName.trim(),
      displayName: this.nullIfBlank(value.displayName),
      phone: this.nullIfBlank(value.phone),
      email: this.nullIfBlank(value.email),
      dateOfBirth: value.dateOfBirth || null,
      gender: this.nullIfBlank(value.gender),
      status: value.status,
      notes: this.nullIfBlank(value.notes),
    };
  }

  private addressInput(): CustomerAddressInput {
    const value = this.addressForm.getRawValue();
    return {
      label: this.nullIfBlank(value.label),
      recipientName: this.nullIfBlank(value.recipientName),
      phone: this.nullIfBlank(value.phone),
      addressLine1: value.addressLine1.trim(),
      addressLine2: this.nullIfBlank(value.addressLine2),
      landmark: this.nullIfBlank(value.landmark),
      city: value.city.trim(),
      state: this.nullIfBlank(value.state),
      postalCode: this.nullIfBlank(value.postalCode),
      country: value.country.trim(),
      latitude: this.nullIfBlank(value.latitude),
      longitude: this.nullIfBlank(value.longitude),
      isDefault: value.isDefault,
    };
  }

  private patchCustomerForm(customer: Customer): void {
    this.customerForm.patchValue({
      firstName: customer.firstName,
      lastName: customer.lastName,
      displayName: customer.displayName ?? '',
      phone: customer.phone ?? '',
      email: customer.email ?? '',
      dateOfBirth: customer.dateOfBirth?.slice(0, 10) ?? '',
      gender: customer.gender ?? '',
      status: customer.status,
      notes: customer.notes ?? '',
    });
  }

  private hasCapability(domain: string, action: string): boolean {
    const restaurantId = this.tenant.context().restaurantId;
    return !!restaurantId && this.capabilities.canForScope(
      { domain, action, scope: 'RESTAURANT' },
      restaurantId,
    );
  }

  private setErrorState(error: unknown): LoadState {
    const status = normalizeApiError(error).status;
    return status === 403 ? 'forbidden' : status === 401 ? 'unauthenticated' : status === 404 ? 'not-found' : 'error';
  }

  private errorMessage(error: unknown): string {
    return normalizeApiError(error).userMessage;
  }

  private refreshCapabilitiesIfForbidden(error: unknown): void {
    if (normalizeApiError(error).status === 403) {
      const restaurantId = this.tenant.context().restaurantId;
      if (restaurantId) {
        this.capabilities.refreshForScope('RESTAURANT', restaurantId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
      }
    }
  }

  private extractFieldErrors(error: unknown): Record<string, string> {
    const details = normalizeApiError(error).details;
    if (typeof details !== 'object' || details === null || Array.isArray(details)) return {};
    return Object.fromEntries(Object.entries(details).flatMap(([field, message]) => {
      if (typeof message === 'string') return [[field, message]];
      if (Array.isArray(message) && typeof message[0] === 'string') return [[field, message[0]]];
      return [];
    }));
  }

  private nullIfBlank(value: string | null | undefined): string | null {
    return value?.trim() || null;
  }

  private clearWorkspace(): void {
    this.workspaceGeneration += 1;
    this.listGeneration += 1;
    this.profileGeneration += 1;
    this.customers.set([]);
    this.addresses.set([]);
    this.orders.set([]);
    this.selectedCustomer.set(null);
    this.pagination.set({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
    this.orderPagination.set({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
    this.listState.set('idle');
    this.profileState.set('idle');
    this.addressState.set('idle');
    this.orderState.set('idle');
    this.pageError.set(null);
    this.formError.set(null);
    this.addressError.set(null);
    this.fieldErrors.set({});
    this.formBusy.set(false);
    this.addressBusy.set(false);
    this.addressFormOpen.set(false);
    this.editingAddressId.set(null);
    this.customerForm.reset({ status: 'ACTIVE' });
    this.addressForm.reset({ isDefault: false });
  }
}

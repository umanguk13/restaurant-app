import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { normalizeApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import {
  InventoryItemManagementApiService,
  InventoryItemStatus,
  InventoryItemType,
  InventoryMasterCategory,
  InventoryMasterItem,
  InventoryMasterItemInput,
  InventoryMasterUnit,
} from './inventory-item-management-api.service';

type LoadState = 'loading' | 'ready' | 'empty' | 'error' | 'unauthorized' | 'context-required';
type EditorMode = 'detail' | 'create' | 'edit';

const DECIMAL = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?$/;

@Component({
  selector: 'app-inventory-item-management',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './inventory-item-management.component.html',
  styleUrl: './inventory-item-management.component.scss',
})
export class InventoryItemManagementComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(InventoryItemManagementApiService);
  private readonly tenant = inject(TenantContextService);
  private readonly capabilities = inject(CapabilityService);
  private contextGeneration = 0;
  private listGeneration = 0;
  private detailGeneration = 0;

  readonly items = signal<InventoryMasterItem[]>([]);
  readonly categories = signal<InventoryMasterCategory[]>([]);
  readonly units = signal<InventoryMasterUnit[]>([]);
  readonly selectedItem = signal<InventoryMasterItem | null>(null);
  readonly state = signal<LoadState>('loading');
  readonly error = signal<string | null>(null);
  readonly detailError = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  readonly busy = signal(false);
  readonly editorMode = signal<EditorMode>('detail');
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly total = signal(0);
  readonly search = signal('');
  readonly categoryFilter = signal('');
  readonly statusFilter = signal<'ALL' | InventoryItemStatus>('ACTIVE');
  readonly canRead = computed(() => this.capabilities.canForScope(
    { domain: 'inventory', action: 'READ', scope: 'RESTAURANT' },
    this.tenant.context().restaurantId ?? '',
  ));
  readonly canCreate = computed(() => this.capability('CREATE'));
  readonly canUpdate = computed(() => this.capability('UPDATE'));
  readonly outlets = this.tenant.outlets;
  readonly itemTypes: InventoryItemType[] = ['RAW_MATERIAL', 'PACKAGING', 'CONSUMABLE', 'OTHER'];
  readonly itemStatuses: InventoryItemStatus[] = ['ACTIVE', 'INACTIVE'];

  readonly form = this.fb.nonNullable.group({
    sku: ['', [Validators.required, Validators.maxLength(120)]],
    name: ['', [Validators.required, Validators.maxLength(200)]],
    categoryId: ['', Validators.required],
    unitId: ['', Validators.required],
    description: ['', Validators.maxLength(500)],
    itemType: ['RAW_MATERIAL' as InventoryItemType, Validators.required],
    status: ['ACTIVE' as InventoryItemStatus, Validators.required],
    outletId: [''],
    minimumStockLevel: ['0', [Validators.required, Validators.pattern(DECIMAL)]],
    reorderLevel: ['0', [Validators.required, Validators.pattern(DECIMAL)]],
    reorderQuantity: ['0', [Validators.required, Validators.pattern(DECIMAL)]],
    maximumStockLevel: ['', Validators.pattern(DECIMAL)],
    defaultCost: ['0', [Validators.required, Validators.pattern(DECIMAL)]],
    barcode: ['', Validators.maxLength(120)],
    trackBatch: [false],
    trackExpiry: [false],
    isPerishable: [false],
  });

  constructor() {
    effect(() => {
      const { restaurantId, outletId } = this.tenant.context();
      this.tenant.outlets();
      const generation = ++this.contextGeneration;
      this.listGeneration += 1;
      this.detailGeneration += 1;
      untracked(() => this.clearContextData());
      if (!restaurantId) {
        this.state.set('context-required');
        return;
      }
      this.state.set('loading');
      untracked(() => this.capabilities.loadForScope('RESTAURANT', restaurantId).subscribe((loaded) => {
        if (generation !== this.contextGeneration) return;
        if (!loaded || !this.canRead()) {
          this.state.set('unauthorized');
          this.error.set('You do not have permission to view inventory items for this restaurant.');
          return;
        }
        forkJoin({
          categories: this.api.listCategories(restaurantId),
          units: this.api.listUnits(restaurantId),
        }).subscribe({
          next: ({ categories, units }) => {
            if (generation !== this.contextGeneration) return;
            this.categories.set(categories);
            this.units.set(units);
            this.loadPage(1, restaurantId, outletId, generation);
          },
          error: (error: unknown) => {
            if (generation !== this.contextGeneration) return;
            this.state.set('error');
            this.error.set(normalizeApiError(error).userMessage);
          },
        });
      }));
    });
  }

  loadPage(page: number, restaurantId = this.tenant.context().restaurantId, outletId = this.tenant.context().outletId, contextGeneration = this.contextGeneration): void {
    if (!restaurantId) {
      this.state.set('context-required');
      return;
    }
    const generation = ++this.listGeneration;
    this.page.set(page);
    this.state.set('loading');
    this.error.set(null);
    const itemStatus = this.statusFilter();
    const query = {
      page,
      pageSize: 20,
      ...(this.search().trim() ? { search: this.search().trim() } : {}),
      ...(this.categoryFilter() ? { categoryId: this.categoryFilter() } : {}),
      ...(itemStatus !== 'ALL' ? { status: itemStatus } : {}),
    };
    this.api.list(restaurantId, outletId, query).subscribe({
      next: (response) => {
        if (generation !== this.listGeneration || contextGeneration !== this.contextGeneration) return;
        this.items.set(response.data);
        this.total.set(response.pagination.total);
        this.totalPages.set(Math.max(response.pagination.totalPages, 1));
        this.page.set(response.pagination.page);
        this.state.set(response.data.length ? 'ready' : 'empty');
        if (this.selectedItem() && !response.data.some((item) => item.id === this.selectedItem()?.id)) {
          this.selectedItem.set(null);
        }
      },
      error: (error: unknown) => {
        if (generation !== this.listGeneration || contextGeneration !== this.contextGeneration) return;
        const normalized = normalizeApiError(error);
        this.error.set(normalized.userMessage);
        this.state.set(normalized.status === 401 || normalized.status === 403 ? 'unauthorized' : 'error');
      },
    });
  }

  applyFilters(): void {
    this.loadPage(1);
  }

  select(item: InventoryMasterItem): void {
    const generation = ++this.detailGeneration;
    const contextGeneration = this.contextGeneration;
    this.editorMode.set('detail');
    this.selectedItem.set(null);
    this.detailError.set(null);
    this.api.get(item.id).subscribe({
      next: ({ data }) => {
        if (generation !== this.detailGeneration || contextGeneration !== this.contextGeneration) return;
        this.selectedItem.set(data);
      },
      error: (error: unknown) => {
        if (generation !== this.detailGeneration || contextGeneration !== this.contextGeneration) return;
        this.detailError.set(normalizeApiError(error).userMessage);
      },
    });
  }

  create(): void {
    if (!this.canCreate() || this.busy()) return;
    this.selectedItem.set(null);
    this.success.set(null);
    this.error.set(null);
    this.resetForm();
    this.editorMode.set('create');
  }

  edit(): void {
    const item = this.selectedItem();
    if (!item || !this.canUpdate() || this.busy()) return;
    this.success.set(null);
    this.error.set(null);
    this.form.reset({
      sku: item.sku,
      name: item.name,
      categoryId: item.categoryId,
      unitId: item.unitId,
      description: item.description ?? '',
      itemType: item.itemType,
      status: item.status,
      outletId: item.outletId ?? '',
      minimumStockLevel: item.minimumStockLevel,
      reorderLevel: item.reorderLevel,
      reorderQuantity: item.reorderQuantity,
      maximumStockLevel: item.maximumStockLevel ?? '',
      defaultCost: item.defaultCost,
      barcode: item.barcode ?? '',
      trackBatch: item.trackBatch,
      trackExpiry: item.trackExpiry,
      isPerishable: item.isPerishable,
    });
    this.editorMode.set('edit');
  }

  cancelEdit(): void {
    this.editorMode.set('detail');
    this.error.set(null);
    this.resetForm();
  }

  save(): void {
    const { restaurantId } = this.tenant.context();
    const item = this.selectedItem();
    const creating = this.editorMode() === 'create';
    if (this.busy() || !restaurantId || (creating ? !this.canCreate() : !this.canUpdate())) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.error.set('Complete the required fields using valid non-negative values with at most six decimal places.');
      return;
    }
    const value = this.form.getRawValue();
    const maximum = value.maximumStockLevel.trim();
    if (Number(value.minimumStockLevel) > Number(value.reorderLevel) ||
        (maximum !== '' && (Number(value.minimumStockLevel) > Number(maximum) || Number(value.reorderLevel) > Number(maximum)))) {
      this.error.set('Minimum stock and reorder levels must not exceed the maximum stock level.');
      return;
    }
    const input: InventoryMasterItemInput = {
      categoryId: value.categoryId,
      unitId: value.unitId,
      sku: value.sku.trim(),
      name: value.name.trim(),
      description: value.description.trim() || null,
      itemType: value.itemType,
      status: value.status,
      minimumStockLevel: value.minimumStockLevel,
      reorderLevel: value.reorderLevel,
      reorderQuantity: value.reorderQuantity,
      maximumStockLevel: maximum || null,
      trackBatch: value.trackBatch,
      trackExpiry: value.trackExpiry,
      isPerishable: value.isPerishable,
      defaultCost: value.defaultCost,
      barcode: value.barcode.trim() || null,
    };
    const contextGeneration = this.contextGeneration;
    this.busy.set(true);
    this.error.set(null);
    this.success.set(null);
    const request = creating
      ? this.api.create(restaurantId, value.outletId || null, input)
      : item
        ? this.api.update(item.id, value.outletId || null, input)
        : null;
    if (!request) {
      this.busy.set(false);
      this.error.set('Select an inventory item before editing.');
      return;
    }
    request.subscribe({
      next: ({ data }) => {
        if (contextGeneration !== this.contextGeneration) return;
        this.busy.set(false);
        this.selectedItem.set(data);
        this.editorMode.set('detail');
        this.success.set(creating ? 'Inventory item created.' : 'Inventory item updated. Stock balances were not changed.');
        this.loadPage(this.page());
      },
      error: (error: unknown) => {
        if (contextGeneration !== this.contextGeneration) return;
        this.busy.set(false);
        const normalized = normalizeApiError(error);
        this.error.set(normalized.userMessage);
        if (normalized.status === 403) this.capabilities.refreshForScope('RESTAURANT', restaurantId).subscribe();
      },
    });
  }

  categoryName(id: string): string {
    return this.categories().find((category) => category.id === id)?.name ?? id;
  }

  unitName(id: string): string {
    const unit = this.units().find((candidate) => candidate.id === id);
    return unit ? `${unit.name} (${unit.code})` : id;
  }

  outletName(id: string | null): string {
    return id ? this.outlets().find((outlet) => outlet.id === id)?.name ?? id : 'Shared across restaurant outlets';
  }

  private capability(action: 'CREATE' | 'UPDATE'): boolean {
    const restaurantId = this.tenant.context().restaurantId;
    return !!restaurantId && this.capabilities.canForScope(
      { domain: 'inventory', action, scope: 'RESTAURANT' },
      restaurantId,
    );
  }

  private clearContextData(): void {
    this.items.set([]);
    this.categories.set([]);
    this.units.set([]);
    this.selectedItem.set(null);
    this.total.set(0);
    this.totalPages.set(1);
    this.page.set(1);
    this.editorMode.set('detail');
    this.error.set(null);
    this.detailError.set(null);
    this.success.set(null);
    this.busy.set(false);
    this.search.set('');
    this.categoryFilter.set('');
    this.statusFilter.set('ACTIVE');
    this.resetForm();
  }

  private resetForm(): void {
    this.form.reset({
      sku: '',
      name: '',
      categoryId: this.categories()[0]?.id ?? '',
      unitId: this.units()[0]?.id ?? '',
      description: '',
      itemType: 'RAW_MATERIAL',
      status: 'ACTIVE',
      outletId: '',
      minimumStockLevel: '0',
      reorderLevel: '0',
      reorderQuantity: '0',
      maximumStockLevel: '',
      defaultCost: '0',
      barcode: '',
      trackBatch: false,
      trackExpiry: false,
      isPerishable: false,
    });
  }
}

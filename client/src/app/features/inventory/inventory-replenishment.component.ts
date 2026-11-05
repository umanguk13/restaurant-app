import { CommonModule } from '@angular/common';
import { Component, Input, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { normalizeApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { ApplicationContextService } from '../../core/services/application-context.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { InventoryStockAlert, ReorderConfiguration, ReplenishmentApiService } from './replenishment-api.service';

type ViewMode = 'alerts' | 'settings';
type LoadState = 'loading' | 'ready' | 'empty' | 'error' | 'unauthorized' | 'context-required';

@Component({
  selector: 'app-inventory-replenishment',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './inventory-replenishment.component.html',
  styleUrl: './inventory-replenishment.component.scss',
})
export class InventoryReplenishmentComponent {
  @Input({ required: true }) mode: ViewMode = 'alerts';

  private readonly api = inject(ReplenishmentApiService);
  private readonly tenant = inject(TenantContextService);
  private readonly applicationContext = inject(ApplicationContextService);
  private readonly capabilities = inject(CapabilityService);
  private readonly router = inject(Router);
  private request: Subscription | null = null;
  private generation = 0;

  readonly state = signal<LoadState>('loading');
  readonly error = signal<string | null>(null);
  readonly alerts = signal<InventoryStockAlert[]>([]);
  readonly configurations = signal<ReorderConfiguration[]>([]);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly total = signal(0);
  readonly search = signal('');
  readonly statusFilter = signal<'LOW' | 'NORMAL' | 'ALL'>('LOW');
  readonly selected = signal<ReorderConfiguration | null>(null);
  readonly reorderPoint = signal('');
  readonly reorderQuantity = signal('');
  readonly maximumStockLevel = signal('');
  readonly enabled = signal(true);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly saveSuccess = signal<string | null>(null);
  readonly canRead = computed(() => this.capabilities.can({
    domain: 'inventory-reorder', action: 'READ', scope: 'OUTLET',
  }));
  readonly canManage = computed(() => this.capabilities.can({
    domain: 'inventory-reorder', action: 'MANAGE', scope: 'OUTLET',
  }));

  constructor() {
    effect(() => {
      const context = this.tenant.context();
      const contextState = this.applicationContext.state();
      this.generation += 1;
      const generation = this.generation;
      this.request?.unsubscribe();
      this.clearData();
      if (contextState !== 'ready' || !context.restaurantId || !context.outletId) {
        this.state.set('context-required');
        return;
      }
      untracked(() => {
        this.capabilities.loadForCurrentContext().subscribe((loaded) => {
          if (generation !== this.generation) return;
          if (!loaded || !this.canRead()) {
            this.state.set('unauthorized');
            this.error.set('You do not have permission to view inventory reorder information.');
            return;
          }
          this.loadPage(1, generation);
        });
      });
    });
  }

  refresh(): void {
    const generation = ++this.generation;
    this.request?.unsubscribe();
    this.clearData();
    this.state.set('loading');
    this.capabilities.refresh().subscribe((loaded) => {
      if (generation !== this.generation) return;
      if (!loaded || !this.canRead()) {
        this.state.set('unauthorized');
        this.error.set('You do not have permission to view inventory reorder information.');
        return;
      }
      this.loadPage(1, generation);
    });
  }

  applyFilters(): void {
    this.loadPage(1);
  }

  loadPage(page: number, generation = ++this.generation): void {
    const context = this.tenant.context();
    if (!context.restaurantId || !context.outletId) {
      this.clearData();
      this.state.set('context-required');
      return;
    }
    this.request?.unsubscribe();
    this.page.set(page);
    this.state.set('loading');
    this.error.set(null);
    const query = {
      page,
      pageSize: 20,
      ...(this.search().trim() ? { search: this.search().trim() } : {}),
      ...(this.mode === 'alerts' && this.statusFilter() !== 'LOW'
        ? { status: this.statusFilter() }
        : {}),
    };
    const request = this.mode === 'alerts'
      ? this.api.listAlerts(query)
      : this.api.listConfigurations(query);
    this.request = request.subscribe({
      next: (response) => {
        if (generation !== this.generation) return;
        const data = response.data;
        this.alerts.set(this.mode === 'alerts' ? data as InventoryStockAlert[] : []);
        this.configurations.set(this.mode === 'settings' ? data as ReorderConfiguration[] : []);
        this.total.set(response.pagination.total);
        this.totalPages.set(response.pagination.totalPages);
        this.state.set(data.length ? 'ready' : 'empty');
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        const normalized = normalizeApiError(error);
        this.error.set(normalized.userMessage);
        this.state.set(normalized.status === 401 || normalized.status === 403 ? 'unauthorized' : 'error');
        if (normalized.status === 403) this.capabilities.refresh().subscribe();
      },
    });
  }

  selectConfiguration(configuration: ReorderConfiguration): void {
    if (!this.canManage()) return;
    this.selected.set(configuration);
    this.reorderPoint.set(configuration.reorderPoint ?? '');
    this.reorderQuantity.set(configuration.reorderQuantity ?? '');
    this.maximumStockLevel.set(configuration.maximumStockLevel ?? '');
    this.enabled.set(configuration.id ? configuration.enabled : true);
    this.saveError.set(null);
    this.saveSuccess.set(null);
  }

  setReorderPoint(value: string | number | null): void {
    this.reorderPoint.set(value === null ? '' : String(value));
  }

  setReorderQuantity(value: string | number | null): void {
    this.reorderQuantity.set(value === null ? '' : String(value));
  }

  setMaximumStockLevel(value: string | number | null): void {
    this.maximumStockLevel.set(value === null ? '' : String(value));
  }

  saveConfiguration(): void {
    const selected = this.selected();
    if (!selected || !this.canManage() || this.saving()) return;
    const point = this.reorderPoint().trim();
    const quantity = this.reorderQuantity().trim();
    const maximum = this.maximumStockLevel().trim();
    const decimal = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?$/;
    if (!decimal.test(point) || !decimal.test(quantity) || (maximum !== '' && !decimal.test(maximum))) {
      this.saveError.set('Enter valid non-negative decimal values with at most six decimal places.');
      return;
    }
    if (Number(quantity) <= 0) {
      this.saveError.set('Reorder quantity must be greater than zero.');
      return;
    }
    if (maximum !== '' && (Number(maximum) < Number(point) || Number(maximum) < Number(quantity))) {
      this.saveError.set('Maximum stock level must be at least the reorder point and reorder quantity.');
      return;
    }

    this.saving.set(true);
    this.saveError.set(null);
    this.saveSuccess.set(null);
    const generation = this.generation;
    this.api.saveConfiguration({
      inventoryItemId: selected.inventoryItemId,
      reorderPoint: point,
      reorderQuantity: quantity,
      maximumStockLevel: maximum || null,
      enabled: this.enabled(),
    }).subscribe({
      next: () => {
        if (generation !== this.generation) return;
        this.selected.set(null);
        this.saveSuccess.set('Reorder configuration saved.');
        this.saving.set(false);
        this.loadPage(this.page(), generation);
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        const normalized = normalizeApiError(error);
        this.saveError.set(normalized.userMessage);
        this.saving.set(false);
        if (normalized.status === 403) this.capabilities.refresh().subscribe();
      },
    });
  }

  createPurchaseOrder(alert: InventoryStockAlert): void {
    const quantity = alert.recommendedReplenishmentQuantity;
    if (alert.status !== 'LOW' || quantity === null) return;
    void this.router.navigate(['/procurement/new'], {
      queryParams: {
        section: 'purchase-orders',
        inventoryItemId: alert.inventoryItemId,
        quantity,
        outletId: alert.outletId,
      },
    });
  }

  changePage(page: number): void {
    if (page < 1 || page > this.totalPages()) return;
    this.loadPage(page);
  }

  private clearData(): void {
    this.alerts.set([]);
    this.configurations.set([]);
    this.selected.set(null);
    this.saveError.set(null);
    this.saveSuccess.set(null);
    this.error.set(null);
    this.page.set(1);
    this.totalPages.set(1);
    this.total.set(0);
  }
}

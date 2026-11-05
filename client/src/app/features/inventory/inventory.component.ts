import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { normalizeApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { InventoryItem, InventoryMovement, InventoryService, InventoryStatus, StockMovementType } from './inventory.service';
import { InventoryReplenishmentComponent } from './inventory-replenishment.component';
import { InventoryItemManagementComponent } from './inventory-item-management.component';
import { InventoryRecipesComponent } from './inventory-recipes.component';

@Component({
  selector: 'app-inventory',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, InventoryReplenishmentComponent, InventoryItemManagementComponent, InventoryRecipesComponent],
  templateUrl: './inventory.component.html',
  styleUrl: './inventory.component.scss',
})
export class InventoryComponent {
  private readonly tenant = inject(TenantContextService);
  private readonly capabilities = inject(CapabilityService);
  readonly inventoryService = inject(InventoryService);
  private contextGeneration = 0;

  readonly filters = {
    category: signal('All'),
    status: signal('All'),
    search: signal(''),
  };
  readonly workspace = signal<'stock' | 'items' | 'alerts' | 'movements' | 'consumptions' | 'settings' | 'recipes'>('stock');
  readonly movementFilters = {
    inventoryItemId: signal(''),
    movementType: signal(''),
    referenceType: signal(''),
    referenceId: signal(''),
    fromDate: signal(''),
    toDate: signal(''),
    batchNumber: signal(''),
    lotNumber: signal(''),
    actorUserId: signal(''),
  };
  readonly movementTypes: StockMovementType[] = [
    'OPENING_BALANCE', 'PURCHASE_RECEIPT', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT',
    'TRANSFER_OUT', 'TRANSFER_IN', 'SALE_CONSUMPTION', 'SALE_CONSUMPTION_REVERSAL', 'WASTE', 'DAMAGE',
    'RETURN_IN', 'RETURN_OUT', 'RESERVATION', 'RELEASE', 'CORRECTION',
  ];
  readonly inventory = this.inventoryService.inventory;
  readonly movements = this.inventoryService.movements;
  readonly state = this.inventoryService.state;
  readonly error = this.inventoryService.error;
  readonly selectedItem = computed(() =>
    this.inventory().find((item) => item.id === this.inventoryService.selectedItemId()) ?? null);
  readonly selectedMovement = computed(() =>
    this.movements().find((movement) => movement.id === this.inventoryService.selectedMovementId()) ?? null);
  readonly canConsumeStock = computed(() =>
    this.capabilities.can({ domain: 'inventory-stock', action: 'CONSUME', scope: 'OUTLET' }));
  readonly canAdjustStock = computed(() =>
    this.capabilities.can({ domain: 'inventory-stock', action: 'ADJUST', scope: 'OUTLET' }));
  readonly canTransferStock = computed(() => {
    const restaurantId = this.tenant.context().restaurantId;
    return !!restaurantId && this.capabilities.canForScope(
      { domain: 'inventory-stock', action: 'TRANSFER', scope: 'RESTAURANT' },
      restaurantId,
    );
  });
  readonly transferDestinations = computed(() => {
    const { restaurantId, outletId } = this.tenant.context();
    return this.tenant.outlets().filter((outlet) =>
      outlet.restaurantId === restaurantId && outlet.id !== outletId);
  });
  readonly selectedItemMovements = computed(() =>
    this.movements().filter((movement) => movement.itemId === this.inventoryService.selectedItemId()).slice(0, 4));
  readonly categoryOptions = this.inventoryService.categories;
  readonly statuses: Array<'All' | InventoryStatus> = ['All', 'HEALTHY', 'LOW_STOCK', 'OUT_OF_STOCK'];
  readonly summary = computed(() => {
    const items = this.inventory();
    const lowStock = items.filter((item) => this.getItemStatus(item) === 'LOW_STOCK').length;
    const outOfStock = items.filter((item) => this.getItemStatus(item) === 'OUT_OF_STOCK').length;
    return {
      totalItems: this.inventoryService.inventoryTotal(),
      lowStock,
      outOfStock,
    };
  });
  readonly filteredInventory = computed(() => this.inventoryService.getFilteredInventory(
    '',
    'All',
    this.filters.status(),
    'All',
  ));
  readonly alerts = computed(() => ({
    lowStock: this.inventory().filter((item) => this.getItemStatus(item) === 'LOW_STOCK'),
    outOfStock: this.inventory().filter((item) => this.getItemStatus(item) === 'OUT_OF_STOCK'),
  }));
  readonly consumeQuantity = signal('');
  readonly consumeReferenceId = signal('');
  readonly consuming = signal(false);
  readonly consumeError = signal<string | null>(null);
  readonly consumeSuccess = signal<string | null>(null);
  readonly adjustmentDirection = signal<'IN' | 'OUT'>('IN');
  readonly adjustmentQuantity = signal('');
  readonly adjustmentReason = signal('');
  readonly adjustmentNotes = signal('');
  readonly adjustmentUnitCost = signal('');
  readonly adjustmentBatchNumber = signal('');
  readonly adjustmentLotNumber = signal('');
  readonly adjustmentExpiryDate = signal('');
  readonly adjusting = signal(false);
  readonly adjustmentError = signal<string | null>(null);
  readonly adjustmentSuccess = signal<string | null>(null);
  readonly transferDestinationOutletId = signal('');
  readonly transferQuantity = signal('');
  readonly transferReason = signal('');
  readonly transferring = signal(false);
  readonly transferError = signal<string | null>(null);
  readonly transferSuccess = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.tenant.context();
      this.contextGeneration += 1;
      this.consumeError.set(null);
      this.consumeSuccess.set(null);
      this.consuming.set(false);
      this.adjustmentError.set(null);
      this.adjustmentSuccess.set(null);
      this.adjusting.set(false);
      this.transferring.set(false);
      this.transferError.set(null);
      this.transferSuccess.set(null);
      this.transferDestinationOutletId.set('');
      this.transferQuantity.set('');
      this.transferReason.set('');
      this.filters.category.set('All');
      this.filters.status.set('All');
      this.filters.search.set('');
      this.movementFilters.inventoryItemId.set('');
      this.movementFilters.movementType.set('');
      this.movementFilters.referenceType.set('');
      this.movementFilters.referenceId.set('');
      this.movementFilters.fromDate.set('');
      this.movementFilters.toDate.set('');
      this.movementFilters.batchNumber.set('');
      this.movementFilters.lotNumber.set('');
      this.movementFilters.actorUserId.set('');
      const restaurantId = this.tenant.context().restaurantId;
      if (restaurantId) this.capabilities.loadForScope('RESTAURANT', restaurantId).subscribe();
      untracked(() => {
        this.inventoryService.resetContext();
        this.inventoryService.load();
      });
    });
    effect(() => {
      const firstItem = this.inventory()[0];
      if (firstItem && !this.inventoryService.selectedItemId()) {
        this.inventoryService.selectItem(firstItem);
      }
    });
  }

  getStatusLabel(status: InventoryStatus): string {
    switch (status) {
      case 'HEALTHY': return 'Healthy';
      case 'LOW_STOCK': return 'Low Stock';
      case 'OUT_OF_STOCK': return 'Out of Stock';
    }

  }

  getStatusClass(status: InventoryStatus): string {
    switch (status) {
      case 'HEALTHY': return 'healthy';
      case 'LOW_STOCK': return 'low';
      case 'OUT_OF_STOCK': return 'out';
    }
  }

  getItemStatus(item: InventoryItem): InventoryStatus {
    return this.inventoryService.getStockStatus(item.quantityAvailable, item.reorderLevel);
  }

  updateSelected(item: InventoryItem): void {
    this.inventoryService.selectItem(item);
    this.consumeError.set(null);
    this.consumeSuccess.set(null);
    this.adjustmentError.set(null);
    this.adjustmentSuccess.set(null);
  }

  consumeStock(item: InventoryItem): void {
    if (this.consuming() || !this.canConsumeStock()) return;
    const quantity = Number(this.consumeQuantity());
    if (!Number.isFinite(quantity) || quantity <= 0) {
      this.consumeError.set('Enter a quantity greater than zero.');
      return;
    }

    this.consuming.set(true);
    this.consumeError.set(null);
    this.consumeSuccess.set(null);
    const generation = this.contextGeneration;
    try {
      this.inventoryService.consume(item, String(quantity), this.consumeReferenceId()).subscribe({
        next: () => {
          if (generation !== this.contextGeneration) return;
          this.consumeQuantity.set('');
          this.consumeReferenceId.set('');
          this.consumeSuccess.set('Stock consumption recorded.');
          this.consuming.set(false);
        },
        error: (error: unknown) => {
          if (generation !== this.contextGeneration) return;
          const normalized = normalizeApiError(error);
          this.consumeError.set(normalized.userMessage);
          this.consuming.set(false);
          if (normalized.status === 403) this.refreshCapabilities();
        },
      });
    } catch (error) {
      this.consumeError.set(error instanceof Error ? error.message : 'Unable to start the stock consumption request.');
      this.consuming.set(false);
    }
  }

  setConsumeQuantity(value: string | number): void {
    this.consumeQuantity.set(String(value));
  }

  setAdjustmentQuantity(value: string | number): void {
    this.adjustmentQuantity.set(String(value));
  }

  setAdjustmentUnitCost(value: string | number): void {
    this.adjustmentUnitCost.set(String(value));
  }

  transferStock(item: InventoryItem): void {
    if (this.transferring() || !this.canTransferStock()) return;
    const quantity = Number(this.transferQuantity());
    if (!Number.isFinite(quantity) || quantity <= 0) {
      this.transferError.set('Enter a quantity greater than zero.');
      return;
    }
    const destinationId = this.transferDestinationOutletId();
    if (!this.transferDestinations().some((outlet) => outlet.id === destinationId)) {
      this.transferError.set('Choose a destination outlet in the selected restaurant.');
      return;
    }

    this.transferring.set(true);
    this.transferError.set(null);
    this.transferSuccess.set(null);
    const generation = this.contextGeneration;
    try {
      this.inventoryService.transfer(item, destinationId, String(quantity), this.transferReason()).subscribe({
        next: () => {
          if (generation !== this.contextGeneration) return;
          this.transferQuantity.set('');
          this.transferReason.set('');
          this.transferSuccess.set('Stock transfer recorded. Select the destination outlet to review its balance.');
          this.transferring.set(false);
        },
        error: (error: unknown) => {
          if (generation !== this.contextGeneration) return;
          const normalized = normalizeApiError(error);
          this.transferError.set(normalized.userMessage);
          this.transferring.set(false);
          if (normalized.status === 403) this.refreshCapabilities();
        },
      });
    } catch (error) {
      this.transferError.set(error instanceof Error ? error.message : 'Unable to start the stock transfer request.');
      this.transferring.set(false);
    }
  }

  refresh(): void {
    this.capabilities.refresh().subscribe(() => this.inventoryService.load(
      true,
      this.inventoryService.inventoryPage(),
      {
        ...(this.filters.search().trim() ? { search: this.filters.search().trim() } : {}),
        ...(this.filters.category() !== 'All' ? { categoryId: this.filters.category() } : {}),
      },
    ));
  }

  getMovementLabel(type: StockMovementType): string {
    return type.replaceAll('_', ' ');
  }

  applyMovementFilters(): void {
    const value = (input: string): string | undefined => input.trim() || undefined;
    const movementType = value(this.movementFilters.movementType());
    this.inventoryService.loadMovements({
      inventoryItemId: value(this.movementFilters.inventoryItemId()),
      ...(movementType ? { movementType: movementType as StockMovementType } : {}),
      referenceType: value(this.movementFilters.referenceType()),
      referenceId: value(this.movementFilters.referenceId()),
      fromDate: value(this.movementFilters.fromDate()),
      toDate: value(this.movementFilters.toDate()),
      batchNumber: value(this.movementFilters.batchNumber()),
      lotNumber: value(this.movementFilters.lotNumber()),
      actorUserId: value(this.movementFilters.actorUserId()),
    });
  }

  selectMovement(movement: InventoryMovement): void {
    this.inventoryService.selectMovement(movement);
  }

  loadMovementPage(page: number): void {
    this.inventoryService.loadMovements(undefined, page);
  }

  applyInventoryFilters(): void {
    const categoryId = this.filters.category();
    this.inventoryService.setInventoryFilters({
      ...(this.filters.search().trim() ? { search: this.filters.search().trim() } : {}),
      ...(categoryId !== 'All' ? { categoryId } : {}),
    });
  }

  loadInventoryPage(page: number): void {
    this.inventoryService.loadInventoryPage(page);
  }

  openConsumptions(): void {
    this.workspace.set('consumptions');
    this.inventoryService.loadConsumptions();
  }

  adjustStock(item: InventoryItem): void {
    if (this.adjusting() || !this.canAdjustStock()) return;
    const quantity = Number(this.adjustmentQuantity());
    if (!Number.isFinite(quantity) || quantity <= 0) {
      this.adjustmentError.set('Enter a quantity greater than zero.');
      return;
    }
    const unitCost = this.adjustmentUnitCost().trim();
    if (this.adjustmentDirection() === 'IN' && unitCost && (!Number.isFinite(Number(unitCost)) || Number(unitCost) < 0)) {
      this.adjustmentError.set('Enter a valid non-negative unit cost.');
      return;
    }
    const reason = this.adjustmentReason().trim();
    if (!reason) {
      this.adjustmentError.set('Enter a reason for the adjustment.');
      return;
    }

    this.adjusting.set(true);
    this.adjustmentError.set(null);
    this.adjustmentSuccess.set(null);
    const generation = this.contextGeneration;
    try {
      this.inventoryService.adjust(item, {
        quantity: String(quantity),
        direction: this.adjustmentDirection(),
        reason,
        ...(this.adjustmentNotes().trim() ? { notes: this.adjustmentNotes().trim() } : {}),
        ...(unitCost && this.adjustmentDirection() === 'IN' ? { unitCost } : {}),
        ...(this.adjustmentBatchNumber().trim() ? { batchNumber: this.adjustmentBatchNumber().trim() } : {}),
        ...(this.adjustmentLotNumber().trim() ? { lotNumber: this.adjustmentLotNumber().trim() } : {}),
        ...(this.adjustmentExpiryDate() ? { expiryDate: this.adjustmentExpiryDate() } : {}),
      }).subscribe({
        next: () => {
          if (generation !== this.contextGeneration) return;
          this.adjustmentQuantity.set('');
          this.adjustmentReason.set('');
          this.adjustmentNotes.set('');
          this.adjustmentUnitCost.set('');
          this.adjustmentBatchNumber.set('');
          this.adjustmentLotNumber.set('');
          this.adjustmentExpiryDate.set('');
          this.adjustmentSuccess.set('Stock adjustment recorded.');
          this.adjusting.set(false);
        },
        error: (error: unknown) => {
          if (generation !== this.contextGeneration) return;
          const normalized = normalizeApiError(error);
          this.adjustmentError.set(normalized.userMessage);
          this.adjusting.set(false);
          if (normalized.status === 403) this.refreshCapabilities();
        },
      });
    } catch (error) {
      this.adjustmentError.set(error instanceof Error ? error.message : 'Unable to start the stock adjustment request.');
      this.adjusting.set(false);
    }
  }

  private refreshCapabilities(): void {
    this.capabilities.refresh().subscribe();
  }
}

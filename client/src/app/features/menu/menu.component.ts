import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, switchMap } from 'rxjs';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { CatalogModifierGroup, CatalogPricingMode, CatalogStatus, MenuCategory, MenuItemAdministration, MenuItemView, MenuService } from './menu.service';

@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './menu.component.html',
  styleUrl: './menu.component.scss',
})
export class MenuComponent {
  private readonly menuService = inject(MenuService);
  private readonly tenant = inject(TenantContextService);
  private readonly destroyRef = inject(DestroyRef);

  readonly activeTab = signal<'items' | 'categories'>('items');
  readonly items = this.menuService.menuItems;
  readonly categories = this.menuService.categories;
  readonly loading = this.menuService.loading;
  readonly error = this.menuService.error;
  readonly searchTerm = signal('');
  readonly requestError = signal<string | null>(null);
  readonly selectedItem = signal<MenuItemView | null>(null);
  readonly administration = signal<MenuItemAdministration | null>(null);
  readonly administrationLoading = signal(false);
  readonly administrationError = signal<string | null>(null);
  readonly administrationMessage = signal<string | null>(null);
  readonly savingAdministration = signal(false);
  readonly selectedOutletIds = signal<string[]>([]);
  readonly priceVariantId = signal('');
  readonly priceOutletId = signal('');
  readonly priceAmount = signal('');
  readonly newVariantName = signal('');
  readonly newVariantSku = signal('');
  readonly newGroupName = signal('');
  readonly newGroupCode = signal('');
  readonly newGroupSelectionType = signal<'SINGLE' | 'MULTIPLE'>('MULTIPLE');
  readonly newGroupMinSelections = signal(0);
  readonly newGroupMaxSelections = signal(3);
  readonly newGroupRequired = signal(false);
  readonly attachGroupId = signal('');
  readonly newModifierGroupId = signal('');
  readonly newModifierName = signal('');
  readonly newModifierCode = signal('');
  readonly newModifierAdjustment = signal('0.00');
  readonly pricingMode = this.menuService.pricingMode;
  readonly context = this.tenant.context;
  readonly outlets = this.tenant.outlets;
  readonly filteredItems = computed(() => {
    const query = this.searchTerm().trim().toLowerCase();
    return this.items().filter((item) =>
      !query || [item.name, item.sku, item.categoryName].join(' ').toLowerCase().includes(query),
    );
  });
  readonly summary = computed(() => ({
    totalItems: this.menuService.pagination().total,
    categories: this.categories().length,
    activeItems: this.items().filter((item) => item.status === 'ACTIVE').length,
  }));
  private loadGeneration = 0;
  private administrationGeneration = 0;

  constructor() {
    this.tenant.contextChanged$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
    this.load();
  }

  load(): void {
    const generation = ++this.loadGeneration;
    this.administrationGeneration += 1;
    this.menuService.clear();
    this.selectedItem.set(null);
    this.administration.set(null);
    const context = this.tenant.context();
    if (!context.restaurantId) {
      this.requestError.set('Select an authorized restaurant before viewing the catalog.');
      return;
    }
    if (context.outletId) {
      this.requestError.set('Switch to restaurant-wide context to view central catalog records.');
      return;
    }
    this.requestError.set(null);
    this.menuService.listMenus().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ data }) => {
        if (generation !== this.loadGeneration) return;
        this.menuService.menus.set(data);
        const menu = data.find((entry) => entry.isDefault) ?? data[0];
        if (!menu) return;
        this.menuService.loadCatalog(menu.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          error: (error: unknown) => {
            if (generation === this.loadGeneration) this.requestError.set(errorMessage(error));
          },
        });
      },
      error: (error: unknown) => {
        if (generation === this.loadGeneration) this.requestError.set(errorMessage(error));
      },
    });
  }

  onSearchInput(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) this.searchTerm.set(target.value);
  }

  selectItem(item: MenuItemView): void {
    this.selectedItem.set(item);
    this.loadAdministration(item.id);
  }

  updatePricingMode(mode: CatalogPricingMode): void {
    this.administrationError.set(null);
    this.administrationMessage.set(null);
    this.savingAdministration.set(true);
    this.menuService.updatePricingMode(mode).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.savingAdministration.set(false);
        this.administrationMessage.set('Pricing mode updated.');
        this.load();
        this.menuService.pricingMode.set(mode);
      },
      error: (error: unknown) => this.failAdministration(error),
    });
  }

  toggleOutletSelection(outletId: string, checked: boolean): void {
    const selected = this.selectedOutletIds();
    this.selectedOutletIds.set(checked
      ? selected.includes(outletId) ? selected : [...selected, outletId]
      : selected.filter((id) => id !== outletId));
  }

  onOutletCheckbox(outletId: string, event: Event): void {
    if (event.target instanceof HTMLInputElement) this.toggleOutletSelection(outletId, event.target.checked);
  }

  isOutletSelected(outletId: string): boolean {
    return this.selectedOutletIds().includes(outletId);
  }

  isAssigned(outletId: string): boolean {
    return this.administration()?.availability.some((entry) => entry.outletId === outletId && entry.isAvailable) ?? false;
  }

  assignSelectedOutlets(): void {
    const item = this.selectedItem();
    const outletIds = this.selectedOutletIds();
    if (!item || outletIds.length === 0) return;
    this.runAdministration(this.menuService.assignOutlets(item.id, outletIds), 'Selected outlets assigned.', () => this.selectedOutletIds.set([]));
  }

  assignAllOutlets(): void {
    const item = this.selectedItem();
    const outletIds = this.outlets().map((outlet) => outlet.id);
    if (!item || outletIds.length === 0) return;
    this.runAdministration(this.menuService.assignOutlets(item.id, outletIds), 'All eligible outlets assigned.');
  }

  removeOutlet(outletId: string): void {
    const item = this.selectedItem();
    if (!item) return;
    this.runAdministration(this.menuService.removeOutletAssignment(item.id, outletId), 'Outlet assignment removed.');
  }

  createVariant(): void {
    const item = this.selectedItem();
    const name = this.newVariantName().trim();
    const sku = this.newVariantSku().trim();
    if (!item) return;
    if (!name || !sku) {
      this.administrationError.set('Enter a variant name and SKU.');
      return;
    }
    this.runAdministration(this.menuService.createVariant(item.id, { name, sku }), 'Variant created.', () => {
      this.newVariantName.set('');
      this.newVariantSku.set('');
    });
  }

  savePrice(): void {
    const item = this.selectedItem();
    const amount = this.priceAmount().trim();
    if (!item || !/^\d+(\.\d{1,2})?$/.test(amount)) {
      this.administrationError.set('Enter a valid non-negative price with up to two decimal places.');
      return;
    }
    if (this.pricingMode() === 'INDEPENDENT_OUTLET' && !this.priceOutletId()) {
      this.administrationError.set('Select an outlet when independent outlet pricing is enabled.');
      return;
    }
    this.runAdministration(
      this.menuService.savePrice(item.id, this.priceVariantId() || null, this.priceOutletId() || null, amount),
      'Price saved.',
      () => this.priceAmount.set(''),
    );
  }

  createModifierGroup(): void {
    const item = this.selectedItem();
    const name = this.newGroupName().trim();
    const code = this.newGroupCode().trim();
    if (!item) return;
    if (!name || !code) {
      this.administrationError.set('Enter a modifier group name and code.');
      return;
    }
    const minSelections = this.newGroupMinSelections();
    const maxSelections = this.newGroupMaxSelections();
    if (!Number.isInteger(minSelections) || !Number.isInteger(maxSelections) ||
        minSelections < 0 || maxSelections < 1 || minSelections > maxSelections ||
        (this.newGroupRequired() && minSelections < 1) ||
        (this.newGroupSelectionType() === 'SINGLE' && maxSelections > 1)) {
      this.administrationError.set('Modifier selection bounds are invalid for the selected group rules.');
      return;
    }
    this.runAdministration(
      this.menuService.createModifierGroup({
        name,
        code,
        selectionType: this.newGroupSelectionType(),
        minSelections,
        maxSelections,
        isRequired: this.newGroupRequired(),
      }).pipe(switchMap((group) => this.menuService.attachModifierGroup(item.id, group.id))),
      'Modifier group created and attached.',
      () => {
        this.newGroupName.set('');
        this.newGroupCode.set('');
      },
    );
  }

  setNewGroupSelectionType(value: string): void {
    if (value !== 'SINGLE' && value !== 'MULTIPLE') return;
    this.newGroupSelectionType.set(value);
    if (value === 'SINGLE') {
      this.newGroupMinSelections.set(Math.min(this.newGroupMinSelections(), 1));
      this.newGroupMaxSelections.set(1);
    }
  }

  setVariantStatus(variantId: string, status: CatalogStatus): void {
    this.runAdministration(this.menuService.updateVariant(variantId, { status }), 'Variant status updated.');
  }

  setModifierGroupStatus(groupId: string, status: CatalogStatus): void {
    this.runAdministration(this.menuService.updateModifierGroup(groupId, { status }), 'Modifier group status updated.');
  }

  setModifierStatus(modifierId: string, status: CatalogStatus): void {
    this.runAdministration(this.menuService.updateModifier(modifierId, { status }), 'Modifier status updated.');
  }

  attachModifierGroup(): void {
    const item = this.selectedItem();
    const groupId = this.attachGroupId();
    if (!item || !groupId) return;
    this.runAdministration(this.menuService.attachModifierGroup(item.id, groupId), 'Modifier group attached.', () => this.attachGroupId.set(''));
  }

  detachModifierGroup(groupId: string): void {
    const item = this.selectedItem();
    if (!item) return;
    this.runAdministration(this.menuService.detachModifierGroup(item.id, groupId), 'Modifier group detached.');
  }

  createModifier(): void {
    const groupId = this.newModifierGroupId();
    const name = this.newModifierName().trim();
    const code = this.newModifierCode().trim();
    const adjustment = this.newModifierAdjustment().trim();
    if (!groupId || !name || !code || !/^[-+]?\d+(\.\d{1,2})?$/.test(adjustment)) {
      this.administrationError.set('Enter a modifier name, code, and valid price adjustment.');
      return;
    }
    this.runAdministration(this.menuService.createModifier({ modifierGroupId: groupId, name, code, priceAdjustment: adjustment }), 'Modifier created.', () => {
      this.newModifierName.set('');
      this.newModifierCode.set('');
      this.newModifierAdjustment.set('0.00');
    });
  }

  attachedGroup(group: CatalogModifierGroup): boolean {
    return this.administration()?.attachedGroups.some((entry) => entry.modifierGroupId === group.id) ?? false;
  }

  getCategoryName(categoryId: string): string {
    return this.categories().find((category: MenuCategory) => category.id === categoryId)?.name ?? 'Unknown category';
  }

  formatPrice(item: MenuItemView): string {
    return item.basePrice === null || item.currency === null
      ? 'Not configured'
      : `${item.currency} ${item.basePrice}`;
  }

  categoryItemCount(categoryId: string): number {
    return this.items().filter((item) => item.categoryId === categoryId).length;
  }

  outletName(outletId: string | null): string {
    if (!outletId) return 'All outlets';
    return this.outlets().find((outlet) => outlet.id === outletId)?.name ?? 'Unknown outlet';
  }

  variantName(variantId: string | null): string {
    if (!variantId) return 'Base item';
    return this.administration()?.variants.find((variant) => variant.id === variantId)?.name ?? 'Unknown variant';
  }

  private loadAdministration(itemId: string): void {
    const generation = ++this.administrationGeneration;
    this.administration.set(null);
    this.administrationLoading.set(true);
    this.administrationError.set(null);
    this.administrationMessage.set(null);
    this.selectedOutletIds.set([]);
    this.menuService.getItemAdministration(itemId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => {
        if (generation !== this.administrationGeneration || this.selectedItem()?.id !== itemId) return;
        this.administration.set(data);
        this.administrationLoading.set(false);
      },
      error: (error: unknown) => {
        if (generation === this.administrationGeneration) this.failAdministration(error);
      },
    });
  }

  private runAdministration<T>(request: Observable<T>, success: string, afterSuccess?: () => void): void {
    this.administrationError.set(null);
    this.administrationMessage.set(null);
    this.savingAdministration.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.savingAdministration.set(false);
        afterSuccess?.();
        this.administrationMessage.set(success);
        const item = this.selectedItem();
        if (item) this.loadAdministration(item.id);
      },
      error: (error: unknown) => this.failAdministration(error),
    });
  }

  private failAdministration(error: unknown): void {
    this.savingAdministration.set(false);
    this.administrationLoading.set(false);
    this.administrationError.set(errorMessage(error));
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'The catalog request failed. Please try again.';
}

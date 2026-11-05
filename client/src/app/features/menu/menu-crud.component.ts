import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, combineLatest, finalize, map, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { CatalogItemType, CatalogStatus, MenuCategory, MenuItemView, MenuService } from './menu.service';

type CatalogView = 'list' | 'create' | 'detail' | 'edit';

@Component({
  selector: 'app-menu-crud',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './menu-crud.component.html',
  styleUrl: './menu-crud.component.scss',
})
export class MenuCrudComponent {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  readonly router = inject(Router);
  private readonly tenant = inject(TenantContextService);
  private readonly destroyRef = inject(DestroyRef);
  readonly menuService = inject(MenuService);
  readonly tenantContext = this.tenant.context;

  readonly menus = this.menuService.menus;
  readonly items = this.menuService.menuItems;
  readonly categories = this.menuService.categories;
  readonly taxCategories = this.menuService.taxCategories;
  readonly pagination = this.menuService.pagination;
  readonly loading = this.menuService.loading;
  readonly selectedMenuId = signal<string | null>(null);
  readonly menusLoading = signal(false);
  readonly menusLoaded = signal(false);
  readonly searchTerm = signal('');
  readonly activeTab = signal<'items' | 'categories'>('items');
  readonly itemId = signal<string | null>(null);
  readonly selectedItem = signal<MenuItemView | null>(null);
  readonly routeMode = signal<CatalogView>('list');
  readonly categoryToEdit = signal<MenuCategory | null>(null);
  readonly showCategoryForm = signal(false);
  readonly saving = signal(false);
  readonly itemLoading = signal(false);
  readonly categorySaving = signal(false);
  readonly requestError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly persistedItemId = signal<string | null>(null);
  readonly itemNotFound = signal(false);

  readonly isCreate = computed(() => this.routeMode() === 'create');
  readonly isEdit = computed(() => this.routeMode() === 'edit');
  readonly title = computed(() => this.isCreate()
    ? 'Create Menu Item'
    : this.isEdit()
      ? 'Edit Menu Item'
      : this.routeMode() === 'detail'
        ? 'Menu Item Details'
        : 'Menu & Catalog');
  readonly description = computed(() => this.isCreate()
    ? 'Create a restaurant-owned catalog item and its common price.'
    : this.isEdit()
      ? 'Update the canonical catalog item and its common price.'
      : this.routeMode() === 'detail'
        ? 'Inspect persisted catalog item data.'
        : 'Manage the restaurant catalog shared across its outlets.');

  readonly summary = computed(() => {
    const items = this.items();
    return {
      totalItems: this.pagination().total,
      activeItems: items.filter((item) => item.status === 'ACTIVE').length,
      categories: this.categories().length,
    };
  });
  readonly restaurantCurrency = computed(() =>
    this.tenant.restaurants().find((restaurant) => restaurant.id === this.tenantContext().restaurantId)?.currency ?? null,
  );
  private contextLoadGeneration = 0;
  private itemLoadGeneration = 0;
  private catalogRequestGeneration = 0;

  readonly itemForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(200)]],
    sku: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    categoryId: ['', Validators.required],
    description: ['', Validators.maxLength(500)],
    itemType: ['FOOD' as CatalogItemType, Validators.required],
    status: ['ACTIVE' as CatalogStatus, Validators.required],
    isAvailable: [true],
    isVegetarian: [false],
    isVegan: [false],
    taxCategoryId: [''],
    basePrice: ['', [Validators.required, Validators.min(0), Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
  });

  readonly categoryForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(200)]],
    code: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80), Validators.pattern(/^[a-zA-Z0-9_-]+$/)]],
    description: ['', Validators.maxLength(500)],
    status: ['ACTIVE' as CatalogStatus, Validators.required],
  });

  constructor() {
    combineLatest([this.route.url, this.route.paramMap])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([segments, params]) => {
        const lastSegment = segments[segments.length - 1]?.path ?? '';
        const id = params.get('id');
        const mode: CatalogView = lastSegment === 'new'
          ? 'create'
          : lastSegment === 'edit'
            ? 'edit'
            : id
              ? 'detail'
              : 'list';
        this.routeMode.set(mode);
        this.itemId.set(id);
        this.requestError.set(null);
        this.successMessage.set(null);
        if (mode === 'create') {
          this.persistedItemId.set(null);
          this.selectedItem.set(null);
          this.itemForm.reset({
            name: '',
            sku: '',
            categoryId: '',
            description: '',
            itemType: 'FOOD',
            status: 'ACTIVE',
            isAvailable: true,
            isVegetarian: false,
            isVegan: false,
            taxCategoryId: '',
            basePrice: '',
          });
        }
      });

    this.tenant.contextChanged$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.loadMenus());
    this.loadMenus();
  }

  loadMenus(): void {
    const generation = ++this.contextLoadGeneration;
    this.itemLoadGeneration += 1;
    this.catalogRequestGeneration += 1;
    this.menuService.clear();
    this.selectedMenuId.set(null);
    this.menusLoading.set(false);
    this.itemLoading.set(false);
    this.itemNotFound.set(false);
    this.menusLoaded.set(false);
    this.requestError.set(null);
    this.selectedItem.set(null);
    const context = this.tenant.context();
    if (!context.restaurantId) {
      this.requestError.set('Select an authorized restaurant before managing the catalog.');
      return;
    }
    if (context.outletId) {
      this.requestError.set('Switch to restaurant-wide context to manage central catalog data.');
      return;
    }

    this.menusLoading.set(true);
    this.menuService.listMenus().pipe(
      finalize(() => {
        if (generation === this.contextLoadGeneration) this.menusLoading.set(false);
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (response) => {
        if (generation !== this.contextLoadGeneration) return;
        this.menusLoaded.set(true);
        this.menus.set(response.data);
        if (response.data.length === 0) {
          this.selectedMenuId.set(null);
          return;
        }
        const current = response.data.find((menu) => menu.id === this.selectedMenuId());
        const selected = current ?? response.data.find((menu) => menu.isDefault) ?? response.data[0];
        if (!selected) return;
        this.selectedMenuId.set(selected.id);
        this.menuService.loadCatalog(selected.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: () => {
            if (generation !== this.contextLoadGeneration) return;
            const id = this.itemId();
            if (id && (this.isEdit() || this.routeMode() === 'detail')) this.loadSelectedItem(id);
          },
          error: (error: unknown) => {
            if (generation === this.contextLoadGeneration) this.requestError.set(messageOf(error));
          },
        });
      },
      error: (error: unknown) => {
        if (generation === this.contextLoadGeneration) this.requestError.set(messageOf(error));
      },
    });
  }

  loadCatalog(page = 1): void {
    const menuId = this.selectedMenuId();
    if (!menuId) return;
    const generation = ++this.catalogRequestGeneration;
    this.requestError.set(null);
    this.menuService.loadCatalog(menuId, page, this.searchTerm()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      error: (error: unknown) => {
        if (generation === this.catalogRequestGeneration) this.requestError.set(messageOf(error));
      },
    });
  }

  selectMenu(menuId: string): void {
    this.selectedMenuId.set(menuId);
    this.loadCatalog(1);
  }

  onMenuChange(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLSelectElement) this.selectMenu(target.value);
  }

  searchItems(value: string): void {
    this.searchTerm.set(value);
    this.loadCatalog(1);
  }

  changePage(page: number): void {
    if (page < 1 || page > this.pagination().totalPages) return;
    this.loadCatalog(page);
  }

  createDefaultMenu(): void {
    this.requestError.set(null);
    this.menuService.createDefaultMenu().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ data }) => {
        this.selectedMenuId.set(data.id);
        this.menus.set([...this.menus(), data]);
        this.loadCatalog();
      },
      error: (error: unknown) => this.requestError.set(messageOf(error)),
    });
  }

  openCreate(): void {
    this.router.navigateByUrl('/menu/new');
  }

  openDetail(item: MenuItemView): void {
    this.router.navigateByUrl(`/menu/${encodeURIComponent(item.id)}`);
  }

  openEdit(item: MenuItemView): void {
    this.router.navigateByUrl(`/menu/${encodeURIComponent(item.id)}/edit`);
  }

  continueEditingSavedItem(): void {
    const id = this.persistedItemId();
    if (id) this.router.navigateByUrl(`/menu/${encodeURIComponent(id)}/edit`);
  }

  editCategory(category: MenuCategory): void {
    this.categoryToEdit.set(category);
    this.categoryForm.reset({
      name: category.name,
      code: category.code,
      description: category.description ?? '',
      status: category.status,
    });
    this.showCategoryForm.set(true);
  }

  newCategory(): void {
    this.categoryToEdit.set(null);
    this.categoryForm.reset({ name: '', code: '', description: '', status: 'ACTIVE' });
    this.showCategoryForm.set(true);
  }

  cancelCategory(): void {
    this.showCategoryForm.set(false);
    this.categoryToEdit.set(null);
    this.categoryForm.reset({ name: '', code: '', description: '', status: 'ACTIVE' });
  }

  saveCategory(): void {
    if (this.categoryForm.invalid) {
      this.categoryForm.markAllAsTouched();
      return;
    }
    const menuId = this.selectedMenuId();
    if (!menuId) return;
    const value = this.categoryForm.getRawValue();
    const input = {
      name: value.name.trim(),
      code: value.code.trim(),
      description: value.description.trim() || null,
      status: value.status,
    };
    const existing = this.categoryToEdit();
    const request = existing
      ? this.menuService.updateCategory(existing.id, input)
      : this.menuService.createCategory({ ...input, menuId });

    this.categorySaving.set(true);
    this.requestError.set(null);
    request.pipe(
      finalize(() => this.categorySaving.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        this.successMessage.set(existing ? 'Category updated.' : 'Category created.');
        this.cancelCategory();
        this.loadCatalog();
      },
      error: (error: unknown) => this.requestError.set(messageOf(error)),
    });
  }

  saveItem(): void {
    if (this.itemForm.invalid) {
      this.itemForm.markAllAsTouched();
      return;
    }
    const menuId = this.selectedMenuId();
    if (!menuId) {
      this.requestError.set('Create or select a menu before saving an item.');
      return;
    }
    const value = this.itemForm.getRawValue();
    const input = {
      categoryId: value.categoryId,
      sku: value.sku.trim(),
      name: value.name.trim(),
      description: value.description.trim() || null,
      status: value.status,
      itemType: value.itemType,
      isVegetarian: value.isVegetarian,
      isVegan: value.isVegan,
      isAvailable: value.isAvailable,
      taxCategoryId: value.taxCategoryId || null,
    };
    const existing = this.selectedItem();
    const itemRequest = existing
      ? this.menuService.updateItem(existing.id, input)
      : this.menuService.createItem({ ...input, menuId });

    this.saving.set(true);
    this.requestError.set(null);
    this.persistedItemId.set(null);
    itemRequest.pipe(
      switchMap(({ data }) => {
        this.persistedItemId.set(data.id);
        return this.menuService.saveCommonPrice(data.id, Number(value.basePrice).toFixed(2)).pipe(map(() => data));
      }),
      finalize(() => this.saving.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        this.successMessage.set(existing ? 'Menu item and common price updated.' : 'Menu item and common price created.');
        this.loadCatalog();
        this.router.navigateByUrl('/menu');
      },
      error: (error: unknown) => {
        const itemWasSaved = this.persistedItemId() !== null;
        this.requestError.set(itemWasSaved
          ? `The catalog item was saved, but its common price was not. ${messageOf(error)}`
          : messageOf(error));
      },
    });
  }

  toggleItemStatus(item: MenuItemView): void {
    const status: CatalogStatus = item.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    this.updateItem(item, { status });
  }

  toggleAvailability(item: MenuItemView): void {
    this.updateItem(item, { isAvailable: !item.isAvailable });
  }

  formatPrice(item: MenuItemView): string {
    return item.basePrice === null || item.currency === null
      ? 'Not configured'
      : `${item.currency} ${item.basePrice}`;
  }

  categoryItemCount(categoryId: string): number {
    return this.items().filter((item) => item.categoryId === categoryId).length;
  }

  get itemFormNotFound(): boolean {
    return this.itemNotFound();
  }

  private loadSelectedItem(id: string): void {
    const generation = ++this.itemLoadGeneration;
    this.itemNotFound.set(false);
    this.itemLoading.set(true);
    this.selectedItem.set(null);
    let request: Observable<MenuItemView>;
    try {
      request = this.menuService.getItem(id);
    } catch (error) {
      this.itemLoading.set(false);
      this.itemNotFound.set(true);
      this.requestError.set(messageOf(error));
      return;
    }
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (item) => {
        if (generation !== this.itemLoadGeneration) return;
        if (item.menuId !== this.selectedMenuId() && this.menus().some((menu) => menu.id === item.menuId)) {
          this.selectedMenuId.set(item.menuId);
          this.menuService.loadCatalog(item.menuId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: () => {
              if (generation === this.itemLoadGeneration) this.loadSelectedItem(id);
            },
            error: (error: unknown) => {
              if (generation !== this.itemLoadGeneration) return;
              this.itemLoading.set(false);
              this.requestError.set(messageOf(error));
            },
          });
          return;
        }
        this.selectedItem.set(item);
        if (this.isEdit()) this.patchItemForm(item);
        this.itemLoading.set(false);
      },
      error: (error: unknown) => {
        if (generation !== this.itemLoadGeneration) return;
        this.itemLoading.set(false);
        this.itemNotFound.set(true);
        this.requestError.set(messageOf(error));
      },
    });
  }

  private patchItemForm(item: MenuItemView): void {
    this.itemForm.reset({
      name: item.name,
      sku: item.sku,
      categoryId: item.categoryId,
      description: item.description ?? '',
      itemType: item.itemType,
      status: item.status,
      isAvailable: item.isAvailable,
      isVegetarian: item.isVegetarian,
      isVegan: item.isVegan,
      taxCategoryId: item.taxCategoryId ?? '',
      basePrice: item.basePrice ?? '',
    });
  }

  private updateItem(item: MenuItemView, input: Partial<Pick<MenuItemView, 'status' | 'isAvailable'>>): void {
    this.requestError.set(null);
    this.menuService.updateItem(item.id, input).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.loadCatalog(),
      error: (error: unknown) => this.requestError.set(messageOf(error)),
    });
  }
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'The catalog request failed. Please try again.';
}

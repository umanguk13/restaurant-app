import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { Capability } from '../../core/auth/auth.models';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { InventoryRecipesService, Recipe } from './inventory-recipes.service';
import { InventoryRecipesComponent } from './inventory-recipes.component';

describe('InventoryRecipesComponent', () => {
  let fixture: ComponentFixture<InventoryRecipesComponent>;
  let api: jasmine.SpyObj<InventoryRecipesService>;
  const context = signal({ restaurantId: 'restaurant-1', outletId: 'outlet-1' });
  const grants = signal<Capability[]>([]);
  const authorizationLoading = signal(false);
  const capabilityService = {
    capabilities: grants.asReadonly(),
    loading: authorizationLoading.asReadonly(),
    can: (required: Capability) => grants().some((grant) =>
      grant.domain === required.domain &&
      grant.action === required.action &&
      (grant.scope === 'RESTAURANT' || grant.scope === required.scope),
    ),
  };
  const fullGrants: Capability[] = [
    { domain: 'inventory-recipes', action: 'READ', scope: 'OUTLET' },
    { domain: 'inventory-recipes', action: 'MANAGE', scope: 'OUTLET' },
    { domain: 'inventory-recipes', action: 'PREVIEW', scope: 'OUTLET' },
  ];
  const recipe: Recipe = {
    id: 'recipe-1',
    menuItemId: 'menu-1',
    menuItemName: 'Rice bowl',
    name: 'Rice bowl recipe',
    description: null,
    version: 1,
    status: 'ACTIVE',
    yieldQuantity: '1',
    yieldUnit: { id: 'unit-1', code: 'portion', name: 'Portion', symbol: null, unitType: 'COUNT' },
    effectiveFrom: null,
    effectiveTo: null,
    componentCount: 1,
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  beforeEach(async () => {
    context.set({ restaurantId: 'restaurant-1', outletId: 'outlet-1' });
    grants.set(fullGrants);
    authorizationLoading.set(false);
    api = jasmine.createSpyObj<InventoryRecipesService>(
      'InventoryRecipesService',
      ['list', 'get', 'units', 'create', 'update', 'activate', 'archive', 'preview'],
    );
    api.list.and.returnValue(of({ data: [recipe], pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 } }));
    api.units.and.returnValue(of({ data: [recipe.yieldUnit], pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 } }));
    api.get.and.returnValue(of({ data: { ...recipe, components: [] } }));
    api.preview.and.returnValue(of({ data: {
      recipeId: recipe.id,
      soldQuantity: '2',
      lines: [],
      theoreticalOnly: true,
      stockMutated: false,
    } }));

    await TestBed.configureTestingModule({
      imports: [InventoryRecipesComponent],
      providers: [
        { provide: InventoryRecipesService, useValue: api },
        { provide: TenantContextService, useValue: { context } },
        { provide: CapabilityService, useValue: capabilityService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(InventoryRecipesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('lists outlet recipes and loads recipe detail when selected', () => {
    expect(fixture.nativeElement.textContent).toContain('Rice bowl recipe');
    expect(api.list).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
    fixture.componentInstance.select(recipe);
    fixture.detectChanges();
    expect(api.get).toHaveBeenCalledWith(recipe.id);
    expect(fixture.componentInstance.selectedId()).toBe(recipe.id);
    expect(fixture.nativeElement.textContent).toContain('Recipe details');
  });

  it('uses server search, status filtering, and pagination for recipe lists', () => {
    const component = fixture.componentInstance;
    component.search.set('rice');
    component.statusFilter.set('ACTIVE');
    component.applyFilters();

    expect(api.list).toHaveBeenCalledWith({
      page: 1,
      pageSize: 20,
      search: 'rice',
      status: 'ACTIVE',
    });

    api.list.and.returnValue(of({ data: [recipe], pagination: { page: 2, pageSize: 20, total: 45, totalPages: 3 } }));
    component.load(2);
    expect(component.page()).toBe(2);
    expect(component.total()).toBe(45);
    expect(component.totalPages()).toBe(3);
  });

  it('shows the explicit theoretical-only preview result', () => {
    fixture.componentInstance.preview(recipe);
    expect(fixture.componentInstance.previewResult()?.stockMutated).toBe(false);
  });

  it('keeps numeric input values as strings in the recipe API contract', () => {
    api.create.and.returnValue(of({ data: recipe }));
    const component = fixture.componentInstance;
    component.menuItemId.set('menu-1');
    component.name.set('Rice bowl recipe');
    component.yieldUnitId.set('unit-1');
    component.updateComponent(0, 'inventoryItemId', 'item-1');
    component.updateComponent(0, 'quantity', 125);
    component.updateComponent(0, 'unitId', 'unit-1');

    component.save();

    expect(api.create).toHaveBeenCalledWith(jasmine.objectContaining({
      components: [jasmine.objectContaining({ quantity: '125' })],
    }));
  });

  it('clears protected recipe data and reloads only after READ restoration', async () => {
    expect(fixture.componentInstance.recipes()).toEqual([recipe]);
    grants.set([]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('You do not have permission to read recipes');
    expect(fixture.componentInstance.recipes()).toEqual([]);
    expect(fixture.componentInstance.selectedId()).toBe('');

    grants.set([fullGrants[0]!]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Rice bowl recipe');
  });

  it('preserves the draft form while refreshed capabilities are still loading', async () => {
    const component = fixture.componentInstance;
    component.select(recipe);
    fixture.detectChanges();
    await fixture.whenStable();
    component.name.set('Unsaved recipe draft');

    grants.set([]);
    authorizationLoading.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.name()).toBe('Unsaved recipe draft');
    expect(component.selectedId()).toBe(recipe.id);
    expect(fixture.nativeElement.textContent).toContain('Checking recipe permissions');
    expect(fixture.nativeElement.textContent).not.toContain('Rice bowl recipe');

    grants.set(fullGrants);
    authorizationLoading.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Rice bowl recipe');
    expect(component.name()).toBe('Unsaved recipe draft');
  });

  it('keeps the recipe list while removing mutation controls after MANAGE revocation', async () => {
    fixture.componentInstance.select(recipe);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Archive version');

    grants.set(fullGrants.filter((grant) => grant.action !== 'MANAGE'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Rice bowl recipe');
    expect(fixture.nativeElement.textContent).not.toContain('New draft');
    expect(fixture.nativeElement.textContent).not.toContain('Archive version');
    expect(fixture.componentInstance.selectedId()).toBe(recipe.id);

    grants.set(fullGrants);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Archive version');
  });

  it('clears a displayed preview and hides its action after PREVIEW revocation', async () => {
    fixture.componentInstance.select(recipe);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.preview(recipe);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Theoretical only');

    grants.set(fullGrants.filter((grant) => grant.action !== 'PREVIEW'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Calculate preview');
    expect(fixture.nativeElement.textContent).not.toContain('Theoretical only');
    expect(fixture.componentInstance.previewResult()).toBeNull();

    grants.set(fullGrants);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Calculate preview');
  });

  it('allows READ and PREVIEW without exposing mutation controls', async () => {
    grants.set(fullGrants.filter((grant) => grant.action !== 'MANAGE'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    fixture.componentInstance.select(recipe);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('Rice bowl recipe');
    expect(fixture.nativeElement.textContent).toContain('Calculate preview');
    expect(fixture.nativeElement.textContent).not.toContain('New draft');
    expect(fixture.nativeElement.textContent).not.toContain('Archive version');
  });

  it('clears outlet recipe state when the tenant context changes', async () => {
    fixture.componentInstance.select(recipe);
    context.set({ restaurantId: 'restaurant-2', outletId: 'outlet-2' });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.selectedId()).toBe('');
    expect(fixture.componentInstance.previewResult()).toBeNull();
  });
});

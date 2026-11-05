import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { Subject, of } from 'rxjs';
import { PagedResponse } from '../../core/api/api.types';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { CatalogMenu, MenuService } from './menu.service';
import { MenuCrudComponent } from './menu-crud.component';

describe('MenuCrudComponent', () => {
  let fixture: ComponentFixture<MenuCrudComponent>;
  const context = signal({
    organizationId: 'organization-1',
    workspaceId: 'workspace-1',
    restaurantId: null as string | null,
    outletId: null as string | null,
  });
  const listMenus = jasmine.createSpy('listMenus').and.returnValue(of({
    data: [],
    pagination: { page: 1, pageSize: 100, total: 0, totalPages: 0 },
  }));
  const loadCatalog = jasmine.createSpy('loadCatalog').and.returnValue(of(undefined));
  const menus = signal<CatalogMenu[]>([]);
  const categories = signal([]);
  const menuItems = signal([]);
  const taxCategories = signal([]);
  const pagination = signal({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  const clear = jasmine.createSpy('clear').and.callFake(() => {
    menus.set([]);
    categories.set([]);
    menuItems.set([]);
    taxCategories.set([]);
    pagination.set({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  });
  const menuService = {
    menus,
    categories,
    menuItems,
    taxCategories,
    pagination,
    loading: signal(false),
    error: signal(null),
    listMenus,
    loadCatalog,
    clear,
  };

  beforeEach(async () => {
    context.set({
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: null,
      outletId: null,
    });
    listMenus.calls.reset();
    loadCatalog.calls.reset();
    clear.calls.reset();
    await TestBed.configureTestingModule({
      imports: [MenuCrudComponent],
      providers: [
        provideRouter([]),
        { provide: MenuService, useValue: menuService },
        {
          provide: TenantContextService,
          useValue: {
            context,
            restaurants: signal([]),
            contextChanged$: new Subject(),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(MenuCrudComponent);
    fixture.detectChanges();
  });

  it('requires an authorized restaurant context and does not issue catalog requests without one', () => {
    expect(fixture.nativeElement.textContent).toContain('Select an authorized restaurant');
    expect(listMenus).not.toHaveBeenCalled();
  });

  it('stores the authorized menu list before loading its catalog', () => {
    const menu = {
      id: 'menu-1',
      restaurantId: 'restaurant-1',
      name: 'Main Menu',
      code: 'main',
      description: null,
      status: 'ACTIVE' as const,
      isDefault: true,
      displayOrder: 0,
    };
    context.update((value) => ({ ...value, restaurantId: 'restaurant-1' }));
    listMenus.and.returnValue(of({
      data: [menu],
      pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    }));

    fixture.componentInstance.loadMenus();

    expect(menus()).toEqual([menu]);
    expect(fixture.componentInstance.selectedMenuId()).toBe('menu-1');
    expect(loadCatalog).toHaveBeenCalledWith('menu-1');
  });

  it('ignores a stale menu-list response after the selected restaurant changes', () => {
    const staleResponse = new Subject<PagedResponse<CatalogMenu>>();
    const currentResponse = new Subject<PagedResponse<CatalogMenu>>();
    context.update((value) => ({ ...value, restaurantId: 'restaurant-1' }));
    listMenus.and.returnValues(staleResponse, currentResponse);

    fixture.componentInstance.loadMenus();
    context.update((value) => ({ ...value, restaurantId: 'restaurant-2' }));
    fixture.componentInstance.loadMenus();

    staleResponse.next({
      data: [{ id: 'old-menu', restaurantId: 'restaurant-1', name: 'Old', code: 'old', description: null, status: 'ACTIVE', isDefault: true, displayOrder: 0 }],
      pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    });
    currentResponse.next({
      data: [{ id: 'new-menu', restaurantId: 'restaurant-2', name: 'New', code: 'new', description: null, status: 'ACTIVE', isDefault: true, displayOrder: 0 }],
      pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    });

    expect(menus().map((menu) => menu.id)).toEqual(['new-menu']);
    expect(fixture.componentInstance.selectedMenuId()).toBe('new-menu');
  });
});

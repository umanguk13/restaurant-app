const recordSpy = jest.fn().mockResolvedValue({ id: 'audit-1' });
const mockCreateCatalogUseCases = jest.fn();
const mockCreateAuditService = jest.fn(() => ({ record: recordSpy }));

jest.mock('../../src/modules/catalog/application/use-cases', () => ({
  createCatalogUseCases: (...args: unknown[]) => mockCreateCatalogUseCases(...args),
}));

jest.mock('../../src/modules/audit/application/audit-service', () => ({
  createAuditService: () => mockCreateAuditService(),
}));

import { createCatalogControllers } from '../../src/modules/catalog/presentation/controllers';

describe('catalog controllers audit wiring', () => {
  function createControllerHarness(overrides: Partial<Record<string, jest.Mock>> = {}) {
    const useCases = {
      listMenus: jest.fn(),
      getMenu: jest.fn(),
      createMenu: jest.fn(),
      updateMenu: jest.fn(),
      listCategories: jest.fn(),
      getCategory: jest.fn(),
      createCategory: jest.fn(),
      updateCategory: jest.fn(),
      listItems: jest.fn(),
      getItem: jest.fn().mockResolvedValue({ id: 'item-1', restaurantId: 'rest-1' }),
      createItem: jest.fn(),
      updateItem: jest.fn(),
      listPrices: jest.fn(),
      getPrice: jest.fn(),
      createPrice: jest.fn(),
      updatePrice: jest.fn(),
      listTaxCategories: jest.fn(),
      getTaxCategory: jest.fn().mockResolvedValue({ id: 'tax-1', restaurantId: 'rest-1' }),
      createTaxCategory: jest.fn(),
      updateTaxCategory: jest.fn(),
      listModifierGroups: jest.fn(),
      getModifierGroup: jest.fn().mockResolvedValue({ id: 'group-1', restaurantId: 'rest-1' }),
      createModifierGroup: jest.fn(),
      updateModifierGroup: jest.fn(),
      listModifiers: jest.fn(),
      getModifier: jest.fn().mockResolvedValue({ id: 'modifier-1', modifierGroupId: 'group-1' }),
      createModifier: jest.fn(),
      updateModifier: jest.fn(),
      listItemModifierGroups: jest.fn(),
      attachModifierGroup: jest.fn(),
      detachModifierGroup: jest.fn(),
      listAvailability: jest.fn(),
      getAvailability: jest.fn().mockResolvedValue(null),
      upsertAvailability: jest.fn(),
      itemOrThrow: jest.fn(),
      menuOrThrow: jest.fn(),
      categoryOrThrow: jest.fn(),
      modifierGroupOrThrow: jest.fn(),
      modifierOrThrow: jest.fn(),
      ...overrides,
    };
    mockCreateCatalogUseCases.mockReturnValue(useCases);
    const handlers = createCatalogControllers({ connect: () => ({}) } as never, { } as never);
    return { handlers, useCases };
  }

  function createResponse() {
    const res: any = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
  }

  beforeEach(() => {
    recordSpy.mockClear();
    mockCreateCatalogUseCases.mockClear();
    mockCreateAuditService.mockClear();
  });

  it('records a CREATE audit event when creating a tax category', async () => {
    const { handlers, useCases } = createControllerHarness({ createTaxCategory: jest.fn().mockResolvedValue({ id: 'tax-1', restaurantId: 'rest-1', code: 'vat', name: 'VAT' }) });
    const req: any = { body: { restaurantId: 'rest-1', name: 'VAT', code: 'vat', rate: '5' }, context: { organizationId: 'org-1', workspaceId: 'workspace-1', authenticatedUserId: 'user-1', requestId: 'request-1' }, ip: '127.0.0.1', header: () => 'jest' };
    const res = createResponse();

    await handlers.createTaxCategory(req, res, jest.fn());

    expect(useCases.createTaxCategory).toHaveBeenCalled();
    expect(recordSpy).toHaveBeenCalledWith(expect.objectContaining({
      action: 'CREATE',
      domain: 'MENU',
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'rest-1',
      resourceType: 'TAX_CATEGORY',
      resourceId: 'tax-1',
    }));
  });

  it('records an UPDATE audit event when updating a tax category', async () => {
    const { handlers, useCases } = createControllerHarness({
      getTaxCategory: jest.fn().mockResolvedValue({ id: 'tax-1', restaurantId: 'rest-1', code: 'vat', name: 'VAT', status: 'ACTIVE' }),
      updateTaxCategory: jest.fn().mockResolvedValue({ id: 'tax-1', restaurantId: 'rest-1', code: 'vat', name: 'VAT 2', status: 'ACTIVE' }),
    });
    const req: any = { params: { id: 'tax-1' }, body: { name: 'VAT 2' }, context: { organizationId: 'org-1', workspaceId: 'workspace-1', authenticatedUserId: 'user-1', requestId: 'request-2' }, ip: '127.0.0.1', header: () => 'jest' };
    const res = createResponse();

    await handlers.updateTaxCategory(req, res, jest.fn());

    expect(useCases.getTaxCategory).toHaveBeenCalledWith('tax-1');
    expect(useCases.updateTaxCategory).toHaveBeenCalledWith('tax-1', { name: 'VAT 2' });
    expect(recordSpy).toHaveBeenCalledWith(expect.objectContaining({
      action: 'UPDATE',
      resourceType: 'TAX_CATEGORY',
      resourceId: 'tax-1',
      beforeState: expect.objectContaining({ id: 'tax-1' }),
      afterState: expect.objectContaining({ id: 'tax-1' }),
    }));
  });

  it('records a CONFIG_CHANGED audit event when creating a menu item price', async () => {
    const { handlers, useCases } = createControllerHarness({
      createPrice: jest.fn().mockResolvedValue({ id: 'price-1', menuItemId: 'item-1', outletId: 'outlet-1', price: '10.00' }),
      getItem: jest.fn().mockResolvedValue({ id: 'item-1', restaurantId: 'rest-1' }),
    });
    const req: any = { body: { menuItemId: 'item-1', outletId: 'outlet-1', price: '10.00', currency: 'USD' }, context: { organizationId: 'org-1', workspaceId: 'workspace-1', authenticatedUserId: 'user-1', requestId: 'request-3' }, ip: '127.0.0.1', header: () => 'jest' };
    const res = createResponse();

    await handlers.createPrice(req, res, jest.fn());

    expect(useCases.createPrice).toHaveBeenCalled();
    expect(recordSpy).toHaveBeenCalledWith(expect.objectContaining({
      action: 'CONFIG_CHANGED',
      resourceType: 'MENU_ITEM_PRICE',
      resourceId: 'price-1',
      restaurantId: 'rest-1',
      outletId: 'outlet-1',
    }));
  });

  it('rejects menu-list queries that name a different restaurant than the authorized context', async () => {
    const { handlers, useCases } = createControllerHarness();
    const req: any = { query: { restaurantId: 'restaurant-foreign' }, context: { restaurantId: 'restaurant-current' } };
    const res = createResponse();
    const next = jest.fn();

    await handlers.listMenus(req, res, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: 'FORBIDDEN', status: 403 }));
    expect(useCases.listMenus).not.toHaveBeenCalled();
  });

  it('rejects modifier-group list queries that name a different restaurant than the authorized context', async () => {
    const { handlers, useCases } = createControllerHarness();
    const req: any = { query: { restaurantId: 'restaurant-foreign' }, context: { restaurantId: 'restaurant-current' } };
    const res = createResponse();
    const next = jest.fn();

    await handlers.listModifierGroups(req, res, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: 'FORBIDDEN', status: 403 }));
    expect(useCases.listModifierGroups).not.toHaveBeenCalled();
  });

  it('scopes modifier list queries to the authorized restaurant', async () => {
    const { handlers, useCases } = createControllerHarness();
    const req: any = { query: { modifierGroupId: 'group-1' }, context: { restaurantId: 'restaurant-current' } };
    const res = createResponse();
    useCases.listModifiers.mockResolvedValue({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } });

    await handlers.listModifiers(req, res, jest.fn());

    expect(useCases.listModifiers).toHaveBeenCalledWith(expect.objectContaining({
      modifierGroupId: 'group-1',
      restaurantId: 'restaurant-current',
    }));
  });
});

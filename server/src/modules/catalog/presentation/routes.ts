import { NextFunction, Request, Response, Router } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { validateRequest } from '../../../shared/validation/validation';
import { buildAuthSecurity } from '../../auth/infrastructure/security';
import { SequelizeAuthUserRepository } from '../../auth/infrastructure/repositories';
import { createAuthorizationMiddleware, createAuthorizationService, AuthorizationScopeRef } from '../../authorization';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { createCatalogControllers } from './controllers';
import { availabilityBulkSchema, availabilityParamsSchema, availabilityUpdateSchema, categoryCreateSchema, categoryListSchema, categoryParamsSchema, categoryUpdateSchema, itemCreateSchema, itemListSchema, itemModifierGroupAttachSchema, itemModifierGroupParamsSchema, itemParamsSchema, itemUpdateSchema, menuCreateSchema, menuListSchema, menuParamsSchema, menuUpdateSchema, modifierCreateSchema, modifierGroupCreateSchema, modifierGroupListSchema, modifierGroupParamsSchema, modifierGroupUpdateSchema, modifierListSchema, modifierParamsSchema, modifierUpdateSchema, priceCreateSchema, priceListSchema, priceParamsSchema, priceUpdateSchema, pricingModeQuerySchema, pricingModeSchema, taxCategoryCreateSchema, taxCategoryListSchema, taxCategoryParamsSchema, taxCategoryUpdateSchema, variantCreateSchema, variantParamsSchema, variantUpdateSchema } from './validators';
import { SequelizeMenuCategoryRepository, SequelizeMenuItemAvailabilityRepository, SequelizeMenuItemModifierGroupRepository, SequelizeMenuItemPriceRepository, SequelizeMenuItemRepository, SequelizeMenuItemVariantRepository, SequelizeMenuRepository, SequelizeModifierGroupRepository, SequelizeModifierRepository, SequelizeRestaurantCatalogPricingRepository, SequelizeTaxCategoryRepository } from '../infrastructure/repositories';

function createAuthorizationDependencies() {
  return {
    users: new SequelizeAuthUserRepository(),
    assignments: new SequelizeUserRoleAssignmentRepository(),
    rolePermissions: new SequelizeRolePermissionRepository(),
    organizations: new SequelizeOrganizationRepository(),
    workspaces: new SequelizeWorkspaceRepository(),
    restaurants: new SequelizeRestaurantRepository(),
    outlets: new SequelizeOutletRepository(),
  };
}

import { SequelizeRolePermissionRepository, SequelizeUserRoleAssignmentRepository } from '../../access/infrastructure/repositories';

function restaurantScope(req: Request): AuthorizationScopeRef | null {
  return req.context?.restaurantId ? { scopeType: 'RESTAURANT', scopeId: req.context.restaurantId } : null;
}

function menuItemListScope(req: Request): AuthorizationScopeRef | null {
  if (req.context?.outletId) return { scopeType: 'OUTLET', scopeId: req.context.outletId };
  return restaurantScope(req);
}

function selectedAvailabilityScope(req: Request, repositories: ReturnType<typeof createRepositories>): Promise<AuthorizationScopeRef | null> {
  if (req.context?.outletId) return Promise.resolve({ scopeType: 'OUTLET', scopeId: req.context.outletId });
  return itemScopeResolver(repositories)(req);
}

function createRepositories() {
  return {
    menus: new SequelizeMenuRepository(),
    categories: new SequelizeMenuCategoryRepository(),
    items: new SequelizeMenuItemRepository(),
    variants: new SequelizeMenuItemVariantRepository(),
    catalogPricing: new SequelizeRestaurantCatalogPricingRepository(),
    prices: new SequelizeMenuItemPriceRepository(),
    taxCategories: new SequelizeTaxCategoryRepository(),
    modifierGroups: new SequelizeModifierGroupRepository(),
    modifiers: new SequelizeModifierRepository(),
    itemModifierGroups: new SequelizeMenuItemModifierGroupRepository(),
    availability: new SequelizeMenuItemAvailabilityRepository(),
  };
}

function menuScopeResolver(repositories: ReturnType<typeof createRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const menu = await repositories.menus.findById(req.params['id']);
    return menu ? { scopeType: 'RESTAURANT', scopeId: menu.restaurantId } : null;
  };
}

function categoryScopeResolver(repositories: ReturnType<typeof createRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const category = await repositories.categories.findById(req.params['id']);
    return category ? { scopeType: 'RESTAURANT', scopeId: category.restaurantId } : null;
  };
}

function itemScopeResolver(repositories: ReturnType<typeof createRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const item = await repositories.items.findById(req.params['id']);
    return item ? { scopeType: 'RESTAURANT', scopeId: item.restaurantId } : null;
  };
}

function priceScopeResolver(repositories: ReturnType<typeof createRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const price = await repositories.prices.findById(req.params['id']);
    if (!price) return null;
    const item = await repositories.items.findById(price.menuItemId);
    return item ? { scopeType: 'RESTAURANT', scopeId: item.restaurantId } : null;
  };
}

function variantScopeResolver(repositories: ReturnType<typeof createRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const variant = await repositories.variants.findById(req.params['variantId']);
    if (!variant) return null;
    const item = await repositories.items.findById(variant.menuItemId);
    return item ? { scopeType: 'RESTAURANT', scopeId: item.restaurantId } : null;
  };
}

function taxCategoryScopeResolver(repositories: ReturnType<typeof createRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const taxCategory = await repositories.taxCategories.findById(req.params['id']);
    return taxCategory ? { scopeType: 'RESTAURANT', scopeId: taxCategory.restaurantId } : null;
  };
}

function modifierGroupScopeResolver(repositories: ReturnType<typeof createRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const group = await repositories.modifierGroups.findById(req.params['id']);
    return group ? { scopeType: 'RESTAURANT', scopeId: group.restaurantId } : null;
  };
}

function modifierScopeResolver(repositories: ReturnType<typeof createRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const modifier = await repositories.modifiers.findById(req.params['id']);
    if (!modifier) return null;
    const group = await repositories.modifierGroups.findById(modifier.modifierGroupId);
    return group ? { scopeType: 'RESTAURANT', scopeId: group.restaurantId } : null;
  };
}

interface CatalogRouteDependencies { config: AppConfig; databaseManager: DatabaseManager; }

export function createCatalogRouter(dependencies: CatalogRouteDependencies): Router {
  const router = Router();
  const sequelize = dependencies.databaseManager.connect();

  if (!sequelize) {
    const unavailable = (_req: Request, _res: Response, next: NextFunction): void => next(new AppError('DATABASE_ERROR', 'Catalog module requires a configured database.', 503));
    router.get('/menus', unavailable); router.post('/menus', unavailable); router.get('/menus/:id', unavailable); router.patch('/menus/:id', unavailable);
    router.get('/menu-categories', unavailable); router.post('/menu-categories', unavailable); router.get('/menu-categories/:id', unavailable); router.patch('/menu-categories/:id', unavailable);
    router.get('/menu-items', unavailable); router.post('/menu-items', unavailable); router.get('/menu-items/:id', unavailable); router.patch('/menu-items/:id', unavailable); router.get('/menu-items/:id/pos-options', unavailable); router.get('/menu-items/:id/variants', unavailable); router.post('/menu-items/:id/variants', unavailable); router.patch('/menu-item-variants/:variantId', unavailable); router.get('/menu-items/:id/modifier-groups', unavailable); router.post('/menu-items/:id/modifier-groups', unavailable); router.delete('/menu-items/:id/modifier-groups/:modifierGroupId', unavailable); router.get('/menu-items/:id/availability', unavailable); router.put('/menu-items/:id/availability', unavailable); router.put('/menu-items/:id/availability/bulk', unavailable); router.delete('/menu-items/:id/availability/:outletId', unavailable); router.get('/catalog/pricing-mode', unavailable); router.patch('/catalog/pricing-mode', unavailable);
    router.get('/menu-item-prices', unavailable); router.post('/menu-item-prices', unavailable); router.patch('/menu-item-prices/:id', unavailable);
    router.get('/tax-categories', unavailable); router.post('/tax-categories', unavailable); router.patch('/tax-categories/:id', unavailable);
    router.get('/modifier-groups', unavailable); router.post('/modifier-groups', unavailable); router.patch('/modifier-groups/:id', unavailable);
    router.get('/modifiers', unavailable); router.post('/modifiers', unavailable); router.patch('/modifiers/:id', unavailable);
    return router;
  }

  const controllers = createCatalogControllers(dependencies.databaseManager, dependencies.config);
  const repositories = createRepositories();
  const { authMiddleware } = buildAuthSecurity(dependencies.config, dependencies.databaseManager);
  const authorization = createAuthorizationService(createAuthorizationDependencies());

  router.use(authMiddleware);

  router.get('/menus', validateRequest({ query: menuListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), controllers.listMenus);
  router.post('/menus', validateRequest({ body: menuCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), controllers.createMenu);
  router.get('/menus/:id', validateRequest({ params: menuParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu', action: 'READ', scope: 'RESTAURANT' }, resolveScope: menuScopeResolver(repositories) }), controllers.getMenu);
  router.patch('/menus/:id', validateRequest({ params: menuParamsSchema, body: menuUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: menuScopeResolver(repositories) }), controllers.updateMenu);

  router.get('/menu-categories', validateRequest({ query: categoryListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-categories', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), controllers.listCategories);
  router.post('/menu-categories', validateRequest({ body: categoryCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-categories', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: async (req) => { const menu = await repositories.menus.findById(req.body.menuId); return menu ? { scopeType: 'RESTAURANT', scopeId: menu.restaurantId } : null; } }), controllers.createCategory);
  router.get('/menu-categories/:id', validateRequest({ params: categoryParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-categories', action: 'READ', scope: 'RESTAURANT' }, resolveScope: categoryScopeResolver(repositories) }), controllers.getCategory);
  router.patch('/menu-categories/:id', validateRequest({ params: categoryParamsSchema, body: categoryUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-categories', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: categoryScopeResolver(repositories) }), controllers.updateCategory);

  router.get('/menu-items', validateRequest({ query: itemListSchema }), createAuthorizationMiddleware(authorization, { capability: (req) => ({ domain: 'menu-items', action: 'READ', scope: req.context?.outletId ? 'OUTLET' : 'RESTAURANT' }), resolveScope: menuItemListScope }), controllers.listItems);
  router.post('/menu-items', validateRequest({ body: itemCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-items', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: async (req) => { const menu = await repositories.menus.findById(req.body.menuId); return menu ? { scopeType: 'RESTAURANT', scopeId: menu.restaurantId } : null; } }), controllers.createItem);
  router.get('/menu-items/:id', validateRequest({ params: itemParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-items', action: 'READ', scope: 'RESTAURANT' }, resolveScope: itemScopeResolver(repositories) }), controllers.getItem);
  router.get('/menu-items/:id/pos-options', validateRequest({ params: itemParamsSchema }), createAuthorizationMiddleware(authorization, { capability: (req) => ({ domain: 'menu-items', action: 'READ', scope: req.context?.outletId ? 'OUTLET' : 'RESTAURANT' }), resolveScope: menuItemListScope }), controllers.getPosOptions);
  router.patch('/menu-items/:id', validateRequest({ params: itemParamsSchema, body: itemUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-items', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: itemScopeResolver(repositories) }), controllers.updateItem);
  router.get('/menu-items/:id/variants', validateRequest({ params: itemParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-items', action: 'READ', scope: 'RESTAURANT' }, resolveScope: itemScopeResolver(repositories) }), controllers.listVariants);
  router.post('/menu-items/:id/variants', validateRequest({ params: itemParamsSchema, body: variantCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-items', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: itemScopeResolver(repositories) }), controllers.createVariant);
  router.patch('/menu-item-variants/:variantId', validateRequest({ params: variantParamsSchema, body: variantUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-items', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: variantScopeResolver(repositories) }), controllers.updateVariant);
  router.get('/menu-items/:id/modifier-groups', validateRequest({ params: itemParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-items', action: 'READ', scope: 'RESTAURANT' }, resolveScope: itemScopeResolver(repositories) }), controllers.listItemModifierGroups);
  router.post('/menu-items/:id/modifier-groups', validateRequest({ params: itemParamsSchema, body: itemModifierGroupAttachSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-items', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: itemScopeResolver(repositories) }), controllers.attachModifierGroup);
  router.delete('/menu-items/:id/modifier-groups/:modifierGroupId', validateRequest({ params: itemModifierGroupParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-items', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: itemScopeResolver(repositories) }), controllers.detachModifierGroup);
  router.get('/menu-items/:id/availability', validateRequest({ params: itemParamsSchema }), createAuthorizationMiddleware(authorization, { capability: (req) => ({ domain: 'menu-item-availability', action: 'READ', scope: req.context?.outletId ? 'OUTLET' : 'RESTAURANT' }), resolveScope: (req) => selectedAvailabilityScope(req, repositories) }), controllers.listAvailability);
  router.put('/menu-items/:id/availability', validateRequest({ params: itemParamsSchema, body: availabilityUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: (req) => ({ domain: 'menu-item-availability', action: 'UPDATE', scope: req.context?.outletId ? 'OUTLET' : 'RESTAURANT' }), resolveScope: (req) => selectedAvailabilityScope(req, repositories) }), controllers.upsertAvailability);
  router.put('/menu-items/:id/availability/bulk', validateRequest({ params: itemParamsSchema, body: availabilityBulkSchema }), createAuthorizationMiddleware(authorization, { capability: (req) => ({ domain: 'menu-item-availability', action: 'UPDATE', scope: req.context?.outletId ? 'OUTLET' : 'RESTAURANT' }), resolveScope: (req) => selectedAvailabilityScope(req, repositories) }), controllers.bulkAssignAvailability);
  router.delete('/menu-items/:id/availability/:outletId', validateRequest({ params: availabilityParamsSchema }), createAuthorizationMiddleware(authorization, { capability: (req) => ({ domain: 'menu-item-availability', action: 'UPDATE', scope: req.context?.outletId ? 'OUTLET' : 'RESTAURANT' }), resolveScope: (req) => selectedAvailabilityScope(req, repositories) }), controllers.removeAvailability);

  router.get('/catalog/pricing-mode', validateRequest({ query: pricingModeQuerySchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-item-prices', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), controllers.getPricingMode);
  router.patch('/catalog/pricing-mode', validateRequest({ body: pricingModeSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-item-prices', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), controllers.setPricingMode);

  router.get('/menu-item-prices', validateRequest({ query: priceListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-item-prices', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), controllers.listPrices);
  router.post('/menu-item-prices', validateRequest({ body: priceCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-item-prices', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: async (req) => { const item = await repositories.items.findById(req.body.menuItemId); return item ? { scopeType: 'RESTAURANT', scopeId: item.restaurantId } : null; } }), controllers.createPrice);
  router.patch('/menu-item-prices/:id', validateRequest({ params: priceParamsSchema, body: priceUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'menu-item-prices', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: priceScopeResolver(repositories) }), controllers.updatePrice);

  router.get('/tax-categories', validateRequest({ query: taxCategoryListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'tax-categories', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), controllers.listTaxCategories);
  router.post('/tax-categories', validateRequest({ body: taxCategoryCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'tax-categories', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), controllers.createTaxCategory);
  router.patch('/tax-categories/:id', validateRequest({ params: taxCategoryParamsSchema, body: taxCategoryUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'tax-categories', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: taxCategoryScopeResolver(repositories) }), controllers.updateTaxCategory);

  router.get('/modifier-groups', validateRequest({ query: modifierGroupListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'modifier-groups', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), controllers.listModifierGroups);
  router.post('/modifier-groups', validateRequest({ body: modifierGroupCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'modifier-groups', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), controllers.createModifierGroup);
  router.patch('/modifier-groups/:id', validateRequest({ params: modifierGroupParamsSchema, body: modifierGroupUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'modifier-groups', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: modifierGroupScopeResolver(repositories) }), controllers.updateModifierGroup);

  router.get('/modifiers', validateRequest({ query: modifierListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'modifiers', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), controllers.listModifiers);
  router.post('/modifiers', validateRequest({ body: modifierCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'modifiers', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: async (req) => { const group = await repositories.modifierGroups.findById(req.body.modifierGroupId); return group ? { scopeType: 'RESTAURANT', scopeId: group.restaurantId } : null; } }), controllers.createModifier);
  router.patch('/modifiers/:id', validateRequest({ params: modifierParamsSchema, body: modifierUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'modifiers', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: modifierScopeResolver(repositories) }), controllers.updateModifier);

  return router;
}
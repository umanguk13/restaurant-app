import { NextFunction, Request, Response } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { createListResponse, createMutationResponse, createSingleResponse } from '../../../shared/http/api-response';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { createCatalogUseCases } from '../application/use-cases';
import { SequelizeMenuCategoryRepository, SequelizeMenuItemAvailabilityRepository, SequelizeMenuItemModifierGroupRepository, SequelizeMenuItemPriceRepository, SequelizeMenuItemRepository, SequelizeMenuItemVariantRepository, SequelizeMenuRepository, SequelizeModifierGroupRepository, SequelizeModifierRepository, SequelizeRestaurantCatalogPricingRepository, SequelizeTaxCategoryRepository } from '../infrastructure/repositories';

function toQueryNumber(value: unknown): number | undefined {
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  if (typeof value === 'number') return value;
  return undefined;
}

function toQueryBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

function selectedRestaurantId(req: Request, requestedId: unknown): string {
  const restaurantId = req.context?.restaurantId;
  if (!restaurantId) throw new AppError('FORBIDDEN', 'A restaurant context is required for catalog administration.', 403);
  if (typeof requestedId === 'string' && requestedId !== restaurantId) {
    throw new AppError('FORBIDDEN', 'Catalog data can only be listed in the selected restaurant context.', 403);
  }
  return restaurantId;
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

function createTenancyRepositories() {
  return {
    organizations: new SequelizeOrganizationRepository(),
    workspaces: new SequelizeWorkspaceRepository(),
    restaurants: new SequelizeRestaurantRepository(),
    outlets: new SequelizeOutletRepository(),
  };
}

export function createCatalogControllers(databaseManager: DatabaseManager, _config: AppConfig) {
  const sequelize = databaseManager.connect();
  if (!sequelize) throw new AppError('DATABASE_ERROR', 'Catalog module requires a configured database.', 503);
  const repositories = createRepositories();
  const tenancy = createTenancyRepositories();
  const useCases = createCatalogUseCases({ ...repositories, ...tenancy });
  const auditService = createAuditService(new SequelizeAuditLogRepository());

  async function recordAudit(req: Request, event: { action: 'CREATE' | 'UPDATE' | 'DELETE' | 'CONFIG_CHANGED'; domain: 'MENU'; organizationId: string; workspaceId?: string | null; restaurantId?: string | null; outletId?: string | null; resourceType: string; resourceId: string; metadata?: Record<string, unknown>; beforeState?: unknown; afterState?: unknown; }): Promise<void> {
    try {
      await auditService.record({
        ...event,
        status: 'SUCCESS',
        actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
        actorUserId: req.context?.authenticatedUserId ?? null,
        sessionId: req.context?.sessionId ?? null,
        requestId: req.context?.requestId ?? req.requestId ?? null,
        ipAddress: req.ip ?? null,
        userAgent: req.header('user-agent') ?? null,
        workspaceId: req.context?.workspaceId ?? null,
        scopeType: 'RESTAURANT',
        scopeId: event.restaurantId ?? event.organizationId,
      });
    } catch (error) {
      const logger = req.app.get('logger') as { warn?: (...args: unknown[]) => void } | undefined;
      logger?.warn?.({ err: error, requestId: req.requestId }, 'audit record failed');
    }
  }

  return {
    listMenus: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const data = await useCases.listMenus({
          page: toQueryNumber(req.query['page']) ?? 1,
          pageSize: toQueryNumber(req.query['pageSize']) ?? 20,
          sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined,
          sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined,
          status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
          restaurantId: selectedRestaurantId(req, req.query['restaurantId']),
        });
        res.status(200).json(createListResponse(data.data, data.pagination));
      } catch (error) {
        next(error);
      }
    },
    getMenu: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.getMenu(req.params['id']))); } catch (error) { next(error); } },
    createMenu: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createMenu(req.body); await recordAudit(req, { action: 'CREATE', domain: 'MENU', organizationId: req.context?.organizationId ?? created.restaurantId, restaurantId: created.restaurantId, resourceType: 'MENU', resourceId: created.id, metadata: { code: created.code, name: created.name } }); res.status(201).json(createMutationResponse(created, 'Menu created')); } catch (error) { next(error); } },
    updateMenu: async (req: Request, res: Response, next: NextFunction) => { try { const before = await useCases.getMenu(req.params['id']); const updated = await useCases.updateMenu(req.params['id'], req.body); await recordAudit(req, { action: 'UPDATE', domain: 'MENU', organizationId: req.context?.organizationId ?? updated?.restaurantId ?? before.restaurantId, restaurantId: updated?.restaurantId ?? before.restaurantId, resourceType: 'MENU', resourceId: updated?.id ?? req.params['id'], beforeState: before, afterState: updated }); res.status(200).json(createMutationResponse(updated, 'Menu updated')); } catch (error) { next(error); } },

    listCategories: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const data = await useCases.listCategories({
          page: toQueryNumber(req.query['page']) ?? 1,
          pageSize: toQueryNumber(req.query['pageSize']) ?? 20,
          sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined,
          sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined,
          status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
          menuId: typeof req.query['menuId'] === 'string' ? req.query['menuId'] : undefined,
          restaurantId: selectedRestaurantId(req, req.query['restaurantId']),
          search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined,
        });
        res.status(200).json(createListResponse(data.data, data.pagination));
      } catch (error) {
        next(error);
      }
    },
    getCategory: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.getCategory(req.params['id']))); } catch (error) { next(error); } },
    createCategory: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createCategory(req.body); await recordAudit(req, { action: 'CREATE', domain: 'MENU', organizationId: req.context?.organizationId ?? created.restaurantId, restaurantId: created.restaurantId, resourceType: 'MENU_CATEGORY', resourceId: created.id, metadata: { code: created.code, name: created.name } }); res.status(201).json(createMutationResponse(created, 'Menu category created')); } catch (error) { next(error); } },
    updateCategory: async (req: Request, res: Response, next: NextFunction) => { try { const before = await useCases.getCategory(req.params['id']); const updated = await useCases.updateCategory(req.params['id'], req.body); await recordAudit(req, { action: 'UPDATE', domain: 'MENU', organizationId: req.context?.organizationId ?? updated?.restaurantId ?? before.restaurantId, restaurantId: updated?.restaurantId ?? before.restaurantId, resourceType: 'MENU_CATEGORY', resourceId: updated?.id ?? req.params['id'], beforeState: before, afterState: updated }); res.status(200).json(createMutationResponse(updated, 'Menu category updated')); } catch (error) { next(error); } },

    listItems: async (req: Request, res: Response, next: NextFunction) => {
      try {
        selectedRestaurantId(req, req.query['restaurantId']);
        const data = await useCases.listItems({
          page: toQueryNumber(req.query['page']) ?? 1,
          pageSize: toQueryNumber(req.query['pageSize']) ?? 20,
          sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined,
          sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined,
          status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
          menuId: typeof req.query['menuId'] === 'string' ? req.query['menuId'] : undefined,
          categoryId: typeof req.query['categoryId'] === 'string' ? req.query['categoryId'] : undefined,
          restaurantId: req.context?.restaurantId,
          itemType: typeof req.query['itemType'] === 'string' ? req.query['itemType'] : undefined,
          isAvailable: toQueryBoolean(req.query['isAvailable']),
          availableAtOutletId: req.context?.outletId,
          search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined,
        });
        res.status(200).json(createListResponse(data.data, data.pagination));
      } catch (error) {
        next(error);
      }
    },
    getItem: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.getItem(req.params['id']))); } catch (error) { next(error); } },
    getPosOptions: async (req: Request, res: Response, next: NextFunction) => { try { const item = await useCases.getItem(req.params['id']); if (item.restaurantId !== selectedRestaurantId(req, undefined)) throw new AppError('FORBIDDEN', 'POS options can only be loaded for the selected restaurant.', 403); res.status(200).json(createSingleResponse(await useCases.getPosOptions(item.id))); } catch (error) { next(error); } },
    createItem: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createItem(req.body); await recordAudit(req, { action: 'CREATE', domain: 'MENU', organizationId: req.context?.organizationId ?? created.restaurantId, restaurantId: created.restaurantId, resourceType: 'MENU_ITEM', resourceId: created.id, metadata: { sku: created.sku, name: created.name } }); res.status(201).json(createMutationResponse(created, 'Menu item created')); } catch (error) { next(error); } },
    updateItem: async (req: Request, res: Response, next: NextFunction) => { try { const before = await useCases.getItem(req.params['id']); const updated = await useCases.updateItem(req.params['id'], req.body); await recordAudit(req, { action: 'UPDATE', domain: 'MENU', organizationId: req.context?.organizationId ?? updated?.restaurantId ?? before.restaurantId, restaurantId: updated?.restaurantId ?? before.restaurantId, resourceType: 'MENU_ITEM', resourceId: updated?.id ?? req.params['id'], beforeState: before, afterState: updated }); res.status(200).json(createMutationResponse(updated, 'Menu item updated')); } catch (error) { next(error); } },
    listVariants: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.listVariants(req.params['id']))); } catch (error) { next(error); } },
    createVariant: async (req: Request, res: Response, next: NextFunction) => { try { const item = await useCases.getItem(req.params['id']); const variant = await useCases.createVariant(item.id, req.body); await recordAudit(req, { action: 'CREATE', domain: 'MENU', organizationId: req.context?.organizationId ?? item.restaurantId, restaurantId: item.restaurantId, resourceType: 'MENU_ITEM_VARIANT', resourceId: variant.id, afterState: variant }); res.status(201).json(createMutationResponse(variant, 'Menu item variant created')); } catch (error) { next(error); } },
    updateVariant: async (req: Request, res: Response, next: NextFunction) => { try { const variant = await useCases.updateVariant(req.params['variantId'], req.body); const item = await useCases.getItem(variant.menuItemId); await recordAudit(req, { action: 'UPDATE', domain: 'MENU', organizationId: req.context?.organizationId ?? item.restaurantId, restaurantId: item.restaurantId, resourceType: 'MENU_ITEM_VARIANT', resourceId: variant.id, afterState: variant }); res.status(200).json(createMutationResponse(variant, 'Menu item variant updated')); } catch (error) { next(error); } },

    listPrices: async (req: Request, res: Response, next: NextFunction) => { try { const data = await useCases.listPrices({ page: toQueryNumber(req.query['page']) ?? 1, pageSize: toQueryNumber(req.query['pageSize']) ?? 20, sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined, sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined, status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined, menuItemId: typeof req.query['menuItemId'] === 'string' ? req.query['menuItemId'] : undefined, menuItemIds: typeof req.query['menuItemIds'] === 'string' ? req.query['menuItemIds'].split(',') : undefined, variantId: typeof req.query['variantId'] === 'string' ? req.query['variantId'] : undefined, outletId: typeof req.query['outletId'] === 'string' ? req.query['outletId'] : undefined, restaurantId: req.context?.restaurantId }); res.status(200).json(createListResponse(data.data, data.pagination)); } catch (error) { next(error); } },
    createPrice: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createPrice(req.body); const item = await useCases.getItem(created.menuItemId); await recordAudit(req, { action: 'CONFIG_CHANGED', domain: 'MENU', organizationId: req.context?.organizationId ?? item.restaurantId, restaurantId: item.restaurantId, outletId: created.outletId ?? null, resourceType: 'MENU_ITEM_PRICE', resourceId: created.id, metadata: { menuItemId: created.menuItemId, price: created.price } }); res.status(201).json(createMutationResponse(created, 'Menu item price created')); } catch (error) { next(error); } },
    updatePrice: async (req: Request, res: Response, next: NextFunction) => { try { const before = await useCases.getPrice(req.params['id']); const updated = await useCases.updatePrice(req.params['id'], req.body); if (!updated) throw new AppError('NOT_FOUND', 'Menu item price not found', 404); const item = await useCases.getItem(updated.menuItemId); await recordAudit(req, { action: 'CONFIG_CHANGED', domain: 'MENU', organizationId: req.context?.organizationId ?? item.restaurantId, restaurantId: item.restaurantId, outletId: updated.outletId ?? null, resourceType: 'MENU_ITEM_PRICE', resourceId: updated.id, beforeState: before, afterState: updated }); res.status(200).json(createMutationResponse(updated, 'Menu item price updated')); } catch (error) { next(error); } },

    listTaxCategories: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const data = await useCases.listTaxCategories({
          page: toQueryNumber(req.query['page']) ?? 1,
          pageSize: toQueryNumber(req.query['pageSize']) ?? 20,
          sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined,
          sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined,
          status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
          restaurantId: selectedRestaurantId(req, req.query['restaurantId']),
        });
        res.status(200).json(createListResponse(data.data, data.pagination));
      } catch (error) {
        next(error);
      }
    },
    createTaxCategory: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createTaxCategory(req.body); await recordAudit(req, { action: 'CREATE', domain: 'MENU', organizationId: req.context?.organizationId ?? created.restaurantId, restaurantId: created.restaurantId, resourceType: 'TAX_CATEGORY', resourceId: created.id, metadata: { code: created.code, name: created.name } }); res.status(201).json(createMutationResponse(created, 'Tax category created')); } catch (error) { next(error); } },
    updateTaxCategory: async (req: Request, res: Response, next: NextFunction) => { try { const before = await useCases.getTaxCategory(req.params['id']); const updated = await useCases.updateTaxCategory(req.params['id'], req.body); await recordAudit(req, { action: 'UPDATE', domain: 'MENU', organizationId: req.context?.organizationId ?? updated?.restaurantId ?? before.restaurantId, restaurantId: updated?.restaurantId ?? before.restaurantId, resourceType: 'TAX_CATEGORY', resourceId: updated?.id ?? req.params['id'], beforeState: before, afterState: updated }); res.status(200).json(createMutationResponse(updated, 'Tax category updated')); } catch (error) { next(error); } },

    listModifierGroups: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const data = await useCases.listModifierGroups({
          page: toQueryNumber(req.query['page']) ?? 1,
          pageSize: toQueryNumber(req.query['pageSize']) ?? 20,
          sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined,
          sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined,
          status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
          restaurantId: selectedRestaurantId(req, req.query['restaurantId']),
        });
        res.status(200).json(createListResponse(data.data, data.pagination));
      } catch (error) {
        next(error);
      }
    },
    createModifierGroup: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createModifierGroup(req.body); await recordAudit(req, { action: 'CREATE', domain: 'MENU', organizationId: req.context?.organizationId ?? created.restaurantId, restaurantId: created.restaurantId, resourceType: 'MODIFIER_GROUP', resourceId: created.id, metadata: { code: created.code, name: created.name } }); res.status(201).json(createMutationResponse(created, 'Modifier group created')); } catch (error) { next(error); } },
    updateModifierGroup: async (req: Request, res: Response, next: NextFunction) => { try { const before = await useCases.getModifierGroup(req.params['id']); const updated = await useCases.updateModifierGroup(req.params['id'], req.body); await recordAudit(req, { action: 'UPDATE', domain: 'MENU', organizationId: req.context?.organizationId ?? updated?.restaurantId ?? before.restaurantId, restaurantId: updated?.restaurantId ?? before.restaurantId, resourceType: 'MODIFIER_GROUP', resourceId: updated?.id ?? req.params['id'], beforeState: before, afterState: updated }); res.status(200).json(createMutationResponse(updated, 'Modifier group updated')); } catch (error) { next(error); } },

    listModifiers: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const data = await useCases.listModifiers({
          page: toQueryNumber(req.query['page']) ?? 1,
          pageSize: toQueryNumber(req.query['pageSize']) ?? 20,
          sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined,
          sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined,
          status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
          modifierGroupId: typeof req.query['modifierGroupId'] === 'string' ? req.query['modifierGroupId'] : undefined,
          restaurantId: selectedRestaurantId(req, undefined),
        });
        res.status(200).json(createListResponse(data.data, data.pagination));
      } catch (error) {
        next(error);
      }
    },
    createModifier: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createModifier(req.body); await recordAudit(req, { action: 'CREATE', domain: 'MENU', organizationId: req.context?.organizationId ?? '00000000-0000-0000-0000-000000000000', restaurantId: (await useCases.getModifierGroup(created.modifierGroupId)).restaurantId, resourceType: 'MODIFIER', resourceId: created.id, metadata: { code: created.code, name: created.name } }); res.status(201).json(createMutationResponse(created, 'Modifier created')); } catch (error) { next(error); } },
    updateModifier: async (req: Request, res: Response, next: NextFunction) => { try { const before = await useCases.getModifier(req.params['id']); const updated = await useCases.updateModifier(req.params['id'], req.body); const group = await useCases.getModifierGroup(updated?.modifierGroupId ?? before.modifierGroupId); await recordAudit(req, { action: 'UPDATE', domain: 'MENU', organizationId: req.context?.organizationId ?? group.restaurantId, restaurantId: group.restaurantId, resourceType: 'MODIFIER', resourceId: updated?.id ?? req.params['id'], beforeState: before, afterState: updated }); res.status(200).json(createMutationResponse(updated, 'Modifier updated')); } catch (error) { next(error); } },

    listItemModifierGroups: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.listItemModifierGroups(req.params['id']))); } catch (error) { next(error); } },
    attachModifierGroup: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.attachModifierGroup({ ...req.body, menuItemId: req.params['id'] }); const item = await useCases.getItem(req.params['id']); await recordAudit(req, { action: 'CONFIG_CHANGED', domain: 'MENU', organizationId: req.context?.organizationId ?? item.restaurantId, restaurantId: item.restaurantId, resourceType: 'MENU_ITEM_MODIFIER_GROUP', resourceId: created.menuItemId, afterState: created, metadata: { modifierGroupId: created.modifierGroupId } }); res.status(201).json(createMutationResponse(created, 'Modifier group attached')); } catch (error) { next(error); } },
    detachModifierGroup: async (req: Request, res: Response, next: NextFunction) => { try { const item = await useCases.getItem(req.params['id']); await useCases.detachModifierGroup(req.params['id'], req.params['modifierGroupId']); await recordAudit(req, { action: 'CONFIG_CHANGED', domain: 'MENU', organizationId: req.context?.organizationId ?? item.restaurantId, restaurantId: item.restaurantId, resourceType: 'MENU_ITEM_MODIFIER_GROUP', resourceId: req.params['id'], metadata: { modifierGroupId: req.params['modifierGroupId'] } }); res.status(200).json(createMutationResponse({ ok: true }, 'Modifier group detached')); } catch (error) { next(error); } },

    listAvailability: async (req: Request, res: Response, next: NextFunction) => { try { const requestedOutletId = typeof req.query['outletId'] === 'string' ? req.query['outletId'] : undefined; if (req.context?.outletId && requestedOutletId && requestedOutletId !== req.context.outletId) throw new AppError('FORBIDDEN', 'Outlet users can only view assignments for their selected outlet.', 403); const data = await useCases.listAvailability({ page: toQueryNumber(req.query['page']) ?? 1, pageSize: toQueryNumber(req.query['pageSize']) ?? 20, sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined, sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined, menuItemId: req.params['id'], outletId: req.context?.outletId ?? requestedOutletId }); res.status(200).json(createListResponse(data.data, data.pagination)); } catch (error) { next(error); } },
    upsertAvailability: async (req: Request, res: Response, next: NextFunction) => { try { if (req.context?.outletId && req.body.outletId !== req.context.outletId) throw new AppError('FORBIDDEN', 'Outlet users can only assign items to their selected outlet.', 403); const before = await useCases.getAvailability(req.params['id'], typeof req.body.outletId === 'string' ? req.body.outletId : null); const updated = await useCases.upsertAvailability({ ...req.body, menuItemId: req.params['id'] }); const item = await useCases.getItem(req.params['id']); await recordAudit(req, { action: 'CONFIG_CHANGED', domain: 'MENU', organizationId: req.context?.organizationId ?? item.restaurantId, restaurantId: item.restaurantId, outletId: updated.outletId ?? null, resourceType: 'MENU_ITEM_AVAILABILITY', resourceId: updated.id, beforeState: before, afterState: updated }); res.status(200).json(createMutationResponse(updated, 'Menu item availability updated')); } catch (error) { next(error); } },
    bulkAssignAvailability: async (req: Request, res: Response, next: NextFunction) => { try { if (req.context?.outletId && (req.body.outletIds.length !== 1 || req.body.outletIds[0] !== req.context.outletId)) throw new AppError('FORBIDDEN', 'Outlet users can only assign items to their selected outlet.', 403); const item = await useCases.getItem(req.params['id']); const updated = await useCases.bulkAssignAvailability(req.params['id'], req.body.outletIds, req.body); for (const assignment of updated) await recordAudit(req, { action: 'CONFIG_CHANGED', domain: 'MENU', organizationId: req.context?.organizationId ?? item.restaurantId, restaurantId: item.restaurantId, outletId: assignment.outletId ?? null, resourceType: 'MENU_ITEM_AVAILABILITY', resourceId: assignment.id, afterState: assignment }); res.status(200).json(createMutationResponse({ assignments: updated }, 'Menu item assignments updated')); } catch (error) { next(error); } },
    removeAvailability: async (req: Request, res: Response, next: NextFunction) => { try { if (req.context?.outletId && req.params['outletId'] !== req.context.outletId) throw new AppError('FORBIDDEN', 'Outlet users can only remove assignments for their selected outlet.', 403); const item = await useCases.getItem(req.params['id']); const before = await useCases.getAvailability(item.id, req.params['outletId']); await useCases.removeAvailability(item.id, req.params['outletId']); await recordAudit(req, { action: 'DELETE', domain: 'MENU', organizationId: req.context?.organizationId ?? item.restaurantId, restaurantId: item.restaurantId, outletId: req.params['outletId'], resourceType: 'MENU_ITEM_AVAILABILITY', resourceId: before?.id ?? item.id, beforeState: before }); res.status(200).json(createMutationResponse({ ok: true }, 'Menu item assignment removed')); } catch (error) { next(error); } },
    getPricingMode: async (req: Request, res: Response, next: NextFunction) => { try { const restaurantId = selectedRestaurantId(req, req.query['restaurantId']); res.status(200).json(createSingleResponse({ restaurantId, pricingMode: await useCases.getPricingMode(restaurantId) })); } catch (error) { next(error); } },
    setPricingMode: async (req: Request, res: Response, next: NextFunction) => { try { const restaurantId = selectedRestaurantId(req, req.body.restaurantId); const pricingMode = await useCases.setPricingMode(restaurantId, req.body.pricingMode); await recordAudit(req, { action: 'CONFIG_CHANGED', domain: 'MENU', organizationId: req.context?.organizationId ?? restaurantId, restaurantId, resourceType: 'RESTAURANT_CATALOG_PRICING', resourceId: restaurantId, afterState: { restaurantId, pricingMode } }); res.status(200).json(createMutationResponse({ restaurantId, pricingMode }, 'Catalog pricing mode updated')); } catch (error) { next(error); } },
  };
}
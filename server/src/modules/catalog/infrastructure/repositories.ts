import { Op } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { MenuRepository, MenuCategoryRepository, MenuItemRepository, MenuItemPriceRepository, TaxCategoryRepository, ModifierGroupRepository, ModifierRepository, MenuItemModifierGroupRepository, MenuItemAvailabilityRepository, MenuItemVariantRepository, RestaurantCatalogPricingRepository } from '../domain/repositories';
import { CatalogPricingMode, Menu, MenuCategory, MenuItem, MenuItemAvailability, MenuItemAvailabilityUpdateInput, MenuItemCreateInput, MenuItemModifierGroup, MenuItemModifierGroupCreateInput, MenuItemPrice, MenuItemPriceCreateInput, MenuItemPriceUpdateInput, MenuItemUpdateInput, MenuCategoryCreateInput, MenuCategoryUpdateInput, MenuCreateInput, MenuUpdateInput, Modifier, ModifierCreateInput, ModifierGroup, ModifierGroupCreateInput, ModifierGroupUpdateInput, ModifierUpdateInput, PagedResult, PaginationQuery, TaxCategory, TaxCategoryCreateInput, TaxCategoryUpdateInput, UUID, MenuItemVariant } from '../domain/entities';
import { MenuModel, MenuCategoryModel, MenuItemModel, MenuItemAvailabilityModel, MenuItemModifierGroupModel, MenuItemPriceModel, MenuItemVariantModel, ModifierGroupModel, ModifierModel, TaxCategoryModel, RestaurantCatalogPricingModel } from './models';
import { mapMenu, mapMenuCategory, mapMenuItem, mapMenuItemAvailability, mapMenuItemModifierGroup, mapMenuItemPrice, mapMenuItemVariant, mapModifier, mapModifierGroup, mapTaxCategory } from './mappers';

function buildPagination(page = 1, pageSize = 20, total = 0): PagedResult<never>['pagination'] {
  const safePageSize = Math.max(1, Math.min(100, pageSize));
  const safePage = Math.max(1, page);
  return { page: safePage, pageSize: safePageSize, total, totalPages: Math.max(1, Math.ceil(total / safePageSize)) };
}

function mapConflict(error: unknown): never {
  if (error instanceof Error && /unique/i.test(error.message)) {
    throw new AppError('RESOURCE_CONFLICT', 'A record with the same scoped code already exists.', 409, {}, error);
  }
  throw error;
}

function resolveSortField(sortBy: string | undefined, allowed: string[], fallback: string): string {
  return sortBy && allowed.includes(sortBy) ? sortBy : fallback;
}

function buildWhere(query: PaginationQuery): Record<string, unknown> {
  const where: Record<string, unknown> = {};
  if (query.restaurantId) where.restaurantId = query.restaurantId;
  if (query.outletId) where.outletId = query.outletId;
  if (query.menuId) where.menuId = query.menuId;
  if (query.categoryId) where.categoryId = query.categoryId;
  if (query.menuItemId) where.menuItemId = query.menuItemId;
  if (query.menuItemIds?.length) where.menuItemId = { [Op.in]: query.menuItemIds };
  if (query.variantId) where.variantId = query.variantId;
  if (query.taxCategoryId) where.taxCategoryId = query.taxCategoryId;
  if (query.modifierGroupId) where.modifierGroupId = query.modifierGroupId;
  if (query.status) where.status = query.status;
  if (typeof query.itemType === 'string') where.itemType = query.itemType;
  if (typeof query.isAvailable === 'boolean') where.isAvailable = query.isAvailable;
  return where;
}

async function createOrUpdateModel<TModel extends { findByPk: (id: UUID) => Promise<any>; create: (input: any) => Promise<any> }>(model: TModel, id: UUID | null, values: Record<string, unknown>, mapper: (value: any) => any): Promise<any> {
  if (id) {
    const existing = await model.findByPk(id);
    if (!existing) return null;
    await existing.update(values);
    return mapper(existing);
  }
  try {
    const created = await model.create(values as never);
    return mapper(created);
  } catch (error) {
    mapConflict(error);
  }
}

export class SequelizeMenuRepository implements MenuRepository {
  async findById(id: UUID): Promise<Menu | null> {
    const model = await MenuModel.findByPk(id);
    return model ? mapMenu(model) : null;
  }
  async findByCode(restaurantId: UUID, code: string): Promise<Menu | null> {
    const model = await MenuModel.findOne({ where: { restaurantId, code } });
    return model ? mapMenu(model) : null;
  }
  async findDefaultByRestaurant(restaurantId: UUID): Promise<Menu | null> {
    const model = await MenuModel.findOne({ where: { restaurantId, isDefault: true } });
    return model ? mapMenu(model) : null;
  }
  async list(query: PaginationQuery): Promise<PagedResult<Menu>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where = buildWhere(query);
    const { rows, count } = await MenuModel.findAndCountAll({ where, limit: pageSize, offset: (page - 1) * pageSize, order: [[resolveSortField(query.sortBy, ['createdAt', 'updatedAt', 'name', 'code', 'status', 'displayOrder'], 'displayOrder'), query.sortOrder ?? 'asc']] });
    return { data: rows.map(mapMenu), pagination: buildPagination(page, pageSize, count) } as any;
  }
  async create(input: MenuCreateInput): Promise<Menu> {
    try {
      const model = await MenuModel.create({ restaurantId: input.restaurantId, name: input.name, code: input.code, description: input.description ?? null, status: input.status ?? 'DRAFT', isDefault: input.isDefault ?? false, displayOrder: input.displayOrder ?? 0, validFrom: input.validFrom ?? null, validTo: input.validTo ?? null } as never);
      return mapMenu(model);
    } catch (error) {
      mapConflict(error);
    }
  }
  async update(id: UUID, input: MenuUpdateInput): Promise<Menu | null> {
    const model = await MenuModel.findByPk(id);
    if (!model) return null;
    try { await model.update({ ...input }); return mapMenu(model); } catch (error) { mapConflict(error); }
  }
}

export class SequelizeMenuCategoryRepository implements MenuCategoryRepository { /* similar */
  async findById(id: UUID): Promise<MenuCategory | null> { const model = await MenuCategoryModel.findByPk(id); return model ? mapMenuCategory(model) : null; }
  async findByCode(menuId: UUID, code: string): Promise<MenuCategory | null> { const model = await MenuCategoryModel.findOne({ where: { menuId, code } }); return model ? mapMenuCategory(model) : null; }
  async list(query: PaginationQuery): Promise<PagedResult<MenuCategory>> { const page = query.page ?? 1; const pageSize = query.pageSize ?? 20; const where = { ...buildWhere(query), ...(query.search?.trim() ? { [Op.or]: [{ name: { [Op.iLike]: `%${query.search.trim()}%` } }, { code: { [Op.iLike]: `%${query.search.trim()}%` } }, { description: { [Op.iLike]: `%${query.search.trim()}%` } }] } : {}) }; const { rows, count } = await MenuCategoryModel.findAndCountAll({ where, limit: pageSize, offset: (page - 1) * pageSize, order: [[resolveSortField(query.sortBy, ['createdAt','updatedAt','name','code','displayOrder','status'], 'displayOrder'), query.sortOrder ?? 'asc']] }); return { data: rows.map(mapMenuCategory), pagination: buildPagination(page, pageSize, count) } as any; }
  async create(input: MenuCategoryCreateInput): Promise<MenuCategory> { try { const model = await MenuCategoryModel.create({ restaurantId: input.restaurantId, menuId: input.menuId, parentCategoryId: input.parentCategoryId ?? null, name: input.name, code: input.code, description: input.description ?? null, imageUrl: input.imageUrl ?? null, displayOrder: input.displayOrder ?? 0, status: input.status ?? 'DRAFT' } as never); return mapMenuCategory(model); } catch (error) { mapConflict(error); } }
  async update(id: UUID, input: MenuCategoryUpdateInput): Promise<MenuCategory | null> { const model = await MenuCategoryModel.findByPk(id); if (!model) return null; try { await model.update({ ...input }); return mapMenuCategory(model); } catch (error) { mapConflict(error); } }
}

export class SequelizeMenuItemRepository implements MenuItemRepository {
  async findById(id: UUID): Promise<MenuItem | null> { const model = await MenuItemModel.findByPk(id); return model ? mapMenuItem(model) : null; }
  async findBySku(restaurantId: UUID, sku: string): Promise<MenuItem | null> { const model = await MenuItemModel.findOne({ where: { restaurantId, sku } }); return model ? mapMenuItem(model) : null; }
  async list(query: PaginationQuery): Promise<PagedResult<MenuItem>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where = buildWhere(query);
    if (query.availableAtOutletId) {
      const assigned = await MenuItemAvailabilityModel.findAll({
        attributes: ['menuItemId'],
        where: {
          outletId: query.availableAtOutletId,
          isAvailable: true,
          [Op.and]: [
            { [Op.or]: [{ availableFrom: null }, { availableFrom: { [Op.lte]: new Date() } }] },
            { [Op.or]: [{ availableTo: null }, { availableTo: { [Op.gte]: new Date() } }] },
          ],
        },
      });
      where['id'] = { [Op.in]: assigned.map((entry) => entry.menuItemId) };
    }
    const search = query.search?.trim();
    const searchWhere = search ? {
      [Op.or]: [
        { name: { [Op.iLike]: `%${search}%` } },
        { sku: { [Op.iLike]: `%${search}%` } },
        { description: { [Op.iLike]: `%${search}%` } },
      ],
    } : {};
    const { rows, count } = await MenuItemModel.findAndCountAll({
      where: { ...where, ...searchWhere },
      limit: pageSize,
      offset: (page - 1) * pageSize,
      order: [[resolveSortField(query.sortBy, ['createdAt','updatedAt','name','sku','displayOrder','status'], 'displayOrder'), query.sortOrder ?? 'asc']],
    });
    return { data: rows.map(mapMenuItem), pagination: buildPagination(page, pageSize, count) } as any;
  }
  async create(input: MenuItemCreateInput): Promise<MenuItem> { try { const model = await MenuItemModel.create({ restaurantId: input.restaurantId, menuId: input.menuId, categoryId: input.categoryId, sku: input.sku, name: input.name, shortName: input.shortName ?? null, description: input.description ?? null, imageUrl: input.imageUrl ?? null, status: input.status ?? 'DRAFT', itemType: input.itemType, isVegetarian: input.isVegetarian ?? false, isVegan: input.isVegan ?? false, isAvailable: input.isAvailable ?? true, displayOrder: input.displayOrder ?? 0, preparationTimeMinutes: input.preparationTimeMinutes ?? null, calorieInfo: input.calorieInfo ?? null, taxCategoryId: input.taxCategoryId ?? null } as never); return mapMenuItem(model); } catch (error) { mapConflict(error); } }
  async update(id: UUID, input: MenuItemUpdateInput): Promise<MenuItem | null> { const model = await MenuItemModel.findByPk(id); if (!model) return null; try { await model.update({ ...input }); return mapMenuItem(model); } catch (error) { mapConflict(error); } }
}

export class SequelizeMenuItemVariantRepository implements MenuItemVariantRepository {
  async findById(id: UUID): Promise<MenuItemVariant | null> {
    const model = await MenuItemVariantModel.findByPk(id);
    return model ? mapMenuItemVariant(model) : null;
  }

  async listByMenuItem(menuItemId: UUID): Promise<MenuItemVariant[]> {
    const models = await MenuItemVariantModel.findAll({ where: { menuItemId }, order: [['displayOrder', 'ASC'], ['name', 'ASC']] });
    return models.map(mapMenuItemVariant);
  }

  async create(input: Omit<MenuItemVariant, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>): Promise<MenuItemVariant> {
    try {
      const model = await MenuItemVariantModel.create({ ...input } as never);
      return mapMenuItemVariant(model);
    } catch (error) {
      mapConflict(error);
    }
  }

  async update(id: UUID, input: Partial<Pick<MenuItemVariant, 'name' | 'sku' | 'status' | 'displayOrder'>>): Promise<MenuItemVariant | null> {
    const model = await MenuItemVariantModel.findByPk(id);
    if (!model) return null;
    try {
      await model.update(input);
      return mapMenuItemVariant(model);
    } catch (error) {
      mapConflict(error);
    }
  }
}

export class SequelizeRestaurantCatalogPricingRepository implements RestaurantCatalogPricingRepository {
  async findByRestaurant(restaurantId: UUID): Promise<CatalogPricingMode> {
    const model = await RestaurantCatalogPricingModel.findByPk(restaurantId);
    return model?.pricingMode ?? 'COMMON_WITH_OVERRIDES';
  }

  async setForRestaurant(restaurantId: UUID, pricingMode: CatalogPricingMode): Promise<CatalogPricingMode> {
    const [model] = await RestaurantCatalogPricingModel.upsert({ restaurantId, pricingMode } as never);
    return model.pricingMode;
  }
}

export class SequelizeMenuItemPriceRepository implements MenuItemPriceRepository {
  async findById(id: UUID): Promise<MenuItemPrice | null> { const model = await MenuItemPriceModel.findByPk(id); return model ? mapMenuItemPrice(model) : null; }
  async list(query: PaginationQuery): Promise<PagedResult<MenuItemPrice>> { const page = query.page ?? 1; const pageSize = query.pageSize ?? 20; const where = buildWhere({ ...query, restaurantId: undefined }); const { rows, count } = await MenuItemPriceModel.findAndCountAll({ where, include: [{ model: MenuItemModel, as: 'menuItem', required: true, attributes: [], where: { restaurantId: query.restaurantId ?? null } }], distinct: true, limit: pageSize, offset: (page - 1) * pageSize, order: [[resolveSortField(query.sortBy, ['createdAt','updatedAt','price','effectiveFrom','effectiveTo'], 'createdAt'), query.sortOrder ?? 'desc']] }); return { data: rows.map(mapMenuItemPrice), pagination: buildPagination(page, pageSize, count) } as any; }
  async create(input: MenuItemPriceCreateInput): Promise<MenuItemPrice> { try { const model = await MenuItemPriceModel.create({ menuItemId: input.menuItemId, variantId: input.variantId ?? null, outletId: input.outletId ?? null, price: input.price, compareAtPrice: input.compareAtPrice ?? null, currency: input.currency, effectiveFrom: input.effectiveFrom ?? null, effectiveTo: input.effectiveTo ?? null, isDefault: input.isDefault ?? true, status: input.status ?? 'DRAFT' } as never); return mapMenuItemPrice(model); } catch (error) { mapConflict(error); } }
  async update(id: UUID, input: MenuItemPriceUpdateInput): Promise<MenuItemPrice | null> { const model = await MenuItemPriceModel.findByPk(id); if (!model) return null; try { await model.update({ ...input }); return mapMenuItemPrice(model); } catch (error) { mapConflict(error); } }
}

export class SequelizeTaxCategoryRepository implements TaxCategoryRepository {
  async findById(id: UUID): Promise<TaxCategory | null> { const model = await TaxCategoryModel.findByPk(id); return model ? mapTaxCategory(model) : null; }
  async findByCode(restaurantId: UUID, code: string): Promise<TaxCategory | null> { const model = await TaxCategoryModel.findOne({ where: { restaurantId, code } }); return model ? mapTaxCategory(model) : null; }
  async list(query: PaginationQuery): Promise<PagedResult<TaxCategory>> { const page = query.page ?? 1; const pageSize = query.pageSize ?? 20; const where = buildWhere(query); const { rows, count } = await TaxCategoryModel.findAndCountAll({ where, limit: pageSize, offset: (page - 1) * pageSize, order: [[resolveSortField(query.sortBy, ['createdAt','updatedAt','name','code','rate','status'], 'createdAt'), query.sortOrder ?? 'desc']] }); return { data: rows.map(mapTaxCategory), pagination: buildPagination(page, pageSize, count) } as any; }
  async create(input: TaxCategoryCreateInput): Promise<TaxCategory> { try { const model = await TaxCategoryModel.create({ restaurantId: input.restaurantId, name: input.name, code: input.code, description: input.description ?? null, rate: input.rate, isInclusive: input.isInclusive ?? false, status: input.status ?? 'ACTIVE' } as never); return mapTaxCategory(model); } catch (error) { mapConflict(error); } }
  async update(id: UUID, input: TaxCategoryUpdateInput): Promise<TaxCategory | null> { const model = await TaxCategoryModel.findByPk(id); if (!model) return null; try { await model.update({ ...input }); return mapTaxCategory(model); } catch (error) { mapConflict(error); } }
}

export class SequelizeModifierGroupRepository implements ModifierGroupRepository {
  async findById(id: UUID): Promise<ModifierGroup | null> { const model = await ModifierGroupModel.findByPk(id); return model ? mapModifierGroup(model) : null; }
  async findByCode(restaurantId: UUID, code: string): Promise<ModifierGroup | null> { const model = await ModifierGroupModel.findOne({ where: { restaurantId, code } }); return model ? mapModifierGroup(model) : null; }
  async list(query: PaginationQuery): Promise<PagedResult<ModifierGroup>> { const page = query.page ?? 1; const pageSize = query.pageSize ?? 20; const where = buildWhere(query); const { rows, count } = await ModifierGroupModel.findAndCountAll({ where, limit: pageSize, offset: (page - 1) * pageSize, order: [[resolveSortField(query.sortBy, ['createdAt','updatedAt','name','code','displayOrder','status'], 'displayOrder'), query.sortOrder ?? 'asc']] }); return { data: rows.map(mapModifierGroup), pagination: buildPagination(page, pageSize, count) } as any; }
  async create(input: ModifierGroupCreateInput): Promise<ModifierGroup> { try { const model = await ModifierGroupModel.create({ restaurantId: input.restaurantId, name: input.name, code: input.code, description: input.description ?? null, selectionType: input.selectionType, minSelections: input.minSelections ?? 0, maxSelections: input.maxSelections ?? 1, isRequired: input.isRequired ?? false, displayOrder: input.displayOrder ?? 0, status: input.status ?? 'ACTIVE' } as never); return mapModifierGroup(model); } catch (error) { mapConflict(error); } }
  async update(id: UUID, input: ModifierGroupUpdateInput): Promise<ModifierGroup | null> { const model = await ModifierGroupModel.findByPk(id); if (!model) return null; try { await model.update({ ...input }); return mapModifierGroup(model); } catch (error) { mapConflict(error); } }
}

export class SequelizeModifierRepository implements ModifierRepository {
  async findById(id: UUID): Promise<Modifier | null> { const model = await ModifierModel.findByPk(id); return model ? mapModifier(model) : null; }
  async findByCode(modifierGroupId: UUID, code: string): Promise<Modifier | null> { const model = await ModifierModel.findOne({ where: { modifierGroupId, code } }); return model ? mapModifier(model) : null; }
  async list(query: PaginationQuery): Promise<PagedResult<Modifier>> { const page = query.page ?? 1; const pageSize = query.pageSize ?? 20; const where = buildWhere({ ...query, restaurantId: undefined }); const { rows, count } = await ModifierModel.findAndCountAll({ where, include: [{ model: ModifierGroupModel, as: 'modifierGroup', required: true, attributes: [], where: { restaurantId: query.restaurantId ?? null } }], distinct: true, limit: pageSize, offset: (page - 1) * pageSize, order: [[resolveSortField(query.sortBy, ['createdAt','updatedAt','name','code','displayOrder','status'], 'displayOrder'), query.sortOrder ?? 'asc']] }); return { data: rows.map(mapModifier), pagination: buildPagination(page, pageSize, count) } as any; }
  async create(input: ModifierCreateInput): Promise<Modifier> { try { const model = await ModifierModel.create({ modifierGroupId: input.modifierGroupId, name: input.name, code: input.code, description: input.description ?? null, priceAdjustment: input.priceAdjustment, displayOrder: input.displayOrder ?? 0, status: input.status ?? 'ACTIVE' } as never); return mapModifier(model); } catch (error) { mapConflict(error); } }
  async update(id: UUID, input: ModifierUpdateInput): Promise<Modifier | null> { const model = await ModifierModel.findByPk(id); if (!model) return null; try { await model.update({ ...input }); return mapModifier(model); } catch (error) { mapConflict(error); } }
}

export class SequelizeMenuItemModifierGroupRepository implements MenuItemModifierGroupRepository {
  async listByMenuItem(menuItemId: UUID): Promise<MenuItemModifierGroup[]> { const rows = await MenuItemModifierGroupModel.findAll({ where: { menuItemId } }); return rows.map(mapMenuItemModifierGroup); }
  async attach(input: MenuItemModifierGroupCreateInput): Promise<MenuItemModifierGroup> { try { const model = await MenuItemModifierGroupModel.create({ menuItemId: input.menuItemId, modifierGroupId: input.modifierGroupId, displayOrder: input.displayOrder ?? 0 } as never); return mapMenuItemModifierGroup(model); } catch (error) { mapConflict(error); } }
  async detach(menuItemId: UUID, modifierGroupId: UUID): Promise<void> { await MenuItemModifierGroupModel.destroy({ where: { menuItemId, modifierGroupId } }); }
}

export class SequelizeMenuItemAvailabilityRepository implements MenuItemAvailabilityRepository {
  async findByMenuItemAndOutlet(menuItemId: UUID, outletId?: UUID | null): Promise<MenuItemAvailability | null> { const model = await MenuItemAvailabilityModel.findOne({ where: { menuItemId, outletId: outletId ?? null } }); return model ? mapMenuItemAvailability(model) : null; }
  async list(query: PaginationQuery): Promise<PagedResult<MenuItemAvailability>> { const page = query.page ?? 1; const pageSize = query.pageSize ?? 20; const where = buildWhere(query); const { rows, count } = await MenuItemAvailabilityModel.findAndCountAll({ where, limit: pageSize, offset: (page - 1) * pageSize, order: [[resolveSortField(query.sortBy, ['createdAt','updatedAt','availableFrom','availableTo'], 'createdAt'), query.sortOrder ?? 'desc']] }); return { data: rows.map(mapMenuItemAvailability), pagination: buildPagination(page, pageSize, count) } as any; }
  async upsert(input: MenuItemAvailabilityUpdateInput): Promise<MenuItemAvailability> {
    const existing = await MenuItemAvailabilityModel.findOne({
      where: { menuItemId: input.menuItemId, outletId: input.outletId ?? null },
      paranoid: false,
    });
    if (existing) {
      await existing.restore();
      await existing.update({ ...input, deletedAt: null });
      return mapMenuItemAvailability(existing);
    }
    try {
      const model = await MenuItemAvailabilityModel.create({ menuItemId: input.menuItemId, outletId: input.outletId ?? null, isAvailable: input.isAvailable, reason: input.reason ?? null, availableFrom: input.availableFrom ?? null, availableTo: input.availableTo ?? null } as never);
      return mapMenuItemAvailability(model);
    } catch (error) {
      mapConflict(error);
    }
  }

  async upsertMany(inputs: MenuItemAvailabilityUpdateInput[]): Promise<MenuItemAvailability[]> {
    const sequelize = MenuItemAvailabilityModel.sequelize;
    if (!sequelize) throw new AppError('DATABASE_ERROR', 'Catalog availability database is unavailable.', 503);
    return sequelize.transaction(async (transaction) => {
      const results: MenuItemAvailability[] = [];
      for (const input of inputs) {
        const existing = await MenuItemAvailabilityModel.findOne({
          where: { menuItemId: input.menuItemId, outletId: input.outletId ?? null },
          paranoid: false,
          transaction,
        });
        if (existing) {
          if (existing.deletedAt) await existing.restore({ transaction });
          await existing.update({ ...input, deletedAt: null }, { transaction });
          results.push(mapMenuItemAvailability(existing));
        } else {
          const created = await MenuItemAvailabilityModel.create({
            menuItemId: input.menuItemId,
            outletId: input.outletId ?? null,
            isAvailable: input.isAvailable,
            reason: input.reason ?? null,
            availableFrom: input.availableFrom ?? null,
            availableTo: input.availableTo ?? null,
          } as never, { transaction });
          results.push(mapMenuItemAvailability(created));
        }
      }
      return results;
    });
  }

  async remove(menuItemId: UUID, outletId: UUID): Promise<void> {
    await MenuItemAvailabilityModel.destroy({ where: { menuItemId, outletId } });
  }
}
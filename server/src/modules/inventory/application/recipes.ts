import { CreationAttributes, Op, Sequelize, Transaction } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { MenuItemAvailabilityModel, MenuItemModel } from '../../catalog/infrastructure/models';
import { AuditService } from '../../audit/application/audit-service';
import { InventoryItemModel, InventoryUnitModel } from '../infrastructure/models';
import { InventoryRecipeComponentModel, InventoryRecipeModel } from '../infrastructure/recipe-models';
import {
  ConsumptionLine,
  ConsumptionPreview,
  RecipeActor,
  RecipeComponentInput,
  RecipeComponentView,
  RecipeInput,
  RecipeListQuery,
  RecipeSummary,
  RecipeUnit,
  RecipeView,
} from '../domain/recipes';

const SCALE = 1_000_000n;
const DECIMAL_PATTERN = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?$/;

function validationError(message: string, details: Record<string, string[]> = {}): never {
  throw new AppError('VALIDATION_ERROR', message, 400, details);
}

function decimalCoefficient(value: string, field: string, allowZero: boolean): bigint {
  if (!DECIMAL_PATTERN.test(value)) return validationError(`${field} must be a decimal with at most six fractional digits.`, { [field]: ['Enter a valid decimal value.'] });
  const [whole, fraction = ''] = value.split('.');
  const result = BigInt(whole) * SCALE + BigInt(fraction.padEnd(6, '0'));
  if (result < 0n || (!allowZero && result === 0n)) return validationError(`${field} must be ${allowZero ? 'non-negative' : 'greater than zero'}.`, { [field]: ['Enter a valid positive value.'] });
  return result;
}

function coefficientDecimal(value: bigint): string {
  const whole = value / SCALE;
  const fraction = `${value % SCALE}`.padStart(6, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : `${whole}`;
}

export class RecipeConsumptionService {
  calculate(
    recipe: RecipeView,
    soldQuantity: string,
  ): ConsumptionPreview {
    const sold = decimalCoefficient(soldQuantity, 'quantity', false);
    const yieldQuantity = decimalCoefficient(recipe.yieldQuantity, 'yieldQuantity', false);
    const lines: ConsumptionLine[] = recipe.components.map((component) => {
      const amount = decimalCoefficient(component.quantity, 'component.quantity', false);
      const waste = decimalCoefficient(component.wastePercent, 'component.wastePercent', true);
      const wasteMultiplier = 100n * SCALE + waste;
      const numerator = amount * sold * wasteMultiplier;
      const denominator = yieldQuantity * 100n * SCALE;
      const required = numerator / denominator;
      const basePerYield = decimalCoefficient(component.convertedBaseQuantity, 'component.convertedBaseQuantity', false);
      const requiredBase = (basePerYield * sold * wasteMultiplier) / (yieldQuantity * 100n * SCALE);
      return {
        inventoryItemId: component.inventoryItemId,
        itemName: component.itemName,
        sku: component.sku,
        requiredQuantity: coefficientDecimal(required),
        unit: component.unit,
        requiredBaseQuantity: coefficientDecimal(requiredBase),
        baseUnit: component.baseUnit,
        wastePercent: component.wastePercent,
      };
    });
    return {
      recipeId: recipe.id,
      menuItemId: recipe.menuItemId,
      menuItemName: recipe.menuItemName,
      outletId: recipe.outletId,
      soldQuantity,
      yieldQuantity: coefficientDecimal(decimalCoefficient(recipe.yieldQuantity, 'yieldQuantity', false)),
      yieldUnit: recipe.yieldUnit,
      lines,
      theoreticalOnly: true,
      stockMutated: false,
    };
  }
}

export async function buildRecipeView(recipe: InventoryRecipeModel, transaction?: Transaction): Promise<RecipeView> {
  const menuItem = await MenuItemModel.findByPk(recipe.menuItemId, { transaction });
  if (!menuItem) throw new AppError('DATABASE_ERROR', 'Recipe menu item could not be loaded.', 500);
  const componentRows = await InventoryRecipeComponentModel.findAll({
    where: { recipeId: recipe.id },
    order: [['createdAt', 'ASC'], ['id', 'ASC']],
    transaction,
  });
  const itemIds = [...new Set(componentRows.map((component) => component.inventoryItemId))];
  const items = await InventoryItemModel.findAll({ where: { id: { [Op.in]: itemIds } }, transaction });
  const itemsById = new Map(items.map((item) => [item.id, item]));
  const components: RecipeComponentView[] = componentRows.map((component) => {
    const item = itemsById.get(component.inventoryItemId);
    if (!item) throw new AppError('DATABASE_ERROR', 'Recipe component inventory item could not be loaded.', 500);
    return {
      id: component.id,
      inventoryItemId: item.id,
      itemName: item.name,
      sku: item.sku,
      quantity: coefficientDecimal(decimalCoefficient(component.quantity, 'component.quantity', false)),
      unit: {
        id: component.unitId,
        code: component.unitCode,
        name: component.unitCode,
        symbol: component.unitSymbol,
        unitType: component.unitType,
        baseUnitCode: component.unitBaseUnitCode,
        conversionFactor: coefficientDecimal(decimalCoefficient(component.unitConversionFactor, 'unitConversionFactor', false)),
        precision: 6,
      },
      wastePercent: coefficientDecimal(decimalCoefficient(component.wastePercent, 'component.wastePercent', true)),
      convertedBaseQuantity: coefficientDecimal(decimalCoefficient(component.convertedBaseQuantity, 'convertedBaseQuantity', false)),
      baseUnit: component.baseUnitCode,
      notes: component.notes,
    };
  });
  return {
    id: recipe.id,
    restaurantId: recipe.restaurantId,
    outletId: recipe.outletId,
    menuItemId: recipe.menuItemId,
    menuItemName: menuItem.name,
    name: recipe.name,
    description: recipe.description,
    version: recipe.version,
    status: recipe.status,
    yieldQuantity: recipe.yieldQuantity,
    yieldUnit: { id: recipe.yieldUnitId, code: recipe.yieldUnitCode, name: recipe.yieldUnitCode, symbol: recipe.yieldUnitSymbol, unitType: 'OTHER', baseUnitCode: null, conversionFactor: '1', precision: 6 },
    effectiveFrom: recipe.effectiveFrom,
    effectiveTo: recipe.effectiveTo,
    componentCount: components.length,
    components,
    createdAt: recipe.createdAt,
    updatedAt: recipe.updatedAt,
  };
}

async function unitRoot(unit: InventoryUnitModel, restaurantId: string, transaction: Transaction): Promise<{ code: string; factor: string }> {
  let current = unit;
  let factor = SCALE;
  const visited = new Set<string>();
  for (let index = 0; index < 8; index += 1) {
    if (visited.has(current.code)) return validationError('Inventory unit conversion contains a cycle.', { unitId: ['Unit conversion is not valid.'] });
    visited.add(current.code);
    if (!current.baseUnitCode) return { code: current.code, factor: coefficientDecimal(factor) };
    const currentFactor = decimalCoefficient(current.conversionFactor, 'conversionFactor', false);
    factor = (factor * currentFactor) / SCALE;
    const next = await InventoryUnitModel.findOne({ where: { restaurantId, code: current.baseUnitCode, status: 'ACTIVE' }, transaction });
    if (!next || next.unitType !== unit.unitType) return validationError('Inventory unit conversion target is missing or dimensionally incompatible.', { unitId: ['Choose a compatible active unit.'] });
    current = next;
  }
  return validationError('Inventory unit conversion chain is too long.', { unitId: ['Unit conversion is not valid.'] });
}

async function resolveComponents(
  restaurantId: string,
  outletId: string,
  inputs: RecipeComponentInput[],
  transaction: Transaction,
): Promise<Array<Omit<CreationAttributes<InventoryRecipeComponentModel>, 'recipeId'>>> {
  if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > 100) {
    return validationError('A recipe requires between 1 and 100 components.', { components: ['Provide between 1 and 100 components.'] });
  }
  const result: Array<Omit<CreationAttributes<InventoryRecipeComponentModel>, 'recipeId'>> = [];
  for (const [index, component] of inputs.entries()) {
    const quantity = decimalCoefficient(component.quantity, `components.${index}.quantity`, false);
    const waste = decimalCoefficient(component.wastePercent, `components.${index}.wastePercent`, true);
    if (waste >= 100n * SCALE) return validationError('Waste percent must be less than 100.', { [`components.${index}.wastePercent`]: ['Must be less than 100.'] });
    const item = await InventoryItemModel.findByPk(component.inventoryItemId, { transaction });
    if (!item || item.restaurantId !== restaurantId || item.status !== 'ACTIVE' || (item.outletId && item.outletId !== outletId)) {
      throw new AppError('VALIDATION_ERROR', 'Recipe inventory item must be active and owned by the selected restaurant and outlet.', 400, {
        [`components.${index}.inventoryItemId`]: ['Choose an active inventory item available to this outlet.'],
      });
    }
    const componentUnit = await InventoryUnitModel.findByPk(component.unitId, { transaction });
    const itemUnit = await InventoryUnitModel.findByPk(item.unitId, { transaction });
    if (!componentUnit || !itemUnit || componentUnit.restaurantId !== restaurantId || itemUnit.restaurantId !== restaurantId ||
        componentUnit.status !== 'ACTIVE' || itemUnit.status !== 'ACTIVE' || componentUnit.unitType !== itemUnit.unitType) {
      return validationError('Recipe component unit must be active and compatible with its inventory item base unit.', {
        [`components.${index}.unitId`]: ['Choose a compatible active inventory unit.'],
      });
    }
    const componentRoot = await unitRoot(componentUnit, restaurantId, transaction);
    const itemRoot = await unitRoot(itemUnit, restaurantId, transaction);
    if (componentRoot.code !== itemRoot.code || componentUnit.unitType !== itemUnit.unitType) {
      return validationError('Recipe component unit is not convertible to the inventory item base unit.', {
        [`components.${index}.unitId`]: ['Choose a unit in the same supported dimension and conversion family.'],
      });
    }
    const convertedBaseQuantity = (quantity * decimalCoefficient(componentRoot.factor, 'conversionFactor', false)) / SCALE;
    result.push({
      inventoryItemId: item.id,
      quantity: coefficientDecimal(quantity),
      unitId: componentUnit.id,
      unitCode: componentUnit.code,
      unitSymbol: componentUnit.symbol,
      unitType: componentUnit.unitType,
      unitBaseUnitCode: componentUnit.baseUnitCode,
      unitConversionFactor: componentUnit.conversionFactor,
      convertedBaseQuantity: coefficientDecimal(convertedBaseQuantity),
      baseUnitCode: componentRoot.code,
      wastePercent: coefficientDecimal(waste),
      notes: component.notes?.trim() || null,
    });
  }
  return result;
}

function actorAudit(actor: RecipeActor, restaurantId: string, outletId: string) {
  if (!actor.organizationId) throw new AppError('FORBIDDEN', 'An authorized organization context is required to audit recipe changes.', 403);
  return {
    organizationId: actor.organizationId,
    workspaceId: actor.workspaceId,
    restaurantId,
    outletId,
    actorType: actor.authenticatedUserId ? 'USER' as const : 'ANONYMOUS' as const,
    actorUserId: actor.authenticatedUserId,
    sessionId: actor.sessionId,
    requestId: actor.requestId,
    scopeType: 'OUTLET' as const,
    scopeId: outletId,
    status: 'SUCCESS' as const,
    ipAddress: actor.ipAddress,
    userAgent: actor.userAgent,
  };
}

export function createRecipeUseCases(dependencies: { sequelize: Sequelize; audit: AuditService }) {
  const consumption = new RecipeConsumptionService();

  async function buildView(recipe: InventoryRecipeModel, transaction?: Transaction): Promise<RecipeView> {
    return buildRecipeView(recipe, transaction);
  }

  async function validateHeader(input: RecipeInput, restaurantId: string, outletId: string, transaction: Transaction) {
    const yieldQuantity = decimalCoefficient(input.yieldQuantity, 'yieldQuantity', false);
    const menuItem = await MenuItemModel.findByPk(input.menuItemId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!menuItem || menuItem.restaurantId !== restaurantId || menuItem.status !== 'ACTIVE' || !menuItem.isAvailable) {
      throw new AppError('VALIDATION_ERROR', 'Menu item must be active, available, and owned by the selected restaurant.', 400, {
        menuItemId: ['Choose an active menu item owned by this restaurant.'],
      });
    }
    const outletAvailability = await MenuItemAvailabilityModel.findOne({
      where: { menuItemId: menuItem.id, outletId, isAvailable: false },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (outletAvailability) {
      throw new AppError('VALIDATION_ERROR', 'Menu item is unavailable at the selected outlet.', 400, {
        menuItemId: ['Choose a menu item available at this outlet.'],
      });
    }
    const yieldUnit = await InventoryUnitModel.findByPk(input.yieldUnitId, { transaction });
    if (!yieldUnit || yieldUnit.restaurantId !== restaurantId || yieldUnit.status !== 'ACTIVE') {
      return validationError('Recipe yield unit must be an active unit in the selected restaurant.', { yieldUnitId: ['Choose an active restaurant unit.'] });
    }
    if (input.effectiveFrom && input.effectiveTo && input.effectiveFrom > input.effectiveTo) {
      return validationError('effectiveFrom must not be after effectiveTo.', { effectiveTo: ['Must be on or after the effective start date.'] });
    }
    const components = await resolveComponents(restaurantId, outletId, input.components, transaction);
    return { menuItem, yieldUnit, yieldQuantity: coefficientDecimal(yieldQuantity), components };
  }

  async function getScopedRecipe(id: string, restaurantId: string, outletId: string, transaction?: Transaction) {
    const recipe = await InventoryRecipeModel.findOne({ where: { id, restaurantId, outletId }, transaction });
    if (!recipe) throw new AppError('NOT_FOUND', 'Recipe not found in the selected outlet.', 404);
    return recipe;
  }

  return {
    async list(query: RecipeListQuery): Promise<{ data: RecipeSummary[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }> {
      const where: Record<string | symbol, unknown> = { restaurantId: query.restaurantId, outletId: query.outletId };
      if (query.menuItemId) where['menuItemId'] = query.menuItemId;
      if (query.status) where['status'] = query.status;
      if (query.search?.trim()) {
        const matchingItems = await MenuItemModel.findAll({
          attributes: ['id'],
          where: { restaurantId: query.restaurantId, name: { [Op.iLike]: `%${query.search.trim()}%` } },
        });
        where[Op.or] = [
          { name: { [Op.iLike]: `%${query.search.trim()}%` } },
          { menuItemId: { [Op.in]: matchingItems.map((item) => item.id) } },
        ];
      }
      const page = query.page;
      const pageSize = query.pageSize;
      const { rows, count } = await InventoryRecipeModel.findAndCountAll({
        where,
        limit: pageSize,
        offset: (page - 1) * pageSize,
        order: [[query.sortBy ?? 'updatedAt', query.sortOrder ?? 'desc'], ['id', 'asc']],
      });
      const data = await Promise.all(rows.map(async (row) => {
        const view = await buildView(row);
        const { components: _components, ...summary } = view;
        return { ...summary, componentCount: await InventoryRecipeComponentModel.count({ where: { recipeId: row.id } }) };
      }));
      return { data, pagination: { page, pageSize, total: count, totalPages: Math.max(1, Math.ceil(count / pageSize)) } };
    },

    async get(id: string, context: { restaurantId: string; outletId: string }): Promise<RecipeView> {
      return buildView(await getScopedRecipe(id, context.restaurantId, context.outletId));
    },

    async create(input: RecipeInput, context: { restaurantId: string; outletId: string }, actor: RecipeActor): Promise<RecipeView> {
      return dependencies.sequelize.transaction(async (transaction) => {
        const { menuItem, yieldUnit, yieldQuantity, components } = await validateHeader(input, context.restaurantId, context.outletId, transaction);
        const latest = await InventoryRecipeModel.max('version', {
          where: { menuItemId: menuItem.id, outletId: context.outletId },
          transaction,
        }) as number | null;
        const recipe = await InventoryRecipeModel.create({
          restaurantId: context.restaurantId,
          outletId: context.outletId,
          menuItemId: menuItem.id,
          name: input.name.trim(),
          description: input.description?.trim() || null,
          version: (latest ?? 0) + 1,
          status: 'DRAFT',
          yieldQuantity,
          yieldUnitId: yieldUnit.id,
          yieldUnitCode: yieldUnit.code,
          yieldUnitSymbol: yieldUnit.symbol,
          effectiveFrom: input.effectiveFrom ?? null,
          effectiveTo: input.effectiveTo ?? null,
        }, { transaction });
        await InventoryRecipeComponentModel.bulkCreate(components.map((component) => ({ ...component, recipeId: recipe.id })), { transaction });
        await dependencies.audit.record({
          ...actorAudit(actor, context.restaurantId, context.outletId),
          action: 'RECIPE_CREATED',
          domain: 'INVENTORY',
          resourceType: 'INVENTORY_RECIPE',
          resourceId: recipe.id,
          beforeState: null,
          afterState: { id: recipe.id, menuItemId: recipe.menuItemId, name: recipe.name, version: recipe.version, status: recipe.status, componentCount: components.length },
        }, { transaction });
        return buildView(recipe, transaction);
      });
    },

    async update(id: string, input: RecipeInput, context: { restaurantId: string; outletId: string }, actor: RecipeActor): Promise<RecipeView> {
      return dependencies.sequelize.transaction(async (transaction) => {
        const recipe = await getScopedRecipe(id, context.restaurantId, context.outletId, transaction);
        if (recipe.status !== 'DRAFT') throw new AppError('RESOURCE_CONFLICT', 'Only draft recipe versions can be edited.', 409);
        if (recipe.menuItemId !== input.menuItemId) throw validationError('A recipe version cannot be reassigned to a different menu item.', { menuItemId: ['Create a new version for a different menu item.'] });
        const before = await buildView(recipe, transaction);
        const { yieldUnit, yieldQuantity, components } = await validateHeader(input, context.restaurantId, context.outletId, transaction);
        await recipe.update({
          name: input.name.trim(),
          description: input.description?.trim() || null,
          yieldQuantity,
          yieldUnitId: yieldUnit.id,
          yieldUnitCode: yieldUnit.code,
          yieldUnitSymbol: yieldUnit.symbol,
          effectiveFrom: input.effectiveFrom ?? null,
          effectiveTo: input.effectiveTo ?? null,
        }, { transaction });
        await InventoryRecipeComponentModel.destroy({ where: { recipeId: recipe.id }, transaction });
        await InventoryRecipeComponentModel.bulkCreate(components.map((component) => ({ ...component, recipeId: recipe.id })), { transaction });
        const updated = await buildView(recipe, transaction);
        await dependencies.audit.record({
          ...actorAudit(actor, context.restaurantId, context.outletId),
          action: 'RECIPE_UPDATED',
          domain: 'INVENTORY',
          resourceType: 'INVENTORY_RECIPE',
          resourceId: recipe.id,
          beforeState: { id: before.id, name: before.name, version: before.version, componentCount: before.componentCount },
          afterState: { id: updated.id, name: updated.name, version: updated.version, componentCount: updated.componentCount },
        }, { transaction });
        return updated;
      });
    },

    async activate(id: string, context: { restaurantId: string; outletId: string }, actor: RecipeActor): Promise<RecipeView> {
      return dependencies.sequelize.transaction(async (transaction) => {
        const recipe = await getScopedRecipe(id, context.restaurantId, context.outletId, transaction);
        if (recipe.status !== 'DRAFT') throw new AppError('RESOURCE_CONFLICT', 'Only draft recipes can be activated.', 409);
        const components = await InventoryRecipeComponentModel.findAll({ where: { recipeId: recipe.id }, order: [['createdAt', 'ASC'], ['id', 'ASC']], transaction });
        const validation = await validateHeader({
          menuItemId: recipe.menuItemId,
          name: recipe.name,
          description: recipe.description,
          yieldQuantity: recipe.yieldQuantity,
          yieldUnitId: recipe.yieldUnitId,
          effectiveFrom: recipe.effectiveFrom,
          effectiveTo: recipe.effectiveTo,
          components: components.map((component) => ({
            inventoryItemId: component.inventoryItemId,
            quantity: component.quantity,
            unitId: component.unitId,
            wastePercent: component.wastePercent,
            notes: component.notes,
          })),
        }, context.restaurantId, context.outletId, transaction);
        const current = await InventoryRecipeModel.findOne({
          where: { restaurantId: context.restaurantId, outletId: context.outletId, menuItemId: recipe.menuItemId, status: 'ACTIVE' },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (components.length === 0) return validationError('A recipe requires at least one valid component before activation.', { components: ['Add at least one component.'] });
        for (const [index, component] of components.entries()) {
          await component.update(validation.components[index], { transaction });
        }
        if (current) {
          const before = await buildView(current, transaction);
          await current.update({ status: 'ARCHIVED' }, { transaction });
          await dependencies.audit.record({
            ...actorAudit(actor, context.restaurantId, context.outletId),
            action: 'RECIPE_ARCHIVED',
            domain: 'INVENTORY',
            resourceType: 'INVENTORY_RECIPE',
            resourceId: current.id,
            beforeState: { id: current.id, version: current.version, status: before.status },
            afterState: { id: current.id, version: current.version, status: 'ARCHIVED', reason: 'Superseded by a newer active version' },
          }, { transaction });
        }
        await recipe.update({ status: 'ACTIVE', effectiveFrom: recipe.effectiveFrom ?? new Date().toISOString().slice(0, 10) }, { transaction });
        await dependencies.audit.record({
          ...actorAudit(actor, context.restaurantId, context.outletId),
          action: 'RECIPE_ACTIVATED',
          domain: 'INVENTORY',
          resourceType: 'INVENTORY_RECIPE',
          resourceId: recipe.id,
          beforeState: { id: recipe.id, version: recipe.version, status: 'DRAFT' },
          afterState: { id: recipe.id, version: recipe.version, status: 'ACTIVE' },
        }, { transaction });
        return buildView(recipe, transaction);
      });
    },

    async archive(id: string, context: { restaurantId: string; outletId: string }, actor: RecipeActor): Promise<RecipeView> {
      return dependencies.sequelize.transaction(async (transaction) => {
        const recipe = await getScopedRecipe(id, context.restaurantId, context.outletId, transaction);
        if (recipe.status === 'ARCHIVED') throw new AppError('RESOURCE_CONFLICT', 'Recipe is already archived.', 409);
        const before = await buildView(recipe, transaction);
        await recipe.update({ status: 'ARCHIVED' }, { transaction });
        await dependencies.audit.record({
          ...actorAudit(actor, context.restaurantId, context.outletId),
          action: 'RECIPE_ARCHIVED',
          domain: 'INVENTORY',
          resourceType: 'INVENTORY_RECIPE',
          resourceId: recipe.id,
          beforeState: { id: recipe.id, version: recipe.version, status: before.status },
          afterState: { id: recipe.id, version: recipe.version, status: 'ARCHIVED' },
        }, { transaction });
        return buildView(recipe, transaction);
      });
    },

    async preview(id: string, quantity: string, context: { restaurantId: string; outletId: string }): Promise<ConsumptionPreview> {
      const recipe = await getScopedRecipe(id, context.restaurantId, context.outletId);
      if (recipe.status !== 'ACTIVE') throw new AppError('RESOURCE_CONFLICT', 'Only the active recipe version can be previewed for consumption.', 409);
      return consumption.calculate(await buildView(recipe), quantity);
    },
  };
}

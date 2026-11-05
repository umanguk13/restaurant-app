import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { QueryTypes, Sequelize } from 'sequelize';
import { AppConfig } from '../../src/config/app.config';
import { createApp } from '../../src/app';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { createRecipeUseCases } from '../../src/modules/inventory/application/recipes';
import { AuditService } from '../../src/modules/audit/application/audit-service';
import { createAuditService } from '../../src/modules/audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../src/modules/audit/infrastructure/repositories';
import { AuditLogModel } from '../../src/modules/audit/infrastructure/models';
import { PermissionModel, RoleModel, RolePermissionModel, UserModel, UserRoleAssignmentModel } from '../../src/modules/access/infrastructure/models';
import { MenuCategoryModel, MenuItemModel, MenuModel } from '../../src/modules/catalog/infrastructure/models';
import { InventoryCategoryModel, InventoryItemModel, InventoryUnitModel, StockBalanceModel, StockMovementModel } from '../../src/modules/inventory/infrastructure/models';
import { InventoryRecipeComponentModel, InventoryRecipeModel } from '../../src/modules/inventory/infrastructure/recipe-models';
import { OrganizationModel, OutletModel, RestaurantModel, WorkspaceModel } from '../../src/modules/tenancy/infrastructure/models';

const runRuntime = process.env.INVENTORY_RECIPE_RUNTIME === '1' ? describe : describe.skip;
const id = () => randomUUID();

runRuntime('Inventory recipe PostgreSQL runtime', () => {
  jest.setTimeout(90000);

  let sequelize: Sequelize;
  let databaseManager: DatabaseManager;
  let app: ReturnType<typeof createApp>;
  let recipes: ReturnType<typeof createRecipeUseCases>;
  let organizationId: string;
  let workspaceId: string;
  let restaurantId: string;
  let outletId: string;
  let otherOutletId: string;
  let organizationBId: string;
  let workspaceBId: string;
  let restaurantBId: string;
  let outletBId: string;
  let menuItemId: string;
  let inventoryItemId: string;
  let gramUnitId: string;
  let pieceUnitId: string;
  let balanceId: string;
  let apiMenuItemId: string;
  let apiToken: string;
  let fullRoleId: string;
  let readOnlyToken: string;
  let readOnlyRoleId: string;
  let readPreviewToken: string;
  let noneToken: string;
  let manageNoReadToken: string;
  let adminToken: string;
  let foreignMenuItemId: string;
  let foreignInventoryItemId: string;
  let foreignUnitId: string;

  const actor = () => ({
    organizationId,
    workspaceId: null,
    restaurantId,
    outletId,
    authenticatedUserId: null,
    sessionId: null,
    requestId: id(),
    ipAddress: null,
    userAgent: null,
  });

  function authHeaders(outlet = outletId) {
    return {
      Authorization: `Bearer ${apiToken}`,
      'X-Organization-Id': organizationId,
      'X-Workspace-Id': workspaceId,
      'X-Restaurant-Id': restaurantId,
      'X-Outlet-Id': outlet,
    };
  }

  async function createMenuItem(name: string, ownerRestaurantId = restaurantId): Promise<string> {
    const menu = await MenuModel.create({
      restaurantId: ownerRestaurantId,
      name: `${name} Menu`,
      code: `menu-${id()}`,
      description: null,
      status: 'ACTIVE',
      isDefault: false,
      displayOrder: 0,
      validFrom: null,
      validTo: null,
    });
    const category = await MenuCategoryModel.create({
      restaurantId: ownerRestaurantId,
      menuId: menu.id,
      parentCategoryId: null,
      name: `${name} Category`,
      code: `category-${id()}`,
      description: null,
      imageUrl: null,
      displayOrder: 0,
      status: 'ACTIVE',
    });
    const menuItem = await MenuItemModel.create({
      restaurantId: ownerRestaurantId,
      menuId: menu.id,
      categoryId: category.id,
      sku: `sku-${id()}`,
      name,
      shortName: null,
      description: null,
      imageUrl: null,
      status: 'ACTIVE',
      itemType: 'FOOD',
      isVegetarian: false,
      isVegan: false,
      isAvailable: true,
      displayOrder: 0,
      preparationTimeMinutes: null,
      calorieInfo: null,
      taxCategoryId: null,
    });
    return menuItem.id;
  }

  function recipeInput(targetMenuItemId: string) {
    return {
      menuItemId: targetMenuItemId,
      name: 'Rice bowl',
      description: null,
      yieldQuantity: '1',
      yieldUnitId: gramUnitId,
      components: [{
        inventoryItemId,
        quantity: '500',
        unitId: gramUnitId,
        wastePercent: '10',
        notes: null,
      }],
    };
  }

  async function createForeignInventoryItem(): Promise<string> {
    const category = await InventoryCategoryModel.create({
      restaurantId: restaurantBId,
      code: `foreign-${id()}`,
      name: 'Foreign ingredients',
      description: null,
      status: 'ACTIVE',
    });
    const unit = await InventoryUnitModel.create({
      restaurantId: restaurantBId,
      code: `foreign-each-${id()}`,
      name: 'Foreign Each',
      symbol: 'ea',
      unitType: 'COUNT',
      baseUnitCode: null,
      conversionFactor: '1',
      precision: 0,
      status: 'ACTIVE',
    });
    foreignUnitId = unit.id;
    const itemId = id();
    await InventoryItemModel.create({
      id: itemId,
      restaurantId: restaurantBId,
      outletId: outletBId,
      categoryId: category.id,
      unitId: unit.id,
      sku: `foreign-${id()}`,
      name: 'Foreign Patty',
      description: null,
      itemType: 'RAW_MATERIAL',
      status: 'ACTIVE',
      minimumStockLevel: '0',
      reorderLevel: '0',
      reorderQuantity: '1',
      maximumStockLevel: null,
      trackBatch: false,
      trackExpiry: false,
      isPerishable: false,
      defaultCost: '1',
      barcode: null,
    });
    return itemId;
  }

  beforeAll(async () => {
    const url = process.env.INVENTORY_RECIPE_RUNTIME_DATABASE_URL;
    if (!url) throw new Error('INVENTORY_RECIPE_RUNTIME_DATABASE_URL must point to a freshly migrated PostgreSQL database.');
    const config: AppConfig = {
      serviceName: 'restaurant-api',
      serviceVersion: '1.0.0',
      environment: 'test',
      host: '127.0.0.1',
      port: 3000,
      apiPrefix: '/api',
      apiVersion: 'v1',
      corsOrigin: ['http://localhost:4200'],
      corsCredentials: true,
      jsonBodyLimit: '1mb',
      swaggerEnabled: false,
      logLevel: 'silent',
      auth: {
        passwordSaltRounds: 10,
        accessSecret: '060-recipe-runtime-access-secret-0123456789',
        refreshSecret: '060-recipe-runtime-refresh-secret-0123456789',
        issuer: 'restaurant-api',
        audience: 'restaurant-web',
        accessTokenExpiresIn: '15m',
        refreshTokenExpiresIn: '30d',
      },
      database: { enabled: true, url, poolMax: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 },
      rateLimits: { enabled: false, login: { limit: 10, windowMs: 60000 }, refresh: { limit: 20, windowMs: 60000 }, passwordChange: { limit: 5, windowMs: 300000 }, publicOrdering: { limit: 30, windowMs: 60000 }, realtimeConnections: { limit: 20, windowMs: 60000 }, realtimeSubscriptions: { limit: 30, windowMs: 60000 } },
    };
    databaseManager = createDatabaseManager(config.database);
    app = createApp({ config, databaseManager });
    sequelize = databaseManager.connect()!;
    await databaseManager.authenticate();

    organizationId = id();
    workspaceId = id();
    restaurantId = id();
    outletId = id();
    otherOutletId = id();
    await OrganizationModel.create({ id: organizationId, name: 'Recipe Runtime Org', code: `org-${id()}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: workspaceId, organizationId, name: 'Recipe Runtime Workspace', code: `ws-${id()}`, status: 'ACTIVE' });
    await RestaurantModel.create({
      id: restaurantId,
      workspaceId,
      name: 'Recipe Runtime Restaurant',
      code: `restaurant-${id()}`,
      legalName: null,
      status: 'ACTIVE',
      timezone: 'UTC',
      currency: 'USD',
      locale: 'en-US',
    });
    const outletDetails = (idValue: string, code: string) => ({
      id: idValue,
      restaurantId,
      name: code,
      code,
      addressLine1: '1 Test Street',
      addressLine2: null,
      city: 'Test',
      state: null,
      country: 'US',
      postalCode: null,
      phone: null,
      email: null,
      status: 'ACTIVE' as const,
      timezone: 'UTC',
      currency: 'USD',
    });
    await OutletModel.create(outletDetails(outletId, 'OUTLET-A'));
    await OutletModel.create(outletDetails(otherOutletId, 'OUTLET-B'));

    organizationBId = id();
    workspaceBId = id();
    restaurantBId = id();
    outletBId = id();
    await OrganizationModel.create({ id: organizationBId, name: 'Recipe Runtime Org B', code: `org-${id()}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: workspaceBId, organizationId: organizationBId, name: 'Recipe Runtime Workspace B', code: `ws-${id()}`, status: 'ACTIVE' });
    await RestaurantModel.create({
      id: restaurantBId,
      workspaceId: workspaceBId,
      name: 'Recipe Runtime Restaurant B',
      code: `restaurant-${id()}`,
      legalName: null,
      status: 'ACTIVE',
      timezone: 'UTC',
      currency: 'USD',
      locale: 'en-US',
    });
    await OutletModel.create({
      ...outletDetails(outletBId, 'OUTLET-B1'),
      restaurantId: restaurantBId,
    });

    const category = await InventoryCategoryModel.create({
      restaurantId,
      code: `raw-${id()}`,
      name: 'Raw materials',
      description: null,
      status: 'ACTIVE',
    });
    const kg = await InventoryUnitModel.create({
      restaurantId,
      code: `kg-${id()}`,
      name: 'Kilogram',
      symbol: 'kg',
      unitType: 'WEIGHT',
      baseUnitCode: null,
      conversionFactor: '1',
      precision: 6,
      status: 'ACTIVE',
    });
    const gram = await InventoryUnitModel.create({
      restaurantId,
      code: `g-${id()}`,
      name: 'Gram',
      symbol: 'g',
      unitType: 'WEIGHT',
      baseUnitCode: kg.code,
      conversionFactor: '0.001',
      precision: 3,
      status: 'ACTIVE',
    });
    gramUnitId = gram.id;
    const piece = await InventoryUnitModel.create({
      restaurantId,
      code: `piece-${id()}`,
      name: 'Piece',
      symbol: 'piece',
      unitType: 'COUNT',
      baseUnitCode: null,
      conversionFactor: '1',
      precision: 0,
      status: 'ACTIVE',
    });
    pieceUnitId = piece.id;
    inventoryItemId = id();
    await InventoryItemModel.create({
      id: inventoryItemId,
      restaurantId,
      outletId: null,
      categoryId: category.id,
      unitId: kg.id,
      sku: `rice-${id()}`,
      name: 'Rice',
      description: null,
      itemType: 'RAW_MATERIAL',
      status: 'ACTIVE',
      minimumStockLevel: '0',
      reorderLevel: '0',
      reorderQuantity: '1',
      maximumStockLevel: null,
      trackBatch: false,
      trackExpiry: false,
      isPerishable: false,
      defaultCost: '1',
      barcode: null,
    });
    const balance = await StockBalanceModel.create({
      inventoryItemId,
      outletId,
      quantityOnHand: '12',
      quantityReserved: '2',
      quantityAvailable: '10',
      averageCost: '1.25',
      lastMovementAt: null,
      version: 1,
    });
    balanceId = balance.id;
    menuItemId = await createMenuItem('Rice Bowl');
    apiMenuItemId = await createMenuItem('API Rice Bowl');
    foreignMenuItemId = await createMenuItem('B1 Burger', restaurantBId);
    foreignInventoryItemId = await createForeignInventoryItem();
    recipes = createRecipeUseCases({
      sequelize,
      audit: createAuditService(new SequelizeAuditLogRepository()),
    });

    const role = await RoleModel.create({
      organizationId,
      name: 'Recipe Runtime Operator',
      code: `recipe-${id()}`,
      description: null,
      status: 'ACTIVE',
    });
    fullRoleId = role.id;
    const permissions = await Promise.all(
      (['READ', 'MANAGE', 'PREVIEW'] as const).map((action) => PermissionModel.findOne({
        where: { domain: 'inventory-recipes', action, scope: 'OUTLET', status: 'ACTIVE' },
      })),
    );
    if (permissions.some((permission) => !permission)) throw new Error('Recipe permissions are not present after migrations.');
    await RolePermissionModel.bulkCreate(permissions.map((permission) => ({ roleId: role.id, permissionId: permission!.id })));
    const userId = id();
    const email = `recipe-runtime-${userId.slice(0, 8)}@example.com`;
    const password = 'RecipeRuntimePass123!';
    await UserModel.create({
      id: userId,
      organizationId,
      email,
      firstName: 'Recipe',
      lastName: 'Operator',
      displayName: null,
      phone: null,
      passwordHash: await bcrypt.hash(password, 10),
      status: 'ACTIVE',
    });
    await UserRoleAssignmentModel.create({ userId, roleId: role.id, scopeType: 'OUTLET', scopeId: outletId });
    const login = await request(app).post('/api/v1/auth/login').send({ email, password });
    if (login.status !== 200) throw new Error(`Recipe runtime login failed with HTTP ${login.status}.`);
    apiToken = login.body.data.accessToken as string;

    const createIdentity = async (
      name: string,
      grants: Array<{ domain: string; action: string; scope: 'ORGANIZATION' | 'OUTLET' }>,
      assignmentScope: 'ORGANIZATION' | 'OUTLET' = 'OUTLET',
    ): Promise<{ token: string; roleId: string }> => {
      const scopedRole = await RoleModel.create({
        organizationId,
        name: `Recipe Runtime ${name}`,
        code: `recipe-${id()}`,
        description: null,
        status: 'ACTIVE',
      });
      await Promise.all(grants.map(async (grant) => {
        const permission = await PermissionModel.findOne({
          where: { ...grant, status: 'ACTIVE' },
        });
        if (!permission) throw new Error(`Missing fixture permission ${grant.domain}.${grant.action}.${grant.scope}.`);
        return RolePermissionModel.create({ roleId: scopedRole.id, permissionId: permission.id });
      }));
      const scopedUserId = id();
      const scopedEmail = `recipe-${name.toLowerCase().replaceAll(' ', '-')}-${scopedUserId.slice(0, 8)}@example.com`;
      const scopedPassword = 'RecipeRuntimePass123!';
      await UserModel.create({
        id: scopedUserId,
        organizationId,
        email: scopedEmail,
        firstName: 'Recipe',
        lastName: name,
        displayName: null,
        phone: null,
        passwordHash: await bcrypt.hash(scopedPassword, 10),
        status: 'ACTIVE',
      });
      await UserRoleAssignmentModel.create({
        userId: scopedUserId,
        roleId: scopedRole.id,
        scopeType: assignmentScope,
        scopeId: assignmentScope === 'ORGANIZATION' ? organizationId : outletId,
      });
      const scopedLogin = await request(app).post('/api/v1/auth/login')
        .send({ email: scopedEmail, password: scopedPassword });
      if (scopedLogin.status !== 200) {
        throw new Error(`${name} runtime login failed with HTTP ${scopedLogin.status}.`);
      }
      return { token: scopedLogin.body.data.accessToken as string, roleId: scopedRole.id };
    };
    const recipeRead = { domain: 'inventory-recipes', action: 'READ', scope: 'OUTLET' as const };
    const recipePreview = { domain: 'inventory-recipes', action: 'PREVIEW', scope: 'OUTLET' as const };
    const readOnly = await createIdentity('Read Only', [recipeRead]);
    readOnlyToken = readOnly.token;
    readOnlyRoleId = readOnly.roleId;
    readPreviewToken = (await createIdentity('Read Preview', [recipeRead, recipePreview])).token;
    noneToken = (await createIdentity('No Capabilities', [])).token;
    manageNoReadToken = (await createIdentity('Manage Without Read', [
      { domain: 'inventory-recipes', action: 'MANAGE', scope: 'OUTLET' },
    ])).token;
    adminToken = (await createIdentity('Authorization Administrator', [
      { domain: 'permissions', action: 'ASSIGN', scope: 'ORGANIZATION' },
      { domain: 'permissions', action: 'REMOVE', scope: 'ORGANIZATION' },
    ], 'ORGANIZATION')).token;
  });

  afterAll(async () => {
    await sequelize?.close();
  });

  it('creates, activates, previews, and scopes recipe versions without touching stock', async () => {
    const draft = await recipes.create(recipeInput(menuItemId), { restaurantId, outletId }, actor());
    expect(draft.status).toBe('DRAFT');
    expect(draft.components[0]?.convertedBaseQuantity).toBe('0.5');

    const activated = await recipes.activate(draft.id, { restaurantId, outletId }, actor());
    expect(activated.status).toBe('ACTIVE');
    const preview = await recipes.preview(draft.id, '2', { restaurantId, outletId });
    expect(preview.lines[0]).toMatchObject({
      requiredQuantity: '1100',
      requiredBaseQuantity: '1.1',
      baseUnit: expect.stringMatching(/^kg-/),
    });
    expect(preview.theoreticalOnly).toBe(true);
    expect(preview.stockMutated).toBe(false);
    await expect(recipes.get(draft.id, { restaurantId, outletId: otherOutletId })).rejects.toThrow('Recipe not found');

    const balance = await StockBalanceModel.findByPk(balanceId);
    expect(balance).toMatchObject({ quantityOnHand: '12.000000', quantityReserved: '2.000000', quantityAvailable: '10.000000' });
    expect(await StockMovementModel.count({ where: { inventoryItemId } })).toBe(0);
    expect(await AuditLogModel.count({ where: { resourceId: draft.id, action: ['RECIPE_CREATED', 'RECIPE_ACTIVATED'] } })).toBe(2);
  });

  it('rolls back draft creation if its transactional audit write fails', async () => {
    const targetMenuItemId = await createMenuItem('Audit rollback target');
    const failingAudit: AuditService = {
      record: async () => { throw new Error('Injected audit failure'); },
    };
    const useCases = createRecipeUseCases({ sequelize, audit: failingAudit });
    await expect(useCases.create(recipeInput(targetMenuItemId), { restaurantId, outletId }, actor())).rejects.toThrow('Injected audit failure');
    expect(await sequelize.query('SELECT id FROM inventory_recipes WHERE menu_item_id = :menuItemId', {
      replacements: { menuItemId: targetMenuItemId },
      type: QueryTypes.SELECT,
    })).toHaveLength(0);
  });

  it('serializes competing activations to preserve one active version per menu item and outlet', async () => {
    const targetMenuItemId = await createMenuItem('Concurrent activation target');
    const first = await recipes.create(recipeInput(targetMenuItemId), { restaurantId, outletId }, actor());
    const second = await recipes.create(recipeInput(targetMenuItemId), { restaurantId, outletId }, actor());
    await Promise.all([
      recipes.activate(first.id, { restaurantId, outletId }, actor()),
      recipes.activate(second.id, { restaurantId, outletId }, actor()),
    ]);
    const rows = await sequelize.query<{ id: string; status: string }>(
      'SELECT id, status FROM inventory_recipes WHERE menu_item_id = :menuItemId AND outlet_id = :outletId',
      { replacements: { menuItemId: targetMenuItemId, outletId }, type: QueryTypes.SELECT },
    );
    expect(rows.filter((row) => row.status === 'ACTIVE')).toHaveLength(1);
    expect(rows.filter((row) => row.status === 'ARCHIVED')).toHaveLength(1);
  });

  it('enforces recipe capability scope and ignores forged outlet query scope', async () => {
    const headers = authHeaders();
    const created = await request(app).post('/api/v1/inventory/recipes').set(headers).send(recipeInput(apiMenuItemId));
    expect(created.status).toBe(201);
    const recipeId = created.body.data.id as string;
    const activated = await request(app).post(`/api/v1/inventory/recipes/${recipeId}/activate`).set(headers).send({});
    expect(activated.status).toBe(200);
    const beforePreview = await StockBalanceModel.findByPk(balanceId);
    const preview = await request(app).post(`/api/v1/inventory/recipes/${recipeId}/preview`).set(headers).send({ quantity: '2' });
    expect(preview.status).toBe(200);
    expect(preview.body.data).toMatchObject({ theoreticalOnly: true, stockMutated: false });
    const afterPreview = await StockBalanceModel.findByPk(balanceId);
    expect(afterPreview?.quantityOnHand).toBe(beforePreview?.quantityOnHand);
    expect(afterPreview?.quantityAvailable).toBe(beforePreview?.quantityAvailable);
    expect(await StockMovementModel.count({ where: { inventoryItemId } })).toBe(0);

    const list = await request(app).get('/api/v1/inventory/recipes').set(headers);
    expect(list.status).toBe(200);
    expect(list.body.data.some((recipe: { id: string }) => recipe.id === recipeId)).toBe(true);

    const forgedQuery = await request(app).get(`/api/v1/inventory/recipes?outletId=${otherOutletId}`).set(headers);
    expect(forgedQuery.status).toBe(400);

    const forgedContext = await request(app).get('/api/v1/inventory/recipes').set({
      ...headers,
      'X-Outlet-Id': otherOutletId,
    });
    expect(forgedContext.status).toBe(403);
  });

  it('rejects cross-restaurant menu and inventory ownership without partial state or success audit', async () => {
    const targetMenuItemId = await createMenuItem('Cross restaurant ownership target');
    const auditCountBefore = await AuditLogModel.count({ where: { action: ['RECIPE_CREATED', 'RECIPE_ACTIVATED'] } });
    const menuOnlyBody = recipeInput(foreignMenuItemId);
    const menuOnly = await request(app).post('/api/v1/inventory/recipes').set(authHeaders()).send(menuOnlyBody);
    expect(menuOnly.status).toBe(400);

    const inventoryBody = recipeInput(targetMenuItemId);
    inventoryBody.components[0] = {
      inventoryItemId: foreignInventoryItemId,
      quantity: '1',
      unitId: foreignUnitId,
      wastePercent: '0',
      notes: null,
    };
    const inventoryOnly = await request(app).post('/api/v1/inventory/recipes').set(authHeaders()).send(inventoryBody);
    expect(inventoryOnly.status).toBe(400);

    const rows = await sequelize.query<{ id: string }>(
      'SELECT id FROM inventory_recipes WHERE menu_item_id IN (:menuItemId, :foreignMenuItemId)',
      { replacements: { menuItemId: targetMenuItemId, foreignMenuItemId }, type: QueryTypes.SELECT },
    );
    expect(rows).toHaveLength(0);
    const partials = await InventoryRecipeComponentModel.count({ where: { inventoryItemId: foreignInventoryItemId } });
    expect(partials).toBe(0);
    expect(await AuditLogModel.count({ where: { action: ['RECIPE_CREATED', 'RECIPE_ACTIVATED'] } })).toBe(auditCountBefore);
    expect(await StockMovementModel.count({ where: { inventoryItemId: foreignInventoryItemId } })).toBe(0);
  });

  it('enforces per-action capability denials and revokes/restores grants through role APIs', async () => {
    const headersFor = (token: string) => ({ ...authHeaders(), Authorization: `Bearer ${token}` });
    const capabilitiesFor = (token: string) => request(app)
      .get(`/api/v1/auth/capabilities?scopeType=OUTLET&scopeId=${outletId}`)
      .set(headersFor(token));
    const actionsOf = (response: request.Response) =>
      (response.body.data.capabilities as Array<{ domain: string; action: string }>)
        .filter((capability) => capability.domain === 'inventory-recipes')
        .map((capability) => capability.action)
        .sort();
    const permissionId = async (action: 'READ' | 'MANAGE' | 'PREVIEW') => {
      const permission = await PermissionModel.findOne({
        where: { domain: 'inventory-recipes', action, scope: 'OUTLET', status: 'ACTIVE' },
      });
      if (!permission) throw new Error(`Missing inventory-recipes.${action}.OUTLET fixture.`);
      return permission.id;
    };
    const full = headersFor(apiToken);
    const fullCaps = await capabilitiesFor(apiToken).expect(200);
    expect(actionsOf(fullCaps)).toEqual(['MANAGE', 'PREVIEW', 'READ']);

    expect(actionsOf(await capabilitiesFor(readOnlyToken).expect(200))).toEqual(['READ']);
    expect(actionsOf(await capabilitiesFor(readPreviewToken).expect(200))).toEqual(['PREVIEW', 'READ']);
    expect(actionsOf(await capabilitiesFor(noneToken).expect(200))).toEqual([]);
    expect(actionsOf(await capabilitiesFor(manageNoReadToken).expect(200))).toEqual(['MANAGE']);

    const readDeniedHeaders = headersFor(noneToken);
    const noneList = await request(app).get('/api/v1/inventory/recipes').set(readDeniedHeaders);
    expect(noneList.status).toBe(403);

    const activeCreated = await request(app).post('/api/v1/inventory/recipes')
      .set(full).send(recipeInput(apiMenuItemId)).expect(201);
    const activeId = activeCreated.body.data.id as string;
    await request(app).post(`/api/v1/inventory/recipes/${activeId}/activate`).set(full).send({}).expect(200);
    const draftCreated = await request(app).post('/api/v1/inventory/recipes')
      .set(full).send(recipeInput(apiMenuItemId)).expect(201);
    const draftId = draftCreated.body.data.id as string;

    await request(app).get(`/api/v1/inventory/recipes/${activeId}`).set(readDeniedHeaders).expect(403);
    await request(app).post(`/api/v1/inventory/recipes/${activeId}/preview`)
      .set(readDeniedHeaders).send({ quantity: '2' }).expect(403);

    const readOnly = headersFor(readOnlyToken);
    await request(app).get('/api/v1/inventory/recipes').set(readOnly).expect(200);
    await request(app).get(`/api/v1/inventory/recipes/${activeId}`).set(readOnly).expect(200);
    const protectedStatusBefore = await InventoryRecipeModel.findAll({
      attributes: ['id', 'status'],
      where: { id: [activeId, draftId] },
      order: [['id', 'ASC']],
    });
    const balanceBefore = await StockBalanceModel.findByPk(balanceId);
    const movementCountBefore = await StockMovementModel.count({ where: { inventoryItemId } });
    const auditCountBefore = await AuditLogModel.count({
      where: { resourceId: [activeId, draftId], action: ['RECIPE_CREATED', 'RECIPE_UPDATED', 'RECIPE_ACTIVATED', 'RECIPE_ARCHIVED', 'RECIPE_PREVIEWED'] },
    });

    await request(app).post('/api/v1/inventory/recipes').set(readOnly).send(recipeInput(menuItemId)).expect(403);
    await request(app).put(`/api/v1/inventory/recipes/${draftId}`).set(readOnly).send(recipeInput(apiMenuItemId)).expect(403);
    await request(app).post(`/api/v1/inventory/recipes/${draftId}/activate`).set(readOnly).send({}).expect(403);
    await request(app).post(`/api/v1/inventory/recipes/${activeId}/archive`).set(readOnly).send({}).expect(403);
    await request(app).post(`/api/v1/inventory/recipes/${activeId}/preview`)
      .set(readOnly).send({ quantity: '2' }).expect(403);

    const readPreview = headersFor(readPreviewToken);
    await request(app).get('/api/v1/inventory/recipes').set(readPreview).expect(200);
    await request(app).get(`/api/v1/inventory/recipes/${activeId}`).set(readPreview).expect(200);
    await request(app).post(`/api/v1/inventory/recipes/${activeId}/preview`)
      .set(readPreview).send({ quantity: '2' }).expect(200);
    await request(app).post('/api/v1/inventory/recipes').set(readPreview).send(recipeInput(menuItemId)).expect(403);

    const manageNoRead = headersFor(manageNoReadToken);
    const manageOnlyCreate = await request(app).post('/api/v1/inventory/recipes')
      .set(manageNoRead).send(recipeInput(menuItemId)).expect(201);
    await request(app).get('/api/v1/inventory/recipes').set(manageNoRead).expect(403);
    expect(actionsOf(await capabilitiesFor(manageNoReadToken).expect(200))).toEqual(['MANAGE']);
    const manageOnlyId = manageOnlyCreate.body.data.id as string;

    const afterDenied = await InventoryRecipeModel.findAll({
      where: { id: [activeId, draftId] },
      order: [['id', 'ASC']],
    });
    expect(afterDenied.map((recipe) => [recipe.id, recipe.status])).toEqual(
      protectedStatusBefore.map((recipe) => [recipe.id, recipe.status]),
    );
    const balanceAfter = await StockBalanceModel.findByPk(balanceId);
    expect(balanceAfter?.quantityOnHand).toBe(balanceBefore?.quantityOnHand);
    expect(balanceAfter?.quantityReserved).toBe(balanceBefore?.quantityReserved);
    expect(balanceAfter?.quantityAvailable).toBe(balanceBefore?.quantityAvailable);
    expect(await StockMovementModel.count({ where: { inventoryItemId } })).toBe(movementCountBefore);
    expect(await AuditLogModel.count({
      where: { resourceId: [activeId, draftId], action: ['RECIPE_CREATED', 'RECIPE_UPDATED', 'RECIPE_ACTIVATED', 'RECIPE_ARCHIVED', 'RECIPE_PREVIEWED'] },
    })).toBe(auditCountBefore);
    expect(await InventoryRecipeModel.findByPk(manageOnlyId)).not.toBeNull();

    const admin = headersFor(adminToken);
    const revoke = async (action: 'READ' | 'MANAGE' | 'PREVIEW') => {
      const response = await request(app)
        .delete(`/api/v1/roles/${fullRoleId}/permissions/${await permissionId(action)}`)
        .set(admin);
      expect(response.status).toBe(200);
      return response;
    };
    const restore = async (action: 'READ' | 'MANAGE' | 'PREVIEW') => {
      const response = await request(app)
        .post(`/api/v1/roles/${fullRoleId}/permissions`)
        .set(admin)
        .send({ permissionId: await permissionId(action) });
      expect(response.status).toBe(201);
      return response;
    };

    await revoke('READ');
    expect(actionsOf(await capabilitiesFor(apiToken).expect(200))).toEqual(['MANAGE', 'PREVIEW']);
    await request(app).get('/api/v1/inventory/recipes').set(full).expect(403);
    await restore('READ');
    expect(actionsOf(await capabilitiesFor(apiToken).expect(200))).toEqual(['MANAGE', 'PREVIEW', 'READ']);
    await request(app).get('/api/v1/inventory/recipes').set(full).expect(200);

    await revoke('MANAGE');
    expect(actionsOf(await capabilitiesFor(apiToken).expect(200))).toEqual(['PREVIEW', 'READ']);
    await request(app).post(`/api/v1/inventory/recipes/${draftId}/activate`).set(full).send({}).expect(403);
    await restore('MANAGE');
    expect(actionsOf(await capabilitiesFor(apiToken).expect(200))).toEqual(['MANAGE', 'PREVIEW', 'READ']);

    await revoke('PREVIEW');
    expect(actionsOf(await capabilitiesFor(apiToken).expect(200))).toEqual(['MANAGE', 'READ']);
    await request(app).post(`/api/v1/inventory/recipes/${activeId}/preview`)
      .set(full).send({ quantity: '2' }).expect(403);
    await restore('PREVIEW');
    expect(actionsOf(await capabilitiesFor(apiToken).expect(200))).toEqual(['MANAGE', 'PREVIEW', 'READ']);
  });

  it('revalidates ownership and availability on activation without replacing the current active version', async () => {
    const targetMenuItemId = await createMenuItem('Activation revalidation target');
    const first = await recipes.create(recipeInput(targetMenuItemId), { restaurantId, outletId }, actor());
    await recipes.activate(first.id, { restaurantId, outletId }, actor());
    const second = await recipes.create(recipeInput(targetMenuItemId), { restaurantId, outletId }, actor());

    await MenuItemModel.update({ isAvailable: false }, { where: { id: targetMenuItemId } });
    await expect(recipes.activate(second.id, { restaurantId, outletId }, actor())).rejects.toThrow();
    await MenuItemModel.update({ isAvailable: true }, { where: { id: targetMenuItemId } });

    const statuses = await InventoryRecipeModel.findAll({
      attributes: ['id', 'status'],
      where: { menuItemId: targetMenuItemId, outletId },
      order: [['version', 'ASC']],
    });
    expect(statuses.map((recipe) => [recipe.id, recipe.status])).toEqual([
      [first.id, 'ACTIVE'],
      [second.id, 'DRAFT'],
    ]);
  });

  it('rejects forged organization, workspace, restaurant, outlet, and inconsistent tenant headers', async () => {
    const base = authHeaders();
    const forged = [
      { ...base, 'X-Organization-Id': organizationBId },
      { ...base, 'X-Workspace-Id': workspaceBId },
      { ...base, 'X-Restaurant-Id': restaurantBId },
      { ...base, 'X-Outlet-Id': outletBId },
      { ...base, 'X-Organization-Id': organizationId, 'X-Workspace-Id': workspaceId, 'X-Restaurant-Id': restaurantId, 'X-Outlet-Id': outletBId },
    ];
    for (const headers of forged) {
      const response = await request(app).get('/api/v1/inventory/recipes').set(headers);
      expect(response.status).toBe(403);
    }
  });
});

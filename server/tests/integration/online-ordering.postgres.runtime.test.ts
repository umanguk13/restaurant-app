import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Sequelize } from 'sequelize';
import { createApp } from '../../src/app';
import { AppConfig } from '../../src/config/app.config';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { OrganizationModel, WorkspaceModel, RestaurantModel, OutletModel } from '../../src/modules/tenancy/infrastructure/models';
import { UserModel, RoleModel, PermissionModel, UserRoleAssignmentModel, RolePermissionModel } from '../../src/modules/access/infrastructure/models';
import { RestaurantSettingsModel, OutletSettingsModel } from '../../src/modules/restaurant-admin/infrastructure/models';
import { MenuModel, MenuCategoryModel, MenuItemModel, MenuItemPriceModel, MenuItemAvailabilityModel, ModifierGroupModel, ModifierModel, MenuItemModifierGroupModel } from '../../src/modules/catalog/infrastructure/models';
import { OnlineOrderingChannelModel, OrderingTableModel, OrderingSessionModel } from '../../src/modules/online-ordering/infrastructure/models';
import { OrderModel, OrderItemModel, OrderIdempotencyKeyModel } from '../../src/modules/orders/infrastructure/models';

const describeIfRuntime = process.env.ONLINE_ORDERING_RUNTIME === '1' ? describe : describe.skip;
const ids = {
  organization: '10000000-0000-4000-8000-000000000001',
  workspace: '10000000-0000-4000-8000-000000000002',
  restaurant: '10000000-0000-4000-8000-000000000003',
  outlet: '10000000-0000-4000-8000-000000000004',
  user: '10000000-0000-4000-8000-000000000005',
  role: '10000000-0000-4000-8000-000000000006',
  userA2: '10000000-0000-4000-8000-000000000029',
  roleA2: '10000000-0000-4000-8000-000000000030',
  menu: '10000000-0000-4000-8000-000000000007',
  categoryOne: '10000000-0000-4000-8000-000000000008',
  categoryTwo: '10000000-0000-4000-8000-000000000009',
  itemOne: '10000000-0000-4000-8000-000000000010',
  itemTwo: '10000000-0000-4000-8000-000000000011',
  itemThree: '10000000-0000-4000-8000-000000000012',
  modifierGroup: '10000000-0000-4000-8000-000000000013',
  modifier: '10000000-0000-4000-8000-000000000014',
  organizationB: '10000000-0000-4000-8000-000000000015',
  workspaceB: '10000000-0000-4000-8000-000000000016',
  restaurantB: '10000000-0000-4000-8000-000000000017',
  outletA2: '10000000-0000-4000-8000-000000000018',
  outletB1: '10000000-0000-4000-8000-000000000019',
  userB: '10000000-0000-4000-8000-000000000020',
  roleB: '10000000-0000-4000-8000-000000000021',
  inactiveUser: '10000000-0000-4000-8000-000000000022',
  unauthorizedUser: '10000000-0000-4000-8000-000000000023',
  unauthorizedRole: '10000000-0000-4000-8000-000000000024',
  menuB: '10000000-0000-4000-8000-000000000025',
  categoryB: '10000000-0000-4000-8000-000000000026',
  itemB1: '10000000-0000-4000-8000-000000000027',
  itemB2: '10000000-0000-4000-8000-000000000028',
};

function runtimeConfig(): AppConfig {
  return {
    serviceName: 'restaurant-api', serviceVersion: '1.0.0', environment: 'test', host: '127.0.0.1', port: 3000,
    apiPrefix: '/api', apiVersion: 'v1', corsOrigin: ['http://localhost:4200'], corsCredentials: true,
    jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent',
    auth: { passwordSaltRounds: 10, accessSecret: '12345678901234567890123456789012', refreshSecret: 'abcdefghijklmnopqrstuvwxyz123456', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' },
    database: process.env.ONLINE_ORDERING_DATABASE_URL ? { enabled: true, url: process.env.ONLINE_ORDERING_DATABASE_URL, poolMax: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 } : { enabled: true, host: process.env.DB_HOST ?? 'localhost', port: Number(process.env.DB_PORT ?? 5432), name: process.env.DB_NAME ?? 'restaurant_ordering_034c', user: process.env.DB_USER ?? 'postgres', password: process.env.DB_PASSWORD ?? '', poolMax: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 },
  };
}

async function createFixture(sequelize: Sequelize): Promise<void> {
  const now = new Date();
  await OrganizationModel.create({ id: ids.organization, name: 'Runtime Organization', code: 'RUNTIME-ORG', status: 'ACTIVE' });
  await WorkspaceModel.create({ id: ids.workspace, organizationId: ids.organization, name: 'Runtime Workspace', code: 'RUNTIME', status: 'ACTIVE' });
  await RestaurantModel.create({ id: ids.restaurant, workspaceId: ids.workspace, name: 'Runtime Restaurant', code: 'RUNTIME-REST', legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
  await OutletModel.create({ id: ids.outlet, restaurantId: ids.restaurant, name: 'Runtime Outlet', code: 'RUNTIME-OUTLET', addressLine1: '1 Test Street', addressLine2: null, city: 'Test City', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
  await OutletModel.create({ id: ids.outletA2, restaurantId: ids.restaurant, name: 'Runtime Outlet A2', code: 'RUNTIME-OUTLET-A2', addressLine1: '2 Test Street', addressLine2: null, city: 'Test City', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
  await OrganizationModel.create({ id: ids.organizationB, name: 'Runtime Organization B', code: 'RUNTIME-ORG-B', status: 'ACTIVE' });
  await WorkspaceModel.create({ id: ids.workspaceB, organizationId: ids.organizationB, name: 'Runtime Workspace B', code: 'RUNTIME-B', status: 'ACTIVE' });
  await RestaurantModel.create({ id: ids.restaurantB, workspaceId: ids.workspaceB, name: 'Runtime Restaurant B', code: 'RUNTIME-REST-B', legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
  await OutletModel.create({ id: ids.outletB1, restaurantId: ids.restaurantB, name: 'Runtime Outlet B1', code: 'RUNTIME-OUTLET-B1', addressLine1: '3 Test Street', addressLine2: null, city: 'Test City', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
  await RestaurantSettingsModel.create({ restaurantId: ids.restaurant, status: 'ACTIVE', currency: 'USD', timezone: 'UTC', locale: 'en-US', serviceConfiguration: { dineIn: true, onlineOrdering: true, qrOrdering: true }, onlineOrderingConfiguration: { enabled: true, acceptOrders: true }, qrConfiguration: { qrOrderingEnabled: true, tableOrderingEnabled: true }, orderNumberConfiguration: { prefix: 'RT-', startingNumber: 1, resetFrequency: 'NEVER' }, taxConfiguration: { defaultTaxRate: 0 } } as never);
  await OutletSettingsModel.create({ outletId: ids.outlet, status: 'ACTIVE', currency: 'USD', timezone: 'UTC', qrConfiguration: { qrOrderingEnabled: true, tableOrderingEnabled: true } } as never);
  await OutletSettingsModel.create({ outletId: ids.outletA2, status: 'ACTIVE', currency: 'USD', timezone: 'UTC', qrConfiguration: { qrOrderingEnabled: true, tableOrderingEnabled: true }, orderNumberConfiguration: { prefix: 'RT-A2-', startingNumber: 1, resetFrequency: 'NEVER' } } as never);
  await RestaurantSettingsModel.create({ restaurantId: ids.restaurantB, status: 'ACTIVE', currency: 'USD', timezone: 'UTC', locale: 'en-US', serviceConfiguration: { dineIn: true, onlineOrdering: true, qrOrdering: true }, onlineOrderingConfiguration: { enabled: true, acceptOrders: true }, qrConfiguration: { qrOrderingEnabled: true, tableOrderingEnabled: true }, orderNumberConfiguration: { prefix: 'RB-', startingNumber: 1, resetFrequency: 'NEVER' }, taxConfiguration: { defaultTaxRate: 0 } } as never);
  await OutletSettingsModel.create({ outletId: ids.outletB1, status: 'ACTIVE', currency: 'USD', timezone: 'UTC', qrConfiguration: { qrOrderingEnabled: true, tableOrderingEnabled: true } } as never);

  await UserModel.create({ id: ids.user, organizationId: ids.organization, email: 'runtime-admin@example.com', firstName: 'Runtime', lastName: 'Admin', displayName: 'Runtime Admin', phone: null, passwordHash: await bcrypt.hash('RuntimePass123!', 10), status: 'ACTIVE' });
  await RoleModel.create({ id: ids.role, organizationId: ids.organization, name: 'Runtime Ordering Admin', code: 'RUNTIME_ORDERING_ADMIN', description: null, status: 'ACTIVE' });
  const permissions = await PermissionModel.findAll({ where: { domain: 'online-ordering', scope: 'RESTAURANT', status: 'ACTIVE' } });
  const restaurantOrderPermissions = await PermissionModel.findAll({ where: { domain: 'orders', scope: 'RESTAURANT', status: 'ACTIVE' } });
  const restaurantMenuReadPermissions = await PermissionModel.findAll({ where: { domain: 'menu-items', action: 'READ', scope: 'RESTAURANT', status: 'ACTIVE' } });
  await UserRoleAssignmentModel.create({ userId: ids.user, roleId: ids.role, scopeType: 'RESTAURANT', scopeId: ids.restaurant });
  await RolePermissionModel.bulkCreate([...permissions, ...restaurantOrderPermissions, ...restaurantMenuReadPermissions].map((permission) => ({ roleId: ids.role, permissionId: permission.id })) as never[]);
  await UserModel.bulkCreate([
    { id: ids.userB, organizationId: ids.organizationB, email: 'runtime-admin-b@example.com', firstName: 'Runtime', lastName: 'B', displayName: 'Runtime Admin B', phone: null, passwordHash: await bcrypt.hash('RuntimePassB123!', 10), status: 'ACTIVE' },
    { id: ids.userA2, organizationId: ids.organization, email: 'runtime-admin-a2@example.com', firstName: 'Runtime', lastName: 'A2', displayName: 'Runtime Admin A2', phone: null, passwordHash: await bcrypt.hash('RuntimePassA2 123!', 10), status: 'ACTIVE' },
    { id: ids.inactiveUser, organizationId: ids.organization, email: 'runtime-inactive@example.com', firstName: 'Runtime', lastName: 'Inactive', displayName: 'Runtime Inactive', phone: null, passwordHash: await bcrypt.hash('RuntimeInactive123!', 10), status: 'INACTIVE' },
    { id: ids.unauthorizedUser, organizationId: ids.organization, email: 'runtime-unauthorized@example.com', firstName: 'Runtime', lastName: 'Unauthorized', displayName: 'Runtime Unauthorized', phone: null, passwordHash: await bcrypt.hash('RuntimeUnauthorized123!', 10), status: 'ACTIVE' },
  ] as never[]);
  await RoleModel.bulkCreate([
    { id: ids.roleB, organizationId: ids.organizationB, name: 'Runtime Ordering Admin B', code: 'RUNTIME_ORDERING_ADMIN_B', description: null, status: 'ACTIVE' },
    { id: ids.roleA2, organizationId: ids.organization, name: 'Runtime Outlet A2 Admin', code: 'RUNTIME_OUTLET_A2_ADMIN', description: null, status: 'ACTIVE' },
    { id: ids.unauthorizedRole, organizationId: ids.organization, name: 'Runtime Empty Role', code: 'RUNTIME_EMPTY_ROLE', description: null, status: 'ACTIVE' },
  ] as never[]);
  const permissionsB = await PermissionModel.findAll({ where: { domain: 'online-ordering', scope: 'RESTAURANT', status: 'ACTIVE' } });
  const restaurantOrderPermissionsB = await PermissionModel.findAll({ where: { domain: 'orders', scope: 'RESTAURANT', status: 'ACTIVE' } });
  const restaurantMenuReadPermissionsB = await PermissionModel.findAll({ where: { domain: 'menu-items', action: 'READ', scope: 'RESTAURANT', status: 'ACTIVE' } });
  await UserRoleAssignmentModel.create({ userId: ids.userB, roleId: ids.roleB, scopeType: 'RESTAURANT', scopeId: ids.restaurantB });
  const outletPermissions = await PermissionModel.findAll({ where: { domain: 'online-ordering', scope: 'OUTLET', status: 'ACTIVE' } });
  const outletOrderPermissions = await PermissionModel.findAll({ where: { domain: 'orders', scope: 'OUTLET', status: 'ACTIVE' } });
  const outletMenuReadPermissions = await PermissionModel.findAll({ where: { domain: 'menu-items', action: 'READ', scope: 'OUTLET', status: 'ACTIVE' } });
  await UserRoleAssignmentModel.create({ userId: ids.userA2, roleId: ids.roleA2, scopeType: 'OUTLET', scopeId: ids.outletA2 });
  await RolePermissionModel.bulkCreate([...outletPermissions, ...outletOrderPermissions, ...outletMenuReadPermissions].map((permission) => ({ roleId: ids.roleA2, permissionId: permission.id })) as never[]);
  await RolePermissionModel.bulkCreate([...permissionsB, ...restaurantOrderPermissionsB, ...restaurantMenuReadPermissionsB].map((permission) => ({ roleId: ids.roleB, permissionId: permission.id })) as never[]);
  await UserRoleAssignmentModel.create({ userId: ids.unauthorizedUser, roleId: ids.unauthorizedRole, scopeType: 'RESTAURANT', scopeId: ids.restaurant });

  await MenuModel.create({ id: ids.menu, restaurantId: ids.restaurant, name: 'Runtime Menu', code: 'RUNTIME-MENU', description: 'Runtime menu', status: 'ACTIVE', isDefault: true, displayOrder: 1, validFrom: null, validTo: null });
  await MenuCategoryModel.bulkCreate([
    { id: ids.categoryOne, restaurantId: ids.restaurant, menuId: ids.menu, parentCategoryId: null, name: 'Mains', code: 'MAINS', description: null, imageUrl: null, displayOrder: 1, status: 'ACTIVE' },
    { id: ids.categoryTwo, restaurantId: ids.restaurant, menuId: ids.menu, parentCategoryId: null, name: 'Drinks', code: 'DRINKS', description: null, imageUrl: null, displayOrder: 2, status: 'ACTIVE' },
  ] as never[]);
  await MenuItemModel.bulkCreate([
    { id: ids.itemOne, restaurantId: ids.restaurant, menuId: ids.menu, categoryId: ids.categoryOne, sku: 'RUNTIME-1', name: 'Runtime Bowl', shortName: null, description: 'A runtime bowl', imageUrl: null, status: 'ACTIVE', itemType: 'FOOD', isVegetarian: true, isVegan: false, isAvailable: true, displayOrder: 1, preparationTimeMinutes: 10, calorieInfo: null, taxCategoryId: null },
    { id: ids.itemTwo, restaurantId: ids.restaurant, menuId: ids.menu, categoryId: ids.categoryTwo, sku: 'RUNTIME-2', name: 'Runtime Drink', shortName: null, description: 'A runtime drink', imageUrl: null, status: 'ACTIVE', itemType: 'BEVERAGE', isVegetarian: true, isVegan: true, isAvailable: true, displayOrder: 2, preparationTimeMinutes: 2, calorieInfo: null, taxCategoryId: null },
    { id: ids.itemThree, restaurantId: ids.restaurant, menuId: ids.menu, categoryId: ids.categoryOne, sku: 'RUNTIME-3', name: 'Unavailable Runtime Item', shortName: null, description: null, imageUrl: null, status: 'ACTIVE', itemType: 'FOOD', isVegetarian: false, isVegan: false, isAvailable: false, displayOrder: 3, preparationTimeMinutes: null, calorieInfo: null, taxCategoryId: null },
  ] as never[]);
  await MenuModel.create({ id: ids.menuB, restaurantId: ids.restaurantB, name: 'Runtime Menu B', code: 'RUNTIME-MENU-B', description: 'Runtime menu B', status: 'ACTIVE', isDefault: true, displayOrder: 1, validFrom: null, validTo: null });
  await MenuCategoryModel.create({ id: ids.categoryB, restaurantId: ids.restaurantB, menuId: ids.menuB, parentCategoryId: null, name: 'B Mains', code: 'B-MAINS', description: null, imageUrl: null, displayOrder: 1, status: 'ACTIVE' });
  await MenuItemModel.bulkCreate([
    { id: ids.itemB1, restaurantId: ids.restaurantB, menuId: ids.menuB, categoryId: ids.categoryB, sku: 'RUNTIME-B-1', name: 'Restaurant B Signature', shortName: null, description: 'B-only item', imageUrl: null, status: 'ACTIVE', itemType: 'FOOD', isVegetarian: false, isVegan: false, isAvailable: true, displayOrder: 1, preparationTimeMinutes: 10, calorieInfo: null, taxCategoryId: null },
    { id: ids.itemB2, restaurantId: ids.restaurantB, menuId: ids.menuB, categoryId: ids.categoryB, sku: 'RUNTIME-B-2', name: 'Restaurant B Drink', shortName: null, description: 'B-only drink', imageUrl: null, status: 'ACTIVE', itemType: 'BEVERAGE', isVegetarian: true, isVegan: true, isAvailable: true, displayOrder: 2, preparationTimeMinutes: 2, calorieInfo: null, taxCategoryId: null },
  ] as never[]);
  await MenuItemPriceModel.bulkCreate([
    { menuItemId: ids.itemB1, outletId: ids.outletB1, price: '200.00', compareAtPrice: null, currency: 'USD', effectiveFrom: null, effectiveTo: null, isDefault: true, status: 'ACTIVE' },
    { menuItemId: ids.itemB2, outletId: ids.outletB1, price: '50.00', compareAtPrice: null, currency: 'USD', effectiveFrom: null, effectiveTo: null, isDefault: true, status: 'ACTIVE' },
  ] as never[]);
  await MenuItemAvailabilityModel.create({ menuItemId: ids.itemB2, outletId: ids.outletB1, isAvailable: true, availableFrom: null, availableTo: null, reason: null } as never);
  await MenuItemPriceModel.bulkCreate([
    { menuItemId: ids.itemOne, outletId: ids.outlet, price: '100.00', compareAtPrice: null, currency: 'USD', effectiveFrom: null, effectiveTo: null, isDefault: true, status: 'ACTIVE' },
    { menuItemId: ids.itemTwo, outletId: ids.outlet, price: '25.00', compareAtPrice: null, currency: 'USD', effectiveFrom: null, effectiveTo: null, isDefault: true, status: 'ACTIVE' },
    { menuItemId: ids.itemOne, outletId: ids.outletA2, price: '110.00', compareAtPrice: null, currency: 'USD', effectiveFrom: null, effectiveTo: null, isDefault: true, status: 'ACTIVE' },
  ] as never[]);
  await ModifierGroupModel.create({ id: ids.modifierGroup, restaurantId: ids.restaurant, name: 'Runtime Extras', code: 'RUNTIME-EXTRAS', description: null, selectionType: 'MULTIPLE', minSelections: 0, maxSelections: 1, isRequired: false, displayOrder: 1, status: 'ACTIVE' });
  await ModifierModel.create({ id: ids.modifier, modifierGroupId: ids.modifierGroup, name: 'Extra Sauce', code: 'SAUCE', description: null, priceAdjustment: '10.00', displayOrder: 1, status: 'ACTIVE' });
  await MenuItemModifierGroupModel.create({ menuItemId: ids.itemOne, modifierGroupId: ids.modifierGroup, displayOrder: 1 });
  await sequelize.query('SELECT 1');
  void now;
}

describeIfRuntime('online ordering PostgreSQL HTTP runtime', () => {
  let databaseManager: DatabaseManager;
  let sequelize: Sequelize;
  let app: ReturnType<typeof createApp>;
  let accessToken: string;
  let accessTokenB: string;
  let accessTokenA2: string;
  let sessionToken: string;
  let sessionTokenA2: string;
  let sessionTokenB: string;
  let tableId: string;
  let tableIdA2: string;
  let tableIdB: string;
  let channelId: string;
  let channelIdB: string;

  beforeAll(async () => {
    const config = runtimeConfig();
    databaseManager = createDatabaseManager(config.database);
    app = createApp({ config, databaseManager });
    sequelize = databaseManager.connect()!;
    await createFixture(sequelize);

    const login = await request(app).post('/api/v1/auth/login').send({ email: 'runtime-admin@example.com', password: 'RuntimePass123!' });
    expect(login.status).toBe(200);
    accessToken = login.body.data.accessToken;

    const channel = await request(app).post('/api/v1/online-ordering/channels').set('Authorization', `Bearer ${accessToken}`).send({ restaurantId: ids.restaurant, outletId: ids.outlet, channelType: 'QR', code: 'RUNTIME-QR', name: 'Runtime QR', publicSlug: 'runtime-qr' });
    expect(channel.status).toBe(201);
    channelId = channel.body.data.id;

    const table = await request(app).post('/api/v1/online-ordering/tables').set('Authorization', `Bearer ${accessToken}`).send({ restaurantId: ids.restaurant, outletId: ids.outlet, tableCode: 'RUNTIME-T1', displayName: 'Runtime Table' });
    expect(table.status).toBe(201);
    tableId = table.body.data.id;

    const session = await request(app).post('/api/v1/public/ordering-sessions').send({ channelSlug: 'runtime-qr', tableQrToken: table.body.data.qrToken });
    expect(session.status).toBe(201);
    sessionToken = session.body.data.sessionToken;

    const channelA2 = await request(app).post('/api/v1/online-ordering/channels').set('Authorization', `Bearer ${accessToken}`).send({ restaurantId: ids.restaurant, outletId: ids.outletA2, channelType: 'QR', code: 'RUNTIME-QR-A2', name: 'Runtime QR A2', publicSlug: 'runtime-qr-a2' });
    expect(channelA2.status).toBe(201);
    const tableA2 = await request(app).post('/api/v1/online-ordering/tables').set('Authorization', `Bearer ${accessToken}`).send({ restaurantId: ids.restaurant, outletId: ids.outletA2, tableCode: 'RUNTIME-T2', displayName: 'Runtime Table A2' });
    expect(tableA2.status).toBe(201);
    tableIdA2 = tableA2.body.data.id;
    const sessionA2 = await request(app).post('/api/v1/public/ordering-sessions').send({ channelSlug: 'runtime-qr-a2', tableQrToken: tableA2.body.data.qrToken });
    expect(sessionA2.status).toBe(201);
    sessionTokenA2 = sessionA2.body.data.sessionToken;

    const loginB = await request(app).post('/api/v1/auth/login').send({ email: 'runtime-admin-b@example.com', password: 'RuntimePassB123!' });
    expect(loginB.status).toBe(200);
    accessTokenB = loginB.body.data.accessToken;
    const channelB = await request(app).post('/api/v1/online-ordering/channels').set('Authorization', `Bearer ${accessTokenB}`).send({ restaurantId: ids.restaurantB, outletId: ids.outletB1, channelType: 'QR', code: 'RUNTIME-QR-B', name: 'Runtime QR B', publicSlug: 'runtime-qr-b' });
    expect(channelB.status).toBe(201);
    channelIdB = channelB.body.data.id;
    const tableB = await request(app).post('/api/v1/online-ordering/tables').set('Authorization', `Bearer ${accessTokenB}`).send({ restaurantId: ids.restaurantB, outletId: ids.outletB1, tableCode: 'RUNTIME-TB1', displayName: 'Runtime Table B1' });
    expect(tableB.status).toBe(201);
    tableIdB = tableB.body.data.id;
    const sessionB = await request(app).post('/api/v1/public/ordering-sessions').send({ channelSlug: 'runtime-qr-b', tableQrToken: tableB.body.data.qrToken });
    expect(sessionB.status).toBe(201);
    sessionTokenB = sessionB.body.data.sessionToken;

    const loginA2 = await request(app).post('/api/v1/auth/login').send({ email: 'runtime-admin-a2@example.com', password: 'RuntimePassA2 123!' });
    expect(loginA2.status).toBe(200);
    accessTokenA2 = loginA2.body.data.accessToken;
  });

  afterAll(async () => {
    await databaseManager.close();
  });

  it('rejects unauthenticated admin requests', async () => {
    const response = await request(app).get('/api/v1/online-ordering/channels').query({ restaurantId: ids.restaurant });
    expect(response.status).toBe(401);
    expect((await request(app).get('/api/v1/auth/capabilities').query({ scopeType: 'ORGANIZATION', scopeId: ids.organization })).status).toBe(401);
    expect((await request(app).get('/api/v1/auth/capabilities')
      .query({ scopeType: 'ORGANIZATION', scopeId: ids.organization })
      .set('Authorization', 'Bearer invalid-token')).status).toBe(401);
    const expiredToken = jwt.sign(
      { userId: ids.user, organizationId: ids.organization, sessionId: '10000000-0000-4000-8000-000000000031' },
      '12345678901234567890123456789012',
      { issuer: 'restaurant-api', audience: 'restaurant-web', expiresIn: -1 },
    );
    expect((await request(app).get('/api/v1/auth/capabilities')
      .query({ scopeType: 'ORGANIZATION', scopeId: ids.organization })
      .set('Authorization', `Bearer ${expiredToken}`)).status).toBe(401);
  });

  it('returns backend-effective grants only for the authenticated user scope', async () => {
    const restaurantCapabilities = await request(app)
      .get('/api/v1/auth/capabilities')
      .query({ scopeType: 'RESTAURANT', scopeId: ids.restaurant })
      .set('Authorization', `Bearer ${accessToken}`);
    expect(restaurantCapabilities.status).toBe(200);
    expect(restaurantCapabilities.body.data.capabilities).toEqual(expect.arrayContaining([
      expect.objectContaining({ domain: 'online-ordering', scope: 'RESTAURANT' }),
    ]));
    expect(restaurantCapabilities.body.data).toMatchObject({ scopeType: 'RESTAURANT', scopeId: ids.restaurant });

    const outletCapabilities = await request(app)
      .get('/api/v1/auth/capabilities')
      .query({ scopeType: 'OUTLET', scopeId: ids.outletA2 })
      .set('Authorization', `Bearer ${accessTokenA2}`);
    expect(outletCapabilities.status).toBe(200);
    expect(outletCapabilities.body.data.capabilities).toEqual(expect.arrayContaining([
      expect.objectContaining({ domain: 'online-ordering', scope: 'OUTLET' }),
    ]));

    const siblingOutlet = await request(app)
      .get('/api/v1/auth/capabilities')
      .query({ scopeType: 'OUTLET', scopeId: ids.outlet })
      .set('Authorization', `Bearer ${accessTokenA2}`);
    expect(siblingOutlet.status).toBe(200);
    expect(siblingOutlet.body.data.capabilities).toEqual([]);

    const otherOrganization = await request(app)
      .get('/api/v1/auth/capabilities')
      .query({ scopeType: 'RESTAURANT', scopeId: ids.restaurantB })
      .set('Authorization', `Bearer ${accessToken}`);
    expect(otherOrganization.status).toBe(403);

    const manipulatedIdentity = await request(app)
      .get('/api/v1/auth/capabilities')
      .query({ scopeType: 'RESTAURANT', scopeId: ids.restaurant, userId: ids.userB })
      .set('Authorization', `Bearer ${accessToken}`);
    expect(manipulatedIdentity.status).toBe(400);
  });

  it('returns only active context hierarchies authorized by each authenticated assignment', async () => {
    const [restaurantAdmin, outletAdmin] = await Promise.all([
      request(app).get('/api/v1/auth/context-options').set('Authorization', `Bearer ${accessToken}`),
      request(app).get('/api/v1/auth/context-options').set('Authorization', `Bearer ${accessTokenA2}`),
    ]);
    expect(restaurantAdmin.status).toBe(200);
    expect(restaurantAdmin.body.data).toMatchObject({
      organizations: [expect.objectContaining({ id: ids.organization })],
      workspaces: [expect.objectContaining({ id: ids.workspace })],
      restaurants: [expect.objectContaining({ id: ids.restaurant })],
      outlets: expect.arrayContaining([
        expect.objectContaining({ id: ids.outlet }),
        expect.objectContaining({ id: ids.outletA2 }),
      ]),
    });
    expect(outletAdmin.status).toBe(200);
    expect(outletAdmin.body.data).toMatchObject({
      organizations: [expect.objectContaining({ id: ids.organization })],
      workspaces: [expect.objectContaining({ id: ids.workspace })],
      restaurants: [expect.objectContaining({ id: ids.restaurant })],
      outlets: [expect.objectContaining({ id: ids.outletA2 })],
    });
    expect(outletAdmin.body.data.outlets).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: ids.outlet })]),
    );

    const unauthorizedLogin = await request(app).post('/api/v1/auth/login')
      .send({ email: 'runtime-unauthorized@example.com', password: 'RuntimeUnauthorized123!' });
    expect(unauthorizedLogin.status).toBe(200);
    const unauthorizedOptions = await request(app).get('/api/v1/auth/context-options')
      .set('Authorization', `Bearer ${unauthorizedLogin.body.data.accessToken}`);
    expect(unauthorizedOptions.status).toBe(200);
    expect(unauthorizedOptions.body.data).toEqual({
      organizations: [],
      workspaces: [],
      restaurants: [],
      outlets: [],
    });
  });

  it('runs the authenticated POS-to-Orders lifecycle with outlet-scoped authorization and server pricing', async () => {
    const outletContext = {
      'X-Organization-Id': ids.organization,
      'X-Workspace-Id': ids.workspace,
      'X-Restaurant-Id': ids.restaurant,
      'X-Outlet-Id': ids.outletA2,
    };
    const createPayload = {
      organizationId: ids.organization,
      workspaceId: ids.workspace,
      restaurantId: ids.restaurant,
      outletId: ids.outletA2,
      orderType: 'TAKEAWAY',
      source: 'POS',
      items: [{ menuItemId: ids.itemOne, quantity: 1 }],
      discounts: [],
      payments: [],
    };

    const catalog = await request(app).get('/api/v1/menu-items')
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(outletContext)
      .query({ restaurantId: ids.restaurant, status: 'ACTIVE', isAvailable: true, pageSize: 100 });
    expect(catalog.status).toBe(200);
    expect(catalog.body.data.map((item: { id: string }) => item.id)).toContain(ids.itemOne);
    expect(catalog.body.data.map((item: { id: string }) => item.id)).not.toContain(ids.itemThree);

    const created = await request(app).post('/api/v1/orders')
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(outletContext)
      .set('Idempotency-Key', 'runtime-pos-order-a2-001')
      .send(createPayload);
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      organizationId: ids.organization,
      workspaceId: ids.workspace,
      restaurantId: ids.restaurant,
      outletId: ids.outletA2,
      orderType: 'TAKEAWAY',
      source: 'POS',
      status: 'DRAFT',
      subtotal: '110.00',
      grandTotal: '110.00',
    });
    const orderId = created.body.data.id as string;

    const replay = await request(app).post('/api/v1/orders')
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(outletContext)
      .set('Idempotency-Key', 'runtime-pos-order-a2-001')
      .send(createPayload);
    expect(replay.status).toBe(201);
    expect(replay.body.data.id).toBe(orderId);

    const conflictingReplay = await request(app).post('/api/v1/orders')
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(outletContext)
      .set('Idempotency-Key', 'runtime-pos-order-a2-001')
      .send({ ...createPayload, items: [{ menuItemId: ids.itemOne, quantity: 2 }] });
    expect(conflictingReplay.status).toBe(409);

    const list = await request(app).get('/api/v1/orders')
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(outletContext)
      .query({ restaurantId: ids.restaurant, outletId: ids.outletA2, source: 'POS' });
    expect(list.status).toBe(200);
    expect(list.body.data.map((order: { id: string }) => order.id)).toContain(orderId);

    const detail = await request(app).get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(outletContext);
    expect(detail.status).toBe(200);

    const invalidTransition = await request(app).post(`/api/v1/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(outletContext)
      .send({ toStatus: 'READY' });
    expect(invalidTransition.status).toBe(400);

    const updated = await request(app).patch(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(outletContext)
      .send({ notes: 'Updated draft', items: [{ menuItemId: ids.itemOne, quantity: 2, modifiers: [] }] });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({ notes: 'Updated draft', subtotal: '220.00', grandTotal: '220.00' });

    const placed = await request(app).post(`/api/v1/orders/${orderId}/place`)
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(outletContext)
      .send({});
    expect(placed.status).toBe(200);
    expect(placed.body.data.status).toBe('PLACED');
    const confirmed = await request(app).post(`/api/v1/orders/${orderId}/confirm`)
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(outletContext)
      .send({});
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.status).toBe('CONFIRMED');
    const preparing = await request(app).post(`/api/v1/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(outletContext)
      .send({ toStatus: 'PREPARING' });
    expect(preparing.status).toBe(200);
    const ready = await request(app).post(`/api/v1/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(outletContext)
      .send({ toStatus: 'READY' });
    expect(ready.status).toBe(200);
    const completed = await request(app).post(`/api/v1/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(outletContext)
      .send({ toStatus: 'COMPLETED' });
    expect(completed.status).toBe(200);
    expect(completed.body.data.status).toBe('COMPLETED');
  });

  it('denies context substitution, unauthorized creation, sibling-outlet access, and cross-organization access', async () => {
    const a1Context = {
      'X-Organization-Id': ids.organization,
      'X-Workspace-Id': ids.workspace,
      'X-Restaurant-Id': ids.restaurant,
      'X-Outlet-Id': ids.outlet,
    };
    const a2Context = { ...a1Context, 'X-Outlet-Id': ids.outletA2 };
    const restaurantBContext = {
      'X-Organization-Id': ids.organizationB,
      'X-Workspace-Id': ids.workspaceB,
      'X-Restaurant-Id': ids.restaurantB,
      'X-Outlet-Id': ids.outletB1,
    };

    const a1Order = await request(app).post('/api/v1/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .set(a1Context)
      .set('Idempotency-Key', 'runtime-pos-order-a1-001')
      .send({
        organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurant,
        outletId: ids.outlet, orderType: 'TAKEAWAY', source: 'POS', items: [{ menuItemId: ids.itemOne, quantity: 1 }],
      });
    expect(a1Order.status).toBe(201);

    const siblingOrder = await request(app).get(`/api/v1/orders/${a1Order.body.data.id}`)
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(a2Context);
    expect(siblingOrder.status).toBe(404);

    const crossRestaurantCreate = await request(app).post('/api/v1/orders')
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(a2Context)
      .send({
        organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurantB,
        outletId: ids.outletB1, orderType: 'TAKEAWAY', source: 'POS', items: [{ menuItemId: ids.itemB1, quantity: 1 }],
      });
    expect(crossRestaurantCreate.status).toBe(403);

    const crossOrganizationOrder = await request(app).post('/api/v1/orders')
      .set('Authorization', `Bearer ${accessTokenB}`)
      .set(restaurantBContext)
      .set('Idempotency-Key', 'runtime-pos-order-b1-001')
      .send({
        organizationId: ids.organizationB, workspaceId: ids.workspaceB, restaurantId: ids.restaurantB,
        outletId: ids.outletB1, orderType: 'TAKEAWAY', source: 'POS', items: [{ menuItemId: ids.itemB1, quantity: 1 }],
      });
    expect(crossOrganizationOrder.status).toBe(201);

    const crossOrganizationRead = await request(app).get(`/api/v1/orders/${crossOrganizationOrder.body.data.id}`)
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(a2Context);
    expect(crossOrganizationRead.status).toBe(404);

    const wrongOutletFilter = await request(app).get('/api/v1/orders')
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(a2Context)
      .query({ outletId: ids.outlet });
    expect(wrongOutletFilter.status).toBe(403);

    const wrongRestaurantCatalog = await request(app).get('/api/v1/menu-items')
      .set('Authorization', `Bearer ${accessTokenA2}`)
      .set(a2Context)
      .query({ restaurantId: ids.restaurantB });
    expect(wrongRestaurantCatalog.status).toBe(403);

    const unauthorizedLogin = await request(app).post('/api/v1/auth/login')
      .send({ email: 'runtime-unauthorized@example.com', password: 'RuntimeUnauthorized123!' });
    expect(unauthorizedLogin.status).toBe(200);
    const unauthorizedCreate = await request(app).post('/api/v1/orders')
      .set('Authorization', `Bearer ${unauthorizedLogin.body.data.accessToken}`)
      .set(a2Context)
      .send({
        organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurant,
        outletId: ids.outletA2, orderType: 'TAKEAWAY', source: 'POS', items: [{ menuItemId: ids.itemOne, quantity: 1 }],
      });
    expect(unauthorizedCreate.status).toBe(403);

    const unauthenticatedCreate = await request(app).post('/api/v1/orders').send({
      organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurant,
      outletId: ids.outletA2, orderType: 'TAKEAWAY', source: 'POS', items: [{ menuItemId: ids.itemOne, quantity: 1 }],
    });
    expect(unauthenticatedCreate.status).toBe(401);
  });

  it('rejects forged organization, workspace, restaurant, and outlet context headers', async () => {
    const requests = [
      request(app).get('/api/v1/online-ordering/channels')
        .set('X-Organization-Id', ids.organizationB),
      request(app).get('/api/v1/online-ordering/channels')
        .set('X-Workspace-Id', ids.workspaceB),
      request(app).get('/api/v1/online-ordering/channels')
        .set('X-Restaurant-Id', ids.restaurantB),
      request(app).get('/api/v1/online-ordering/channels')
        .set('X-Outlet-Id', ids.outletB1),
    ];
    const responses = await Promise.all(requests.map((call) =>
      call.set('Authorization', `Bearer ${accessToken}`).query({ restaurantId: ids.restaurant }),
    ));

    expect(responses.map((response) => response.status)).toEqual([403, 403, 403, 403]);
  });

  it('verifies the live admin authentication and authorization matrix', async () => {
    expect((await request(app).get('/api/v1/online-ordering/channels').set('Authorization', 'Bearer')).status).toBe(401);
    expect((await request(app).get('/api/v1/online-ordering/channels').set('Authorization', 'Bearer invalid-jwt')).status).toBe(401);
    const expiredToken = jwt.sign({ userId: ids.user, organizationId: ids.organization, sessionId: '10000000-0000-4000-8000-000000000031' }, '12345678901234567890123456789012', { issuer: 'restaurant-api', audience: 'restaurant-web', expiresIn: -1 });
    expect((await request(app).get('/api/v1/online-ordering/channels').set('Authorization', `Bearer ${expiredToken}`)).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/login').send({ email: 'runtime-inactive@example.com', password: 'RuntimeInactive123!' })).status).toBe(403);

    const unauthorizedLogin = await request(app).post('/api/v1/auth/login').send({ email: 'runtime-unauthorized@example.com', password: 'RuntimeUnauthorized123!' });
    expect(unauthorizedLogin.status).toBe(200);
    expect((await request(app).get('/api/v1/online-ordering/channels').set('Authorization', `Bearer ${unauthorizedLogin.body.data.accessToken}`).query({ restaurantId: ids.restaurant })).status).toBe(403);
    expect((await request(app).get('/api/v1/online-ordering/channels').set('Authorization', `Bearer ${accessToken}`).query({ restaurantId: ids.restaurant })).status).toBe(200);
    expect((await request(app).get('/api/v1/online-ordering/channels').set('Authorization', `Bearer ${accessTokenB}`).query({ restaurantId: ids.restaurant })).status).toBe(403);
    expect((await request(app).get('/api/v1/online-ordering/channels').set('Authorization', `Bearer ${accessTokenA2}`).query({ restaurantId: ids.restaurant })).status).toBe(403);
    expect((await request(app).get('/api/v1/online-ordering/channels').set('Authorization', `Bearer ${accessTokenB}`).query({ restaurantId: ids.restaurantB })).status).toBe(200);
    expect((await request(app).patch(`/api/v1/online-ordering/channels/${channelId}`).set('Authorization', `Bearer ${accessTokenB}`).send({ name: 'Should Reject' })).status).toBe(403);
    expect((await request(app).patch(`/api/v1/online-ordering/tables/${tableId}`).set('Authorization', `Bearer ${accessTokenB}`).send({ displayName: 'Should Reject' })).status).toBe(403);
    expect((await request(app).post('/api/v1/online-ordering/channels').set('Authorization', `Bearer ${accessTokenB}`).send({ restaurantId: ids.restaurant, outletId: ids.outlet, channelType: 'QR', code: 'ILLEGAL', name: 'Should Reject' })).status).toBe(403);
    const [successfulCrossTenantAudit] = await sequelize.query(`SELECT count(*)::int AS count FROM audit_logs WHERE actor_user_id = '${ids.userB}' AND restaurant_id = '${ids.restaurant}' AND resource_id = '${channelId}' AND status = 'SUCCESS'`);
    expect((successfulCrossTenantAudit as Array<{ count: number }>)[0].count).toBe(0);
  });

  it('retrieves the Catalog-backed menu through the real public HTTP route', async () => {
    const response = await request(app).get(`/api/v1/public/ordering-sessions/${sessionToken}/menu`).query({ restaurantId: '10000000-0000-4000-8000-000000000099', outletId: '10000000-0000-4000-8000-000000000098' });
    expect(response.status).toBe(200);
    expect(response.body.data.menu.id).toBe(ids.menu);
    expect(response.body.data.items.map((item: { id: string }) => item.id)).toContain(ids.itemOne);
    expect(response.body.data.items.map((item: { id: string }) => item.id)).not.toContain(ids.itemThree);
    expect(response.body.data.items[0].modifierGroups[0].modifiers[0].id).toBe(ids.modifier);
  });

  it('keeps public menu responses isolated across A1, A2, and B1 sessions', async () => {
    const menuA1 = await request(app).get(`/api/v1/public/ordering-sessions/${sessionToken}/menu`);
    const menuA2 = await request(app).get(`/api/v1/public/ordering-sessions/${sessionTokenA2}/menu`);
    const menuB1 = await request(app).get(`/api/v1/public/ordering-sessions/${sessionTokenB}/menu`);
    const idsA1 = menuA1.body.data.items.map((item: { id: string }) => item.id);
    const idsA2 = menuA2.body.data.items.map((item: { id: string }) => item.id);
    const idsB1 = menuB1.body.data.items.map((item: { id: string }) => item.id);
    expect(idsA1).not.toContain(ids.itemB1);
    expect(idsA1).not.toContain(ids.itemB2);
    expect(idsA2).not.toContain(ids.itemB1);
    expect(idsA2).not.toContain(ids.itemB2);
    expect(idsB1).toEqual(expect.arrayContaining([ids.itemB1, ids.itemB2]));
    expect(idsB1).not.toContain(ids.itemOne);
  });

  it('creates one persisted QR order and replays the same idempotent request', async () => {
    const existingIdempotencyKeys = await OrderIdempotencyKeyModel.count({ where: { restaurantId: ids.restaurant, outletId: ids.outlet } });
    const manipulated = await request(app).post(`/api/v1/public/ordering-sessions/${sessionToken}/orders`).send({ items: [{ menuItemId: ids.itemOne, quantity: 1 }], subtotal: '1.00', grandTotal: '1.00' });
    expect(manipulated.status).toBe(400);
    const payload = { items: [{ menuItemId: ids.itemOne, quantity: 1, modifiers: [{ modifierId: ids.modifier, quantity: 1 }] }] };
    const first = await request(app).post(`/api/v1/public/ordering-sessions/${sessionToken}/orders`).set('Idempotency-Key', 'runtime-key-001').send(payload);
    expect(first.status).toBe(201);
    const second = await request(app).post(`/api/v1/public/ordering-sessions/${sessionToken}/orders`).set('Idempotency-Key', 'runtime-key-001').send(payload);
    expect(second.status).toBe(201);
    expect(second.body.data.id).toBe(first.body.data.id);
    expect(first.body.data.grandTotal).toBe('110.00');

    const stored = await OrderModel.findByPk(first.body.data.id);
    expect(stored?.restaurantId).toBe(ids.restaurant);
    expect(stored?.outletId).toBe(ids.outlet);
    expect(stored?.orderingSessionId).toBe((await OrderingSessionModel.findOne({ where: { sessionToken } }))?.id);
    expect(stored?.source).toBe('QR');
    expect(stored?.orderType).toBe('QR_ORDER');
    expect(await OrderItemModel.count({ where: { orderId: first.body.data.id } })).toBe(1);
    expect(await OrderIdempotencyKeyModel.count({ where: { restaurantId: ids.restaurant, outletId: ids.outlet } })).toBe(existingIdempotencyKeys + 1);
  });

  it('isolates the same external idempotency key across ordering sessions', async () => {
    const secondSession = await request(app).post('/api/v1/public/ordering-sessions').send({ channelSlug: 'runtime-qr' });
    expect(secondSession.status).toBe(201);
    const secondOrder = await request(app).post(`/api/v1/public/ordering-sessions/${secondSession.body.data.sessionToken}/orders`).set('Idempotency-Key', 'runtime-key-001').send({ items: [{ menuItemId: ids.itemTwo, quantity: 1 }] });
    expect(secondOrder.status).toBe(201);
    expect(secondOrder.body.data.id).not.toBe((await OrderModel.findOne({ order: [['createdAt', 'ASC']] }))?.id);
  });

  it('rejects inactive channels, inactive QR tables, invalid tokens, and client scope fields', async () => {
    const channelUpdate = await request(app).patch(`/api/v1/online-ordering/channels/${channelId}`).set('Authorization', `Bearer ${accessToken}`).send({ status: 'INACTIVE' });
    expect(channelUpdate.status).toBe(200);
    expect((await request(app).post('/api/v1/public/ordering-sessions').send({ channelSlug: 'runtime-qr' })).status).toBe(400);
    await request(app).patch(`/api/v1/online-ordering/channels/${channelId}`).set('Authorization', `Bearer ${accessToken}`).send({ status: 'ACTIVE' });

    const tableUpdate = await request(app).patch(`/api/v1/online-ordering/tables/${tableId}`).set('Authorization', `Bearer ${accessToken}`).send({ status: 'INACTIVE' });
    expect(tableUpdate.status).toBe(200);
    expect((await request(app).post('/api/v1/public/ordering-sessions').send({ channelSlug: 'runtime-qr', tableQrToken: tableUpdate.body.data.qrToken })).status).toBe(404);
    await request(app).patch(`/api/v1/online-ordering/tables/${tableId}`).set('Authorization', `Bearer ${accessToken}`).send({ status: 'ACTIVE' });

    expect((await request(app).get('/api/v1/public/ordering-sessions/not-a-real-token/menu')).status).toBe(400);
    expect((await request(app).post(`/api/v1/public/ordering-sessions/${sessionToken}/orders`).send({ restaurantId: '10000000-0000-4000-8000-000000000099', outletId: '10000000-0000-4000-8000-000000000098', items: [{ menuItemId: ids.itemTwo, quantity: 1 }] })).status).toBe(400);
    const beforeOrders = await OrderModel.count({ where: { restaurantId: ids.restaurantB } });
    expect((await request(app).post(`/api/v1/public/ordering-sessions/${sessionToken}/orders`).send({ restaurantId: ids.restaurantB, outletId: ids.outletB1, items: [{ menuItemId: ids.itemB1, quantity: 1 }] })).status).toBe(400);
    expect(await OrderModel.count({ where: { restaurantId: ids.restaurantB } })).toBe(beforeOrders);
  });

  it('handles ten concurrent public orders without duplicate order numbers', async () => {
    const results = await Promise.all(Array.from({ length: 10 }, (_value, index) => request(app).post(`/api/v1/public/ordering-sessions/${sessionToken}/orders`).set('Idempotency-Key', `runtime-concurrent-${index}`).send({ items: [{ menuItemId: ids.itemTwo, quantity: 1 }] })));
    expect(results.map((result) => result.status === 201 ? 201 : { status: result.status, error: result.body.error })).toEqual(Array(10).fill(201));
    const orderIds = results.map((result) => result.body.data.id);
    const orderNumbers = results.map((result) => result.body.data.orderNumber);
    expect(new Set(orderIds).size).toBe(10);
    expect(new Set(orderNumbers).size).toBe(10);
  });

  it('rolls back order, item, and idempotency writes after a controlled database failure', async () => {
    await sequelize.query(`CREATE OR REPLACE FUNCTION runtime_force_order_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.notes = 'ROLLBACK' THEN RAISE EXCEPTION 'runtime rollback'; END IF; RETURN NEW; END; $$;`);
    await sequelize.query('CREATE TRIGGER runtime_force_order_failure_trigger BEFORE INSERT ON orders FOR EACH ROW EXECUTE FUNCTION runtime_force_order_failure();');
    const beforeOrders = await OrderModel.count();
    const beforeItems = await OrderItemModel.count();
    const beforeIdempotency = await OrderIdempotencyKeyModel.count();
    try {
      const response = await request(app).post(`/api/v1/public/ordering-sessions/${sessionToken}/orders`).set('Idempotency-Key', 'runtime-rollback-001').send({ notes: 'ROLLBACK', items: [{ menuItemId: ids.itemTwo, quantity: 1 }] });
      expect(response.status).toBe(503);
    } finally {
      await sequelize.query('DROP TRIGGER runtime_force_order_failure_trigger ON orders;');
      await sequelize.query('DROP FUNCTION runtime_force_order_failure();');
    }
    expect(await OrderModel.count()).toBe(beforeOrders);
    expect(await OrderItemModel.count()).toBe(beforeItems);
    expect(await OrderIdempotencyKeyModel.count()).toBe(beforeIdempotency);
  });

  it('rejects a different payload for the same idempotency key and expired sessions', async () => {
    const conflict = await request(app).post(`/api/v1/public/ordering-sessions/${sessionToken}/orders`).set('Idempotency-Key', 'runtime-key-001').send({ items: [{ menuItemId: ids.itemTwo, quantity: 1 }] });
    expect(conflict.status).toBe(409);

    await OrderingSessionModel.update({ expiresAt: new Date(Date.now() - 1000) }, { where: { sessionToken } });
    expect((await request(app).get(`/api/v1/public/ordering-sessions/${sessionToken}/menu`)).status).toBe(400);
    expect((await request(app).post(`/api/v1/public/ordering-sessions/${sessionToken}/orders`).set('Idempotency-Key', 'runtime-key-001').send({ items: [{ menuItemId: ids.itemOne, quantity: 1 }] })).status).toBe(400);
  });

  it('persists session ownership and does not expose tokens in audit metadata', async () => {
    const session = await OrderingSessionModel.findOne({ where: { sessionToken } });
    expect(session?.restaurantId).toBe(ids.restaurant);
    expect(session?.outletId).toBe(ids.outlet);
    expect(session?.channelId).toBe(channelId);
    expect(session?.tableId).toBe(tableId);
    const [rows] = await sequelize.query("SELECT metadata::text FROM audit_logs WHERE metadata::text LIKE '%runtime%' ORDER BY \"createdAt\" DESC");
    expect(JSON.stringify(rows)).not.toContain(sessionToken);
  });
});

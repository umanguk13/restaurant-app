import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Sequelize } from 'sequelize';
import { createApp } from '../../src/app';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { AppConfig } from '../../src/config/app.config';
import { OrganizationModel, WorkspaceModel, RestaurantModel } from '../../src/modules/tenancy/infrastructure/models';
import { UserModel, RoleModel, PermissionModel, UserRoleAssignmentModel, RolePermissionModel } from '../../src/modules/access/infrastructure/models';
import { AuditLogModel } from '../../src/modules/audit/infrastructure/models';
import { CustomerModel, CustomerAddressModel } from '../../src/modules/customers/infrastructure/models';

const describeIfRuntime = process.env.CUSTOMERS_RUNTIME === '1' ? describe : describe.skip;
const ids = { orgA: '20000000-0000-4000-8000-000000000001', workspaceA: '20000000-0000-4000-8000-000000000002', restaurantA: '20000000-0000-4000-8000-000000000003', orgB: '20000000-0000-4000-8000-000000000004', workspaceB: '20000000-0000-4000-8000-000000000005', restaurantB: '20000000-0000-4000-8000-000000000006', userA: '20000000-0000-4000-8000-000000000007', userB: '20000000-0000-4000-8000-000000000008', roleA: '20000000-0000-4000-8000-000000000009', roleB: '20000000-0000-4000-8000-000000000010', inactiveUser: '20000000-0000-4000-8000-000000000011' };

function config(): AppConfig { return { serviceName: 'restaurant-api', serviceVersion: '1.0.0', environment: 'test', host: '127.0.0.1', port: 3000, apiPrefix: '/api', apiVersion: 'v1', corsOrigin: ['http://localhost:4200'], corsCredentials: true, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent', auth: { passwordSaltRounds: 10, accessSecret: '12345678901234567890123456789012', refreshSecret: 'abcdefghijklmnopqrstuvwxyz123456', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' }, database: { enabled: true, host: process.env.DB_HOST ?? 'localhost', port: Number(process.env.DB_PORT ?? 55432), name: process.env.DB_NAME ?? 'restaurant_customers_035', user: process.env.DB_USER ?? 'postgres', password: process.env.DB_PASSWORD ?? '', poolMax: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 } }; }

async function fixture(sequelize: Sequelize): Promise<void> {
  await OrganizationModel.bulkCreate([{ id: ids.orgA, name: 'Customer Org A', code: 'CUST-A', status: 'ACTIVE' }, { id: ids.orgB, name: 'Customer Org B', code: 'CUST-B', status: 'ACTIVE' }]);
  await WorkspaceModel.bulkCreate([{ id: ids.workspaceA, organizationId: ids.orgA, name: 'Customer Workspace A', code: 'CUST-A', status: 'ACTIVE' }, { id: ids.workspaceB, organizationId: ids.orgB, name: 'Customer Workspace B', code: 'CUST-B', status: 'ACTIVE' }]);
  await RestaurantModel.bulkCreate([{ id: ids.restaurantA, workspaceId: ids.workspaceA, name: 'Customer Restaurant A', code: 'CUST-A', legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' }, { id: ids.restaurantB, workspaceId: ids.workspaceB, name: 'Customer Restaurant B', code: 'CUST-B', legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' }]);
  await UserModel.bulkCreate([{ id: ids.userA, organizationId: ids.orgA, email: 'customer-a@example.com', firstName: 'Customer', lastName: 'A', displayName: 'Customer A', phone: null, passwordHash: await bcrypt.hash('CustomerA123!', 10), status: 'ACTIVE' }, { id: ids.userB, organizationId: ids.orgB, email: 'customer-b@example.com', firstName: 'Customer', lastName: 'B', displayName: 'Customer B', phone: null, passwordHash: await bcrypt.hash('CustomerB123!', 10), status: 'ACTIVE' }, { id: ids.inactiveUser, organizationId: ids.orgA, email: 'customer-inactive@example.com', firstName: 'Customer', lastName: 'Inactive', displayName: 'Customer Inactive', phone: null, passwordHash: await bcrypt.hash('Inactive123!', 10), status: 'ACTIVE' }]);
  await RoleModel.bulkCreate([{ id: ids.roleA, organizationId: ids.orgA, name: 'Customer Manager A', code: 'CUST-MANAGER-A', description: null, status: 'ACTIVE' }, { id: ids.roleB, organizationId: ids.orgB, name: 'Customer Manager B', code: 'CUST-MANAGER-B', description: null, status: 'ACTIVE' }]);
  const permissions = await PermissionModel.findAll({ where: { domain: ['customers', 'customer-addresses', 'customer-orders'], scope: 'RESTAURANT', status: 'ACTIVE' } });
  await UserRoleAssignmentModel.bulkCreate([{ userId: ids.userA, roleId: ids.roleA, scopeType: 'RESTAURANT', scopeId: ids.restaurantA }, { userId: ids.userB, roleId: ids.roleB, scopeType: 'RESTAURANT', scopeId: ids.restaurantB }]);
  await RolePermissionModel.bulkCreate(permissions.flatMap((permission) => [{ roleId: ids.roleA, permissionId: permission.id }, { roleId: ids.roleB, permissionId: permission.id }]) as never[]);
  await sequelize.query('SELECT 1');
}

describeIfRuntime('customers PostgreSQL HTTP runtime', () => {
  let manager: DatabaseManager;
  let sequelize: Sequelize;
  let app: ReturnType<typeof createApp>;
  let tokenA: string;
  let tokenB: string;
  let tokenInactive: string;
  const headersA = { 'x-organization-id': ids.orgA, 'x-workspace-id': ids.workspaceA, 'x-restaurant-id': ids.restaurantA };
  const headersB = { 'x-organization-id': ids.orgB, 'x-workspace-id': ids.workspaceB, 'x-restaurant-id': ids.restaurantB };

  beforeAll(async () => { manager = createDatabaseManager(config().database); app = createApp({ config: config(), databaseManager: manager }); sequelize = manager.connect()!; await fixture(sequelize); const loginA = await request(app).post('/api/v1/auth/login').send({ email: 'customer-a@example.com', password: 'CustomerA123!' }); const loginB = await request(app).post('/api/v1/auth/login').send({ email: 'customer-b@example.com', password: 'CustomerB123!' }); const loginInactive = await request(app).post('/api/v1/auth/login').send({ email: 'customer-inactive@example.com', password: 'Inactive123!' }); expect(loginA.status).toBe(200); expect(loginB.status).toBe(200); expect(loginInactive.status).toBe(200); tokenA = loginA.body.data.accessToken; tokenB = loginB.body.data.accessToken; tokenInactive = loginInactive.body.data.accessToken; await UserModel.update({ status: 'INACTIVE' }, { where: { id: ids.inactiveUser } }); });
  afterAll(async () => { await manager.close(); });

  it('creates customers with server numbers and rejects unauthenticated/scope override access', async () => { expect((await request(app).get('/api/v1/customers').set(headersA)).status).toBe(401); const auth = { ...headersA, Authorization: `Bearer ${tokenA}` }; const manipulated = await request(app).post('/api/v1/customers').set(auth).send({ organizationId: ids.orgB, workspaceId: ids.workspaceB, restaurantId: ids.restaurantB, customerNumber: 'ATTACK', firstName: 'Ada', lastName: 'A' }); expect(manipulated.status).toBe(400); const response = await request(app).post('/api/v1/customers').set(auth).send({ firstName: 'Ada', lastName: 'A', email: 'ADA@EXAMPLE.COM' }); expect(response.status).toBe(201); expect(response.body.data.customerNumber).toBe('CUS-000001'); expect(response.body.data.restaurantId).toBe(ids.restaurantA); });

  it('rejects malformed, invalid, expired, and inactive authentication on Customer routes', async () => { const path = '/api/v1/customers'; expect((await request(app).get(path).set('Authorization', 'Bearer')).status).toBe(401); expect((await request(app).get(path).set('Authorization', 'Bearer invalid')).status).toBe(401); const expired = jwt.sign({ userId: ids.userA, organizationId: ids.orgA, sessionId: '20000000-0000-4000-8000-000000000099' }, config().auth.accessSecret, { issuer: config().auth.issuer, audience: config().auth.audience, expiresIn: -1 }); expect((await request(app).get(path).set('Authorization', `Bearer ${expired}`).set(headersA)).status).toBe(401); expect((await request(app).get(path).set({ ...headersA, Authorization: `Bearer ${tokenInactive}` })).status).toBe(403); });

  it('supports address CRUD and enforces one default address', async () => { const customer = await CustomerModel.findOne({ where: { restaurantId: ids.restaurantA } }); const auth = { ...headersA, Authorization: `Bearer ${tokenA}` }; const first = await request(app).post(`/api/v1/customers/${customer!.id}/addresses`).set(auth).send({ addressLine1: 'One Main', city: 'City', country: 'US', isDefault: true }); const second = await request(app).post(`/api/v1/customers/${customer!.id}/addresses`).set(auth).send({ addressLine1: 'Two Main', city: 'City', country: 'US', isDefault: true }); expect(first.status).toBe(201); expect(second.status).toBe(201); expect(await CustomerAddressModel.count({ where: { customerId: customer!.id, isDefault: true } })).toBe(1); expect((await request(app).get(`/api/v1/customers/${customer!.id}/addresses`).set(auth)).status).toBe(200); });

  it('isolates customers and addresses across restaurants and supports search/deactivation', async () => { const authA = { ...headersA, Authorization: `Bearer ${tokenA}` }; const authB = { ...headersB, Authorization: `Bearer ${tokenB}` }; const customerB = await request(app).post('/api/v1/customers').set(authB).send({ firstName: 'B-only', lastName: 'Customer' }); expect(customerB.status).toBe(201); const addressB = await request(app).post(`/api/v1/customers/${customerB.body.data.id}/addresses`).set(authB).send({ addressLine1: 'B Main', city: 'B City', country: 'US', isDefault: true }); expect(addressB.status).toBe(201); expect((await request(app).get(`/api/v1/customers/${customerB.body.data.id}`).set(authA)).status).toBe(403); expect((await request(app).get(`/api/v1/customers/${customerB.body.data.id}/addresses`).set(authA)).status).toBe(403); expect((await request(app).post(`/api/v1/customers/${customerB.body.data.id}/addresses`).set(authA).send({ addressLine1: 'Attack', city: 'A City', country: 'US' })).status).toBe(403); expect((await request(app).patch(`/api/v1/customers/${customerB.body.data.id}/addresses/${addressB.body.data.id}`).set(authA).send({ label: 'Attack' })).status).toBe(403); expect((await request(app).delete(`/api/v1/customers/${customerB.body.data.id}/addresses/${addressB.body.data.id}`).set(authA)).status).toBe(403); expect((await request(app).get('/api/v1/customers').set(authA).query({ search: 'B-only' })).body.data).toHaveLength(0); const deactivated = await request(app).delete(`/api/v1/customers/${customerB.body.data.id}`).set(authB); expect(deactivated.status).toBe(200); expect((await CustomerModel.findByPk(customerB.body.data.id))?.status).toBe('INACTIVE'); });

  it('creates ten concurrent customers with unique numbers', async () => { const auth = { ...headersA, Authorization: `Bearer ${tokenA}` }; const responses = await Promise.all(Array.from({ length: 10 }, (_value, index) => request(app).post('/api/v1/customers').set(auth).send({ firstName: `Concurrent${index}`, lastName: 'Customer' }))); expect(responses.map((response) => response.status === 201 ? 201 : { status: response.status, error: response.body.error })).toEqual(Array(10).fill(201)); const numbers = responses.map((response) => response.body.data.customerNumber); expect(new Set(numbers).size).toBe(10); });

  it('rolls back customer, counter, and audit writes after a forced transaction failure', async () => { const auth = { ...headersA, Authorization: `Bearer ${tokenA}` }; const beforeCustomers = await CustomerModel.count({ where: { restaurantId: ids.restaurantA } }); const beforeAudits = await AuditLogModel.count({ where: { domain: 'CUSTOMER', action: 'CREATE' } }); const beforeCounter = (await sequelize.query('SELECT current_number FROM customer_number_counters WHERE restaurant_id = :restaurantId', { replacements: { restaurantId: ids.restaurantA }, type: 'SELECT' }) as Array<{ current_number: number }>)[0].current_number; process.env.CUSTOMERS_FORCE_CREATE_FAILURE = '1'; try { const failed = await request(app).post('/api/v1/customers').set(auth).send({ firstName: 'Rollback', lastName: 'Customer' }); expect(failed.status).toBe(503); } finally { delete process.env.CUSTOMERS_FORCE_CREATE_FAILURE; } expect(await CustomerModel.count({ where: { restaurantId: ids.restaurantA } })).toBe(beforeCustomers); expect(await AuditLogModel.count({ where: { domain: 'CUSTOMER', action: 'CREATE' } })).toBe(beforeAudits); const afterCounter = (await sequelize.query('SELECT current_number FROM customer_number_counters WHERE restaurant_id = :restaurantId', { replacements: { restaurantId: ids.restaurantA }, type: 'SELECT' }) as Array<{ current_number: number }>)[0].current_number; expect(afterCounter).toBe(beforeCounter); const recovered = await request(app).post('/api/v1/customers').set(auth).send({ firstName: 'Recovered', lastName: 'Customer' }); expect(recovered.status).toBe(201); expect(recovered.body.data.customerNumber).toBe(`CUS-${String(beforeCounter + 1).padStart(6, '0')}`); });

  it('paginates restaurant-scoped order history under its independent capability', async () => {
    const customer = await CustomerModel.findOne({ where: { restaurantId: ids.restaurantA } });
    expect(customer).not.toBeNull();
    const auth = { ...headersA, Authorization: `Bearer ${tokenA}` };
    const history = await request(app).get(`/api/v1/customers/${customer!.id}/orders`).set(auth).query({ page: 1, pageSize: 10 });
    expect(history.status).toBe(200);
    expect(history.body).toMatchObject({
      data: [],
      pagination: { page: 1, pageSize: 10, total: 0, totalPages: 1 },
    });

    const customerRead = await PermissionModel.findOne({
      where: { domain: 'customers', action: 'READ', scope: 'RESTAURANT', status: 'ACTIVE' },
    });
    const customerReadAssignment = await RolePermissionModel.findOne({
      where: { roleId: ids.roleA, permissionId: customerRead!.id },
    });
    expect(customerReadAssignment).not.toBeNull();
    await customerReadAssignment!.destroy();
    try {
      const stillAllowedHistory = await request(app).get(`/api/v1/customers/${customer!.id}/orders`).set(auth);
      const deniedCustomerProfile = await request(app).get(`/api/v1/customers/${customer!.id}`).set(auth);
      expect(stillAllowedHistory.status).toBe(200);
      expect(deniedCustomerProfile.status).toBe(403);
    } finally {
      await customerReadAssignment!.restore();
    }
  });

  it('persists audit records and no cross-tenant customer data', async () => { const count = await AuditLogModel.count({ where: { domain: 'CUSTOMER' } }); expect(count).toBeGreaterThan(0); const customerRows = await CustomerModel.findAll({ where: { restaurantId: ids.restaurantA } }); expect(customerRows.every((customer) => customer.organizationId === ids.orgA && customer.workspaceId === ids.workspaceA)).toBe(true); });

  it('searches a full customer name across first and last name fields', async () => {
    const auth = { ...headersA, Authorization: `Bearer ${tokenA}` };
    const response = await request(app).get('/api/v1/customers').set(auth).query({ search: 'Ada A' });
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(expect.arrayContaining([expect.objectContaining({ firstName: 'Ada', lastName: 'A' })]));
    expect(response.body.pagination.total).toBe(1);
  });
});

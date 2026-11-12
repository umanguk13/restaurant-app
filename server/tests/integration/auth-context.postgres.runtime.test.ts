import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { randomUUID } from 'crypto';
import { createApp } from '../../src/app';
import { AppConfig } from '../../src/config/app.config';
import { createDatabaseConfig } from '../../src/config/database.config';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { OrganizationModel, OutletModel, RestaurantModel, WorkspaceModel } from '../../src/modules/tenancy/infrastructure/models';
import { OutletSettingsModel, RestaurantSettingsModel } from '../../src/modules/restaurant-admin/infrastructure/models';
import { CustomerModel } from '../../src/modules/customers/infrastructure/models';
import { AuditLogModel } from '../../src/modules/audit/infrastructure/models';
import {
  PermissionModel,
  RoleModel,
  RolePermissionModel,
  UserModel,
  UserRoleAssignmentModel,
} from '../../src/modules/access/infrastructure/models';

const acceptance = process.env.AUTH_CONTEXT_RUNTIME === '1' ? describe : describe.skip;
const password = 'Prompt051r!Acceptance2026';
const accessSecret = 'auth-context-runtime-access-secret-2026';
const refreshSecret = 'auth-context-runtime-refresh-secret-2026';
const identity = {
  organizationA: randomUUID(),
  workspaceA: randomUUID(),
  restaurantA: randomUUID(),
  restaurantA2: randomUUID(),
  outletA1: randomUUID(),
  outletA2: randomUUID(),
  outletA3: randomUUID(),
  organizationB: randomUUID(),
  workspaceB: randomUUID(),
  restaurantB: randomUUID(),
  outletB1: randomUUID(),
};

const users = {
  adminA: { id: randomUUID(), roleId: randomUUID(), email: '051r-admin-a@example.com' },
  outletA1: { id: randomUUID(), roleId: randomUUID(), email: '051r-outlet-a1@example.com' },
  outletA2: { id: randomUUID(), roleId: randomUUID(), email: '051r-outlet-a2@example.com' },
  restricted: { id: randomUUID(), roleId: randomUUID(), email: '051r-restricted@example.com' },
  adminB: { id: randomUUID(), roleId: randomUUID(), email: '051r-admin-b@example.com' },
  restaurantA: { id: randomUUID(), roleId: randomUUID(), email: '051r-restaurant-a@example.com' },
  inactive: { id: randomUUID(), roleId: randomUUID(), email: '051r-inactive@example.com' },
};

function config(): AppConfig {
  return {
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
      accessSecret,
      refreshSecret,
      issuer: 'restaurant-api',
      audience: 'restaurant-web',
      accessTokenExpiresIn: '15m',
      refreshTokenExpiresIn: '30d',
    },
    database: createDatabaseConfig(process.env),
  };
}

acceptance('051-R PostgreSQL auth, capability, and tenant acceptance', () => {
  jest.setTimeout(120_000);

  let manager: DatabaseManager;
  let app: ReturnType<typeof createApp>;
  let adminTokenA: string;
  let outletA1Token: string;
  let outletA2Token: string;
  let restrictedToken: string;
  let adminTokenB: string;
  let restaurantAToken: string;

  beforeAll(async () => {
    const runtimeConfig = config();
    if (!runtimeConfig.database.enabled) {
      throw new Error('Auth-context acceptance requires a configured PostgreSQL database.');
    }
    manager = createDatabaseManager(runtimeConfig.database);
    await manager.authenticate();
    app = createApp({ config: runtimeConfig, databaseManager: manager });
    await seedFixture();

    adminTokenA = await login(users.adminA.email);
    outletA1Token = await login(users.outletA1.email);
    outletA2Token = await login(users.outletA2.email);
    restrictedToken = await login(users.restricted.email);
    adminTokenB = await login(users.adminB.email);
    restaurantAToken = await login(users.restaurantA.email);
  });

  afterAll(async () => {
    if (manager) await manager.close();
  });

  it('authenticates all active users and returns only their assigned contexts and effective grants', async () => {
    const cases = [
      {
        name: 'Restaurant A administrator',
        user: users.adminA,
        token: () => adminTokenA,
        scope: { scopeType: 'RESTAURANT', scopeId: identity.restaurantA },
        organizationId: identity.organizationA,
        restaurantIds: [identity.restaurantA, identity.restaurantA2],
        outletIds: [identity.outletA1, identity.outletA2, identity.outletA3],
        restaurantBoundRestaurantId: null,
        expectedCapability: { domain: 'outlets', action: 'READ', scope: 'RESTAURANT' },
      },
      {
        name: 'Outlet A1 user',
        user: users.outletA1,
        token: () => outletA1Token,
        scope: { scopeType: 'OUTLET', scopeId: identity.outletA1 },
        organizationId: identity.organizationA,
        restaurantIds: [identity.restaurantA],
        outletIds: [identity.outletA1],
        restaurantBoundRestaurantId: identity.restaurantA,
        expectedCapability: { domain: 'outlets', action: 'READ', scope: 'OUTLET' },
      },
      {
        name: 'Outlet A2 user',
        user: users.outletA2,
        token: () => outletA2Token,
        scope: { scopeType: 'OUTLET', scopeId: identity.outletA2 },
        organizationId: identity.organizationA,
        restaurantIds: [identity.restaurantA],
        outletIds: [identity.outletA2],
        restaurantBoundRestaurantId: identity.restaurantA,
        expectedCapability: { domain: 'outlets', action: 'READ', scope: 'OUTLET' },
      },
      {
        name: 'Restricted Restaurant A user',
        user: users.restricted,
        token: () => restrictedToken,
        scope: { scopeType: 'OUTLET', scopeId: identity.outletA1 },
        organizationId: identity.organizationA,
        restaurantIds: [identity.restaurantA],
        outletIds: [identity.outletA1],
        restaurantBoundRestaurantId: identity.restaurantA,
        expectedCapability: { domain: 'settings', action: 'READ', scope: 'OUTLET' },
      },
      {
        name: 'Restaurant B administrator',
        user: users.adminB,
        token: () => adminTokenB,
        scope: { scopeType: 'RESTAURANT', scopeId: identity.restaurantB },
        organizationId: identity.organizationB,
        restaurantIds: [identity.restaurantB],
        outletIds: [identity.outletB1],
        restaurantBoundRestaurantId: null,
        expectedCapability: { domain: 'outlets', action: 'READ', scope: 'RESTAURANT' },
      },
      {
        name: 'Restaurant A scoped administrator',
        user: users.restaurantA,
        token: () => restaurantAToken,
        scope: { scopeType: 'RESTAURANT', scopeId: identity.restaurantA },
        organizationId: identity.organizationA,
        restaurantIds: [identity.restaurantA],
        outletIds: [identity.outletA1, identity.outletA2],
        restaurantBoundRestaurantId: identity.restaurantA,
        expectedCapability: { domain: 'settings', action: 'UPDATE', scope: 'RESTAURANT' },
      },
    ];

    for (const item of cases) {
      const authorization = `Bearer ${item.token()}`;
      const currentUser = await request(app).get('/api/v1/auth/me').set('Authorization', authorization);
      expect(currentUser.status).toBe(200);
      expect(currentUser.body.data).toMatchObject({ id: item.user.id, status: 'ACTIVE' });

      const capabilities = await request(app)
        .get('/api/v1/auth/capabilities')
        .query(item.scope)
        .set('Authorization', authorization);
      expect(capabilities.status).toBe(200);
      expect(capabilities.body.data.capabilities).toContainEqual(item.expectedCapability);

      const options = await request(app).get('/api/v1/auth/context-options').set('Authorization', authorization);
      expect(options.status).toBe(200);
      expect(options.body.data.organizations.map((item: { id: string }) => item.id)).toEqual([item.organizationId]);
      expect(options.body.data.restaurants.map((item: { id: string }) => item.id).sort()).toEqual([...item.restaurantIds].sort());
      expect(options.body.data.outlets.map((item: { id: string }) => item.id).sort()).toEqual([...item.outletIds].sort());
      expect(options.body.data.restaurantBoundRestaurantId).toBe(item.restaurantBoundRestaurantId);
      expect(options.body.data.organizations).not.toContainEqual(expect.objectContaining({
        id: item.organizationId === identity.organizationA ? identity.organizationB : identity.organizationA,
      }));
    }

    const forgedOutletContext = await request(app)
      .get('/api/v1/auth/context-options')
      .set('Authorization', `Bearer ${outletA1Token}`)
      .set('X-Organization-Id', identity.organizationA)
      .set('X-Workspace-Id', identity.workspaceA)
      .set('X-Restaurant-Id', identity.restaurantA)
      .set('X-Outlet-Id', identity.outletA2);
    expect(forgedOutletContext.status).toBe(403);

    const forgedRestaurantContext = await request(app)
      .get('/api/v1/auth/context-options')
      .set('Authorization', `Bearer ${restaurantAToken}`)
      .set('X-Organization-Id', identity.organizationA)
      .set('X-Workspace-Id', identity.workspaceA)
      .set('X-Restaurant-Id', identity.restaurantA2);
    expect(forgedRestaurantContext.status).toBe(403);
  });

  it('persists authorized restaurant and outlet administration while enforcing parent tenant scopes', async () => {
    const headers = { Authorization: `Bearer ${adminTokenA}` };
    const restaurantList = await request(app)
      .get('/api/v1/restaurants')
      .query({ workspaceId: identity.workspaceA })
      .set(headers);
    expect(restaurantList.status).toBe(200);
    expect(restaurantList.body.data.map((item: { id: string }) => item.id)).toContain(identity.restaurantA);
    expect(restaurantList.body.data.map((item: { id: string }) => item.id)).not.toContain(identity.restaurantB);

    const restaurantPageOne = await request(app)
      .get('/api/v1/restaurants')
      .query({ workspaceId: identity.workspaceA, page: 1, pageSize: 1, sortBy: 'name', sortOrder: 'asc' })
      .set(headers);
    const restaurantPageTwo = await request(app)
      .get('/api/v1/restaurants')
      .query({ workspaceId: identity.workspaceA, page: 2, pageSize: 1, sortBy: 'name', sortOrder: 'asc' })
      .set(headers);
    expect(restaurantPageOne.body.pagination).toMatchObject({ page: 1, pageSize: 1, total: 2, totalPages: 2 });
    expect(restaurantPageTwo.body.pagination).toMatchObject({ page: 2, pageSize: 1, total: 2, totalPages: 2 });
    expect(restaurantPageOne.body.data[0].id).not.toBe(restaurantPageTwo.body.data[0].id);

    const unauthenticated = await request(app).post('/api/v1/restaurants').send({
      workspaceId: identity.workspaceA,
      name: 'Unauthorized Restaurant',
      code: `UNAUTH-${identity.restaurantA.slice(0, 8)}`,
      timezone: 'UTC',
      currency: 'USD',
      locale: 'en-US',
    });
    expect(unauthenticated.status).toBe(401);

    const invalidRestaurant = await request(app)
      .post('/api/v1/restaurants')
      .set(headers)
      .send({
        workspaceId: identity.workspaceA,
        name: 'x',
        code: `INVALID-${identity.restaurantA.slice(0, 8)}`,
        timezone: 'UTC',
        currency: 'USD',
        locale: 'en-US',
      });
    expect(invalidRestaurant.status).toBe(400);

    const crossTenantRestaurant = await request(app)
      .post('/api/v1/restaurants')
      .set(headers)
      .send({
        workspaceId: identity.workspaceB,
        name: 'Cross Tenant Restaurant',
        code: `CROSS-${identity.restaurantB.slice(0, 8)}`,
        timezone: 'UTC',
        currency: 'USD',
        locale: 'en-US',
      });
    expect(crossTenantRestaurant.status).toBe(403);

    const createdRestaurant = await request(app)
      .post('/api/v1/restaurants')
      .set(headers)
      .send({
        workspaceId: identity.workspaceA,
        name: 'Persisted Restaurant',
        code: `PERSIST-${identity.restaurantA2.slice(0, 8)}`,
        legalName: 'Persisted Restaurant LLC',
        timezone: 'UTC',
        currency: 'USD',
        locale: 'en-US',
      });
    expect(createdRestaurant.status).toBe(201);
    const createdRestaurantId = createdRestaurant.body.data.id as string;
    expect((await RestaurantModel.findByPk(createdRestaurantId))?.workspaceId).toBe(identity.workspaceA);

    const updatedRestaurant = await request(app)
      .patch(`/api/v1/restaurants/${createdRestaurantId}`)
      .set(headers)
      .send({ name: 'Updated Persisted Restaurant', status: 'INACTIVE' });
    expect(updatedRestaurant.status).toBe(200);
    expect((await RestaurantModel.findByPk(createdRestaurantId))?.toJSON()).toMatchObject({
      name: 'Updated Persisted Restaurant',
      status: 'INACTIVE',
      workspaceId: identity.workspaceA,
    });
    const restaurantDetail = await request(app)
      .get(`/api/v1/restaurants/${createdRestaurantId}`)
      .set(headers);
    expect(restaurantDetail.status).toBe(200);
    expect(restaurantDetail.body.data).toMatchObject({
      id: createdRestaurantId,
      name: 'Updated Persisted Restaurant',
      workspaceId: identity.workspaceA,
    });
    const restaurantAudits = await AuditLogModel.findAll({
      where: { resourceType: 'RESTAURANT', resourceId: createdRestaurantId },
    });
    expect(restaurantAudits.map((audit) => audit.action).sort()).toEqual(['CREATE', 'UPDATE']);
    expect(restaurantAudits.every((audit) =>
      audit.domain === 'TENANCY' &&
      audit.status === 'SUCCESS' &&
      audit.organizationId === identity.organizationA &&
      audit.workspaceId === identity.workspaceA &&
      audit.restaurantId === createdRestaurantId,
    )).toBe(true);

    const attemptedReparent = await request(app)
      .patch(`/api/v1/restaurants/${createdRestaurantId}`)
      .set(headers)
      .send({ workspaceId: identity.workspaceB, name: 'Attempted Reparent' });
    expect(attemptedReparent.status).toBe(400);
    expect((await RestaurantModel.findByPk(createdRestaurantId))?.workspaceId).toBe(identity.workspaceA);

    const crossTenantRestaurantRead = await request(app)
      .get(`/api/v1/restaurants/${identity.restaurantB}`)
      .set(headers);
    expect(crossTenantRestaurantRead.status).toBe(403);

    const outletList = await request(app)
      .get('/api/v1/outlets')
      .query({ restaurantId: identity.restaurantA })
      .set(headers);
    expect(outletList.status).toBe(200);
    expect(outletList.body.data.map((item: { id: string }) => item.id)).toContain(identity.outletA1);
    expect(outletList.body.data.map((item: { id: string }) => item.id)).not.toContain(identity.outletB1);

    const outletPageOne = await request(app)
      .get('/api/v1/outlets')
      .query({ restaurantId: identity.restaurantA, page: 1, pageSize: 1, sortBy: 'name', sortOrder: 'asc' })
      .set(headers);
    const outletPageTwo = await request(app)
      .get('/api/v1/outlets')
      .query({ restaurantId: identity.restaurantA, page: 2, pageSize: 1, sortBy: 'name', sortOrder: 'asc' })
      .set(headers);
    expect(outletPageOne.body.pagination).toMatchObject({ page: 1, pageSize: 1, total: 2, totalPages: 2 });
    expect(outletPageTwo.body.pagination).toMatchObject({ page: 2, pageSize: 1, total: 2, totalPages: 2 });
    expect(outletPageOne.body.data[0].id).not.toBe(outletPageTwo.body.data[0].id);

    const unauthorizedOutlet = await request(app)
      .post('/api/v1/outlets')
      .set('Authorization', `Bearer ${restrictedToken}`)
      .send({
        restaurantId: identity.restaurantA,
        name: 'Unauthorized Outlet',
        code: `NOAUTH-${identity.outletA1.slice(0, 8)}`,
        addressLine1: '1 Main Street',
        city: 'Test City',
        country: 'US',
        timezone: 'UTC',
        currency: 'USD',
      });
    expect(unauthorizedOutlet.status).toBe(403);

    const crossTenantOutlet = await request(app)
      .post('/api/v1/outlets')
      .set(headers)
      .send({
        restaurantId: identity.restaurantB,
        name: 'Cross Tenant Outlet',
        code: `CROSS-${identity.outletB1.slice(0, 8)}`,
        addressLine1: '1 Main Street',
        city: 'Test City',
        country: 'US',
        timezone: 'UTC',
        currency: 'USD',
      });
    expect(crossTenantOutlet.status).toBe(403);

    const createdOutlet = await request(app)
      .post('/api/v1/outlets')
      .set(headers)
      .send({
        restaurantId: identity.restaurantA,
        name: 'Persisted Outlet',
        code: `PERSIST-${identity.outletA2.slice(0, 8)}`,
        addressLine1: '2 Main Street',
        city: 'Test City',
        country: 'US',
        timezone: 'UTC',
        currency: 'USD',
      });
    expect(createdOutlet.status).toBe(201);
    const createdOutletId = createdOutlet.body.data.id as string;
    expect((await OutletModel.findByPk(createdOutletId))?.restaurantId).toBe(identity.restaurantA);

    const updatedOutlet = await request(app)
      .patch(`/api/v1/outlets/${createdOutletId}`)
      .set(headers)
      .send({ name: 'Updated Persisted Outlet', status: 'INACTIVE' });
    expect(updatedOutlet.status).toBe(200);
    expect((await OutletModel.findByPk(createdOutletId))?.toJSON()).toMatchObject({
      name: 'Updated Persisted Outlet',
      status: 'INACTIVE',
      restaurantId: identity.restaurantA,
    });
    const outletDetail = await request(app)
      .get(`/api/v1/outlets/${createdOutletId}`)
      .set(headers);
    expect(outletDetail.status).toBe(200);
    expect(outletDetail.body.data).toMatchObject({
      id: createdOutletId,
      name: 'Updated Persisted Outlet',
      restaurantId: identity.restaurantA,
    });
    const outletAudits = await AuditLogModel.findAll({
      where: { resourceType: 'OUTLET', resourceId: createdOutletId },
    });
    expect(outletAudits.map((audit) => audit.action).sort()).toEqual(['CREATE', 'UPDATE']);
    expect(outletAudits.every((audit) =>
      audit.domain === 'TENANCY' &&
      audit.status === 'SUCCESS' &&
      audit.organizationId === identity.organizationA &&
      audit.workspaceId === identity.workspaceA &&
      audit.restaurantId === identity.restaurantA &&
      audit.outletId === createdOutletId,
    )).toBe(true);

    const attemptedOutletReparent = await request(app)
      .patch(`/api/v1/outlets/${createdOutletId}`)
      .set(headers)
      .send({ restaurantId: identity.restaurantB, name: 'Attempted Reparent' });
    expect(attemptedOutletReparent.status).toBe(400);
    expect((await OutletModel.findByPk(createdOutletId))?.restaurantId).toBe(identity.restaurantA);
  });

  it('keeps restaurant-scoped Customer access available with an outlet selected without granting it to outlet-only users', async () => {
    const restaurantHeaders = {
      Authorization: `Bearer ${restaurantAToken}`,
      'X-Organization-Id': identity.organizationA,
      'X-Workspace-Id': identity.workspaceA,
      'X-Restaurant-Id': identity.restaurantA,
    };
    const outletHeaders = {
      ...restaurantHeaders,
      'X-Outlet-Id': identity.outletA1,
    };
    const restaurantCapabilities = await request(app)
      .get('/api/v1/auth/capabilities')
      .query({ scopeType: 'RESTAURANT', scopeId: identity.restaurantA })
      .set('Authorization', `Bearer ${restaurantAToken}`);
    expect(restaurantCapabilities.status).toBe(200);
    expect(restaurantCapabilities.body.data.capabilities).toContainEqual({
      domain: 'customers',
      action: 'READ',
      scope: 'RESTAURANT',
    });

    const outletOnlyCapabilities = await request(app)
      .get('/api/v1/auth/capabilities')
      .query({ scopeType: 'RESTAURANT', scopeId: identity.restaurantA })
      .set('Authorization', `Bearer ${outletA1Token}`);
    expect(outletOnlyCapabilities.status).toBe(200);
    expect(outletOnlyCapabilities.body.data.capabilities).not.toContainEqual({
      domain: 'customers',
      action: 'READ',
      scope: 'RESTAURANT',
    });

    expect((await request(app).get('/api/v1/customers').set(outletHeaders)).status).toBe(200);
    expect((await request(app).get('/api/v1/customers').set({
      ...outletHeaders,
      Authorization: `Bearer ${outletA1Token}`,
    })).status).toBe(403);
    expect((await request(app).get('/api/v1/customers').set({
      ...restaurantHeaders,
      'X-Restaurant-Id': identity.restaurantA2,
    })).status).toBe(403);
    expect((await request(app).get('/api/v1/customers').set({
      ...outletHeaders,
      Authorization: `Bearer ${outletA2Token}`,
    })).status).toBe(403);

    const readPermission = await PermissionModel.findOne({
      where: { code: 'customers.read.restaurant', status: 'ACTIVE' },
    });
    expect(readPermission).not.toBeNull();
    const revoked = await request(app)
      .delete(`/api/v1/roles/${users.restaurantA.roleId}/permissions/${readPermission!.id}`)
      .set('Authorization', `Bearer ${adminTokenA}`);
    expect(revoked.status).toBe(200);
    expect((await request(app).get('/api/v1/customers').set(outletHeaders)).status).toBe(403);

    const restored = await request(app)
      .post(`/api/v1/roles/${users.restaurantA.roleId}/permissions`)
      .set('Authorization', `Bearer ${adminTokenA}`)
      .send({ permissionId: readPermission!.id });
    expect(restored.status).toBe(201);
    expect((await request(app).get('/api/v1/customers').set(outletHeaders)).status).toBe(200);
  });

  it('rejects inactive login and unauthenticated, invalid, expired, and manipulated capability requests', async () => {
    const inactiveLogin = await request(app).post('/api/v1/auth/login').send({
      email: users.inactive.email,
      password,
    });
    expect(inactiveLogin.status).toBe(403);
    expect(inactiveLogin.body.error.code).toBe('ACCOUNT_INACTIVE');

    const query = { scopeType: 'OUTLET', scopeId: identity.outletA1 };
    const missingToken = await request(app).get('/api/v1/auth/capabilities').query(query);
    expect(missingToken.status).toBe(401);

    const invalidToken = await request(app)
      .get('/api/v1/auth/capabilities')
      .query(query)
      .set('Authorization', 'Bearer invalid-runtime-token');
    expect(invalidToken.status).toBe(401);

    const expiredToken = jwt.sign({
      tokenType: 'access',
      organizationId: identity.organizationA,
      sessionId: randomUUID(),
    }, accessSecret, {
      issuer: 'restaurant-api',
      audience: 'restaurant-web',
      subject: users.outletA1.id,
      jwtid: randomUUID(),
      expiresIn: '-1s',
    });
    const expired = await request(app)
      .get('/api/v1/auth/capabilities')
      .query(query)
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expired.status).toBe(401);

    const anotherOrganization = await request(app)
      .get('/api/v1/auth/capabilities')
      .query({ scopeType: 'OUTLET', scopeId: identity.outletB1 })
      .set('Authorization', `Bearer ${outletA1Token}`);
    expect(anotherOrganization.status).toBe(403);

    const manipulatedUser = await request(app)
      .get('/api/v1/auth/capabilities')
      .query({ ...query, userId: users.adminB.id })
      .set('Authorization', `Bearer ${outletA1Token}`);
    expect(manipulatedUser.status).toBe(400);
  });

  it('denies forged organization, workspace, and restaurant headers and does not widen outlet access', async () => {
    const base = request(app).get(`/api/v1/outlets/${identity.outletA1}`)
      .set('Authorization', `Bearer ${outletA1Token}`);

    const forgedOrganization = await request(app)
      .get(`/api/v1/outlets/${identity.outletA1}`)
      .set('Authorization', `Bearer ${outletA1Token}`)
      .set('X-Organization-Id', identity.organizationB);
    expect(forgedOrganization.status).toBe(403);

    const forgedWorkspace = await request(app)
      .get(`/api/v1/outlets/${identity.outletA1}`)
      .set('Authorization', `Bearer ${outletA1Token}`)
      .set('X-Organization-Id', identity.organizationA)
      .set('X-Workspace-Id', identity.workspaceB);
    expect(forgedWorkspace.status).toBe(403);

    const forgedRestaurant = await request(app)
      .get(`/api/v1/outlets/${identity.outletA1}`)
      .set('Authorization', `Bearer ${outletA1Token}`)
      .set('X-Organization-Id', identity.organizationA)
      .set('X-Workspace-Id', identity.workspaceA)
      .set('X-Restaurant-Id', identity.restaurantB);
    expect(forgedRestaurant.status).toBe(403);

    const forgedSiblingOutlet = await request(app)
      .get(`/api/v1/outlets/${identity.outletA2}`)
      .set('Authorization', `Bearer ${outletA1Token}`)
      .set('X-Organization-Id', identity.organizationA)
      .set('X-Workspace-Id', identity.workspaceA)
      .set('X-Restaurant-Id', identity.restaurantA)
      .set('X-Outlet-Id', identity.outletA2);
    expect(forgedSiblingOutlet.status).toBe(403);

    const crossTenantResource = await request(app)
      .get(`/api/v1/outlets/${identity.outletB1}`)
      .set('Authorization', `Bearer ${adminTokenA}`)
      .set('X-Organization-Id', identity.organizationA)
      .set('X-Workspace-Id', identity.workspaceA)
      .set('X-Restaurant-Id', identity.restaurantA);
    expect(crossTenantResource.status).toBe(403);

    const allowedOutlet = await base;
    expect(allowedOutlet.status).toBe(200);
  });

  it('denies cross-tenant, cross-restaurant, and cross-outlet mutations and proves authorized mutation controls', async () => {
    const restaurantAHeaders = {
      Authorization: `Bearer ${restaurantAToken}`,
      'X-Organization-Id': identity.organizationA,
      'X-Workspace-Id': identity.workspaceA,
      'X-Restaurant-Id': identity.restaurantA,
    };
    const outletA1Headers = {
      Authorization: `Bearer ${outletA1Token}`,
      'X-Organization-Id': identity.organizationA,
      'X-Workspace-Id': identity.workspaceA,
      'X-Restaurant-Id': identity.restaurantA,
      'X-Outlet-Id': identity.outletA1,
    };

    const restaurantA1Baseline = await RestaurantSettingsModel.create({
      restaurantId: identity.restaurantA,
      status: 'ACTIVE',
      currency: 'USD',
      timezone: 'UTC',
      locale: 'en-US',
      displayName: '051-R Restaurant A1 baseline',
    });
    const restaurantBaseline = await RestaurantSettingsModel.create({
      restaurantId: identity.restaurantA2,
      status: 'ACTIVE',
      currency: 'USD',
      timezone: 'UTC',
      locale: 'en-US',
      displayName: '051-R Restaurant A2 baseline',
    });
    const outletA1Baseline = await OutletSettingsModel.create({
      outletId: identity.outletA1,
      status: 'ACTIVE',
      currency: 'USD',
      timezone: 'UTC',
      displayName: '051-R Outlet A1 baseline',
    });
    const outletA2Baseline = await OutletSettingsModel.create({
      outletId: identity.outletA2,
      status: 'ACTIVE',
      currency: 'USD',
      timezone: 'UTC',
      displayName: '051-R Outlet A2 baseline',
    });
    const outletB1Baseline = await OutletSettingsModel.create({
      outletId: identity.outletB1,
      status: 'ACTIVE',
      currency: 'USD',
      timezone: 'UTC',
      displayName: '051-R Outlet B1 baseline',
    });

    const crossTenantPut = await request(app)
      .put(`/api/v1/outlets/${identity.outletB1}/settings`)
      .set(outletA1Headers)
      .send({ displayName: 'unauthorized cross-tenant change' });
    expect(crossTenantPut.status).toBe(403);
    expect((await OutletSettingsModel.findOne({ where: { outletId: identity.outletB1 } }))?.displayName)
      .toBe(outletB1Baseline.displayName);

    const crossRestaurantPut = await request(app)
      .put(`/api/v1/restaurants/${identity.restaurantA2}/settings`)
      .set(restaurantAHeaders)
      .send({ displayName: 'unauthorized cross-restaurant change' });
    expect(crossRestaurantPut.status).toBe(403);
    expect((await RestaurantSettingsModel.findOne({ where: { restaurantId: identity.restaurantA2 } }))?.displayName)
      .toBe(restaurantBaseline.displayName);

    const crossOutletPut = await request(app)
      .put(`/api/v1/outlets/${identity.outletA2}/settings`)
      .set(outletA1Headers)
      .send({ displayName: 'unauthorized cross-outlet change' });
    expect(crossOutletPut.status).toBe(403);
    expect((await OutletSettingsModel.findOne({ where: { outletId: identity.outletA2 } }))?.displayName)
      .toBe(outletA2Baseline.displayName);

    const positiveOutletPut = await request(app)
      .put(`/api/v1/outlets/${identity.outletA1}/settings`)
      .set(outletA1Headers)
      .send({ displayName: '051-R authorized outlet update' });
    expect(positiveOutletPut.status).toBe(200);
    expect((await OutletSettingsModel.findOne({ where: { outletId: identity.outletA1 } }))?.displayName)
      .toBe('051-R authorized outlet update');
    const restoreOutlet = await request(app)
      .put(`/api/v1/outlets/${identity.outletA1}/settings`)
      .set(outletA1Headers)
      .send({ displayName: outletA1Baseline.displayName });
    expect(restoreOutlet.status).toBe(200);
    expect((await OutletSettingsModel.findOne({ where: { outletId: identity.outletA1 } }))?.displayName)
      .toBe(outletA1Baseline.displayName);

    const positiveRestaurantPut = await request(app)
      .put(`/api/v1/restaurants/${identity.restaurantA}/settings`)
      .set(restaurantAHeaders)
      .send({ displayName: '051-R authorized restaurant update' });
    expect(positiveRestaurantPut.status).toBe(200);
    expect((await RestaurantSettingsModel.findOne({ where: { restaurantId: identity.restaurantA } }))?.displayName)
      .toBe('051-R authorized restaurant update');
    const restoreRestaurant = await request(app)
      .put(`/api/v1/restaurants/${identity.restaurantA}/settings`)
      .set(restaurantAHeaders)
      .send({ displayName: restaurantA1Baseline.displayName });
    expect(restoreRestaurant.status).toBe(200);
    expect((await RestaurantSettingsModel.findOne({ where: { restaurantId: identity.restaurantA } }))?.displayName)
      .toBe(restaurantA1Baseline.displayName);

    const customerA2 = await createCustomer(identity.organizationA, identity.workspaceA, identity.restaurantA2, 'A2');
    const customerB = await createCustomer(identity.organizationB, identity.workspaceB, identity.restaurantB, 'B');
    const crossTenantDelete = await request(app)
      .delete(`/api/v1/customers/${customerB.id}`)
      .set(restaurantAHeaders);
    expect(crossTenantDelete.status).toBe(403);
    expect((await CustomerModel.findByPk(customerB.id))?.status).toBe('ACTIVE');

    const crossRestaurantDelete = await request(app)
      .delete(`/api/v1/customers/${customerA2.id}`)
      .set(restaurantAHeaders);
    expect(crossRestaurantDelete.status).toBe(403);
    expect((await CustomerModel.findByPk(customerA2.id))?.status).toBe('ACTIVE');

    const customerA1 = await createCustomer(identity.organizationA, identity.workspaceA, identity.restaurantA, 'A1');
    const positiveDelete = await request(app)
      .delete(`/api/v1/customers/${customerA1.id}`)
      .set(restaurantAHeaders);
    expect(positiveDelete.status).toBe(200);
    expect((await CustomerModel.findByPk(customerA1.id))?.status).toBe('INACTIVE');

    const deniedMutationAudits = [
      { scopeId: identity.outletB1, actorUserId: users.outletA1.id },
      { scopeId: identity.restaurantA2, actorUserId: users.restaurantA.id },
      { scopeId: identity.outletA2, actorUserId: users.outletA1.id },
      { scopeId: customerB.restaurantId, actorUserId: users.restaurantA.id },
      { scopeId: customerA2.restaurantId, actorUserId: users.restaurantA.id },
    ];
    for (const audit of deniedMutationAudits) {
      expect(await AuditLogModel.count({
        where: {
          action: 'AUTHORIZATION_DENIED',
          domain: 'AUTHORIZATION',
          status: 'DENIED',
          actorUserId: audit.actorUserId,
          scopeId: audit.scopeId,
        },
      })).toBeGreaterThan(0);
    }
    expect(await AuditLogModel.count({
      where: {
        action: 'DELETE',
        domain: 'CUSTOMER',
        status: 'SUCCESS',
        actorUserId: users.restaurantA.id,
        resourceId: customerA1.id,
      },
    })).toBeGreaterThan(0);
    expect(await AuditLogModel.count({
      where: {
        action: 'UPDATE',
        domain: 'SETTINGS',
        status: 'SUCCESS',
        actorUserId: users.outletA1.id,
        resourceId: identity.outletA1,
      },
    })).toBeGreaterThan(0);
    expect(await AuditLogModel.count({
      where: {
        action: 'UPDATE',
        domain: 'SETTINGS',
        status: 'SUCCESS',
        actorUserId: users.restaurantA.id,
        resourceId: identity.restaurantA,
      },
    })).toBeGreaterThan(0);
  });

  it('removes and reassigns a user role while matching independently derived complete capability sets', async () => {
    const outletScope = { scopeType: 'OUTLET' as const, scopeId: identity.outletA1 };
    const outletHeaders = {
      Authorization: `Bearer ${outletA1Token}`,
      'X-Organization-Id': identity.organizationA,
      'X-Workspace-Id': identity.workspaceA,
      'X-Restaurant-Id': identity.restaurantA,
      'X-Outlet-Id': identity.outletA1,
    };
    const adminHeaders = {
      Authorization: `Bearer ${adminTokenA}`,
      'X-Organization-Id': identity.organizationA,
      'X-Workspace-Id': identity.workspaceA,
      'X-Restaurant-Id': identity.restaurantA,
      'X-Outlet-Id': identity.outletA1,
    };
    const rolePermissionSnapshot = (await RolePermissionModel.findAll({ where: { roleId: users.outletA1.roleId } }))
      .map((assignment) => ({ id: assignment.id, permissionId: assignment.permissionId, deletedAt: assignment.deletedAt }))
      .sort((left, right) => left.id.localeCompare(right.id));

    await expectCapabilitySet(users.outletA1.id, outletA1Token, outletScope);
    const before = await request(app)
      .get(`/api/v1/outlets/${identity.outletA1}`)
      .set(outletHeaders);
    expect(before.status).toBe(200);

    const removed = await request(app)
      .delete(`/api/v1/users/${users.outletA1.id}/roles/${users.outletA1.roleId}`)
      .set(adminHeaders);
    expect(removed.status).toBe(200);
    expect(await UserRoleAssignmentModel.count({
      where: { userId: users.outletA1.id, roleId: users.outletA1.roleId, scopeType: 'OUTLET', scopeId: identity.outletA1 },
    })).toBe(0);
    const deletedAssignment = await UserRoleAssignmentModel.findOne({
      where: { userId: users.outletA1.id, roleId: users.outletA1.roleId, scopeType: 'OUTLET', scopeId: identity.outletA1 },
      paranoid: false,
    });
    expect(deletedAssignment?.get('deletedAt')).toBeTruthy();
    const rolePermissionsAfterRemoval = (await RolePermissionModel.findAll({ where: { roleId: users.outletA1.roleId } }))
      .map((assignment) => ({ id: assignment.id, permissionId: assignment.permissionId, deletedAt: assignment.deletedAt }))
      .sort((left, right) => left.id.localeCompare(right.id));
    expect(rolePermissionsAfterRemoval).toEqual(rolePermissionSnapshot);

    const afterRemoval = await login(users.outletA1.email);
    await expectCapabilitySet(users.outletA1.id, afterRemoval, outletScope);
    const deniedAfterRemoval = await request(app)
      .get(`/api/v1/outlets/${identity.outletA1}`)
      .set({ ...outletHeaders, Authorization: `Bearer ${afterRemoval}` });
    expect(deniedAfterRemoval.status).toBe(403);

    const reassigned = await request(app)
      .post(`/api/v1/users/${users.outletA1.id}/roles`)
      .set(adminHeaders)
      .send({ roleId: users.outletA1.roleId, scopeType: 'OUTLET', scopeId: identity.outletA1 });
    expect(reassigned.status).toBe(201);
    expect(await UserRoleAssignmentModel.count({
      where: { userId: users.outletA1.id, roleId: users.outletA1.roleId, scopeType: 'OUTLET', scopeId: identity.outletA1 },
    })).toBe(1);
    const restoredAssignment = await UserRoleAssignmentModel.findOne({
      where: { userId: users.outletA1.id, roleId: users.outletA1.roleId, scopeType: 'OUTLET', scopeId: identity.outletA1 },
    });
    expect(restoredAssignment?.id).toBe(deletedAssignment?.id);
    expect(restoredAssignment?.get('deletedAt')).toBeNull();
    const rolePermissionsAfterReassignment = (await RolePermissionModel.findAll({ where: { roleId: users.outletA1.roleId } }))
      .map((assignment) => ({ id: assignment.id, permissionId: assignment.permissionId, deletedAt: assignment.deletedAt }))
      .sort((left, right) => left.id.localeCompare(right.id));
    expect(rolePermissionsAfterReassignment).toEqual(rolePermissionSnapshot);

    const afterReassignment = await login(users.outletA1.email);
    await expectCapabilitySet(users.outletA1.id, afterReassignment, outletScope);
    const restoredAccess = await request(app)
      .get(`/api/v1/outlets/${identity.outletA1}`)
      .set({ ...outletHeaders, Authorization: `Bearer ${afterReassignment}` });
    expect(restoredAccess.status).toBe(200);

    await expectCapabilitySet(users.adminA.id, adminTokenA, { scopeType: 'ORGANIZATION', scopeId: identity.organizationA });
    await expectCapabilitySet(users.adminB.id, adminTokenB, { scopeType: 'ORGANIZATION', scopeId: identity.organizationB });
    const foreignScope = await request(app)
      .get('/api/v1/auth/capabilities')
      .query({ scopeType: 'ORGANIZATION', scopeId: identity.organizationB })
      .set('Authorization', `Bearer ${adminTokenA}`);
    expect(foreignScope.status).toBe(403);
    const reciprocalForeignScope = await request(app)
      .get('/api/v1/auth/capabilities')
      .query({ scopeType: 'ORGANIZATION', scopeId: identity.organizationA })
      .set('Authorization', `Bearer ${adminTokenB}`);
    expect(reciprocalForeignScope.status).toBe(403);

    const accessAudit = await AuditLogModel.findAll({
      where: { domain: 'ACCESS', actorUserId: users.adminA.id, resourceType: 'USER_ROLE_ASSIGNMENT' },
    });
    expect(accessAudit.some((event) => event.action === 'ROLE_REMOVED' && event.status === 'SUCCESS')).toBe(true);
    expect(accessAudit.some((event) => event.action === 'ROLE_ASSIGNED' && event.status === 'SUCCESS')).toBe(true);
  });

  it('revokes effective capability through the access API and enforces denial on the protected API', async () => {
    const permission = await PermissionModel.findOne({
      where: { code: 'outlets.read.outlet', status: 'ACTIVE' },
    });
    expect(permission).not.toBeNull();
    const before = await request(app)
      .get('/api/v1/auth/capabilities')
      .query({ scopeType: 'OUTLET', scopeId: identity.outletA1 })
      .set('Authorization', `Bearer ${outletA1Token}`);
    expect(before.body.data.capabilities).toContainEqual({
      domain: 'outlets',
      action: 'READ',
      scope: 'OUTLET',
    });
    expect((await request(app).get(`/api/v1/outlets/${identity.outletA1}`)
      .set('Authorization', `Bearer ${outletA1Token}`)).status).toBe(200);

    const revoked = await request(app)
      .delete(`/api/v1/roles/${users.outletA1.roleId}/permissions/${permission!.id}`)
      .set('Authorization', `Bearer ${adminTokenA}`);
    expect(revoked.status).toBe(200);

    const after = await request(app)
      .get('/api/v1/auth/capabilities')
      .query({ scopeType: 'OUTLET', scopeId: identity.outletA1 })
      .set('Authorization', `Bearer ${outletA1Token}`);
    expect(after.status).toBe(200);
    expect(after.body.data.capabilities).not.toContainEqual({
      domain: 'outlets',
      action: 'READ',
      scope: 'OUTLET',
    });
    const denied = await request(app)
      .get(`/api/v1/outlets/${identity.outletA1}`)
      .set('Authorization', `Bearer ${outletA1Token}`);
    expect(denied.status).toBe(403);
  });

  it('revokes logout sessions, rejects stale refresh tokens, and preserves fixture tenant relationships', async () => {
    const session = await request(app).post('/api/v1/auth/login').send({
      email: users.outletA2.email,
      password,
    });
    expect(session.status).toBe(200);
    const token = session.body.data.accessToken as string;
    const refreshToken = session.body.data.refreshToken as string;

    const logout = await request(app).post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(logout.status).toBe(200);

    const protectedAfterLogout = await request(app).get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(protectedAfterLogout.status).toBe(401);

    const staleRefresh = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(staleRefresh.status).toBe(401);

    const outletA1 = await OutletModel.findByPk(identity.outletA1);
    const outletA2 = await OutletModel.findByPk(identity.outletA2);
    const outletA3 = await OutletModel.findByPk(identity.outletA3);
    const outletB1 = await OutletModel.findByPk(identity.outletB1);
    const restaurantA2 = await RestaurantModel.findByPk(identity.restaurantA2);
    expect(outletA1?.restaurantId).toBe(identity.restaurantA);
    expect(outletA2?.restaurantId).toBe(identity.restaurantA);
    expect(restaurantA2?.workspaceId).toBe(identity.workspaceA);
    expect(outletA3?.restaurantId).toBe(identity.restaurantA2);
    expect(outletB1?.restaurantId).toBe(identity.restaurantB);
    for (const assignment of await UserRoleAssignmentModel.findAll()) {
      const user = await UserModel.findByPk(assignment.userId);
      const role = await RoleModel.findByPk(assignment.roleId);
      const assignedScope = await resolveFixtureScope(assignment.scopeType, assignment.scopeId);
      expect(user).not.toBeNull();
      expect(role).not.toBeNull();
      expect(assignedScope).not.toBeNull();
      expect(user?.organizationId).toBe(role?.organizationId);
      expect(user?.organizationId).toBe(assignedScope?.organizationId);
    }
    expect(await UserRoleAssignmentModel.count({
      where: { userId: users.outletA1.id, scopeId: identity.outletB1 },
    })).toBe(0);
  });

  async function login(email: string): Promise<string> {
    const response = await request(app).post('/api/v1/auth/login').send({ email, password });
    if (response.status !== 200) {
      throw new Error(`Synthetic login failed with HTTP ${response.status} (${response.body?.error?.code ?? 'no error code'}).`);
    }
    expect(response.body.data.accessToken).toEqual(expect.any(String));
    expect(response.body.data.refreshToken).toEqual(expect.any(String));
    return response.body.data.accessToken as string;
  }

  async function seedFixture(): Promise<void> {
    await OrganizationModel.create({
      id: identity.organizationA,
      name: '051-R Organization A',
      code: `051R-A-${identity.organizationA.slice(0, 8)}`,
      status: 'ACTIVE',
    });
    await WorkspaceModel.create({
      id: identity.workspaceA,
      organizationId: identity.organizationA,
      name: '051-R Workspace A',
      code: `051R-WA-${identity.workspaceA.slice(0, 8)}`,
      status: 'ACTIVE',
    });
    await RestaurantModel.create({
      id: identity.restaurantA,
      workspaceId: identity.workspaceA,
      name: '051-R Restaurant A',
      code: `051R-RA-${identity.restaurantA.slice(0, 8)}`,
      legalName: null,
      status: 'ACTIVE',
      timezone: 'UTC',
      currency: 'USD',
      locale: 'en-US',
    });
    await RestaurantModel.create({
      id: identity.restaurantA2,
      workspaceId: identity.workspaceA,
      name: '051-R Restaurant A2',
      code: `051R-RA2-${identity.restaurantA2.slice(0, 8)}`,
      legalName: null,
      status: 'ACTIVE',
      timezone: 'UTC',
      currency: 'USD',
      locale: 'en-US',
    });
    await createOutlet(identity.outletA1, identity.restaurantA, 'A1');
    await createOutlet(identity.outletA2, identity.restaurantA, 'A2');
    await createOutlet(identity.outletA3, identity.restaurantA2, 'A3');

    await OrganizationModel.create({
      id: identity.organizationB,
      name: '051-R Organization B',
      code: `051R-B-${identity.organizationB.slice(0, 8)}`,
      status: 'ACTIVE',
    });
    await WorkspaceModel.create({
      id: identity.workspaceB,
      organizationId: identity.organizationB,
      name: '051-R Workspace B',
      code: `051R-WB-${identity.workspaceB.slice(0, 8)}`,
      status: 'ACTIVE',
    });
    await RestaurantModel.create({
      id: identity.restaurantB,
      workspaceId: identity.workspaceB,
      name: '051-R Restaurant B',
      code: `051R-RB-${identity.restaurantB.slice(0, 8)}`,
      legalName: null,
      status: 'ACTIVE',
      timezone: 'UTC',
      currency: 'USD',
      locale: 'en-US',
    });
    await createOutlet(identity.outletB1, identity.restaurantB, 'B1');

    const passwordHash = await bcrypt.hash(password, 10);
    for (const [name, user] of Object.entries(users)) {
      await UserModel.create({
        id: user.id,
        organizationId: name === 'adminB' ? identity.organizationB : identity.organizationA,
        email: user.email,
        firstName: 'Prompt',
        lastName: name,
        displayName: `051-R ${name}`,
        phone: null,
        passwordHash,
        status: name === 'inactive' ? 'INACTIVE' : 'ACTIVE',
      });
      await RoleModel.create({
        id: user.roleId,
        organizationId: name === 'adminB' ? identity.organizationB : identity.organizationA,
        name: `051-R ${name} role`,
        code: `051R-${name}-${user.id.slice(0, 8)}`,
        description: 'Isolated authentication and tenant acceptance fixture.',
        status: 'ACTIVE',
      });
    }

    const permissionIds = new Map<string, string>();
    for (const code of [
      'organizations.read.organization',
      'restaurants.read.workspace',
      'restaurants.create.workspace',
      'restaurants.read.restaurant',
      'restaurants.update.restaurant',
      'outlets.read.restaurant',
      'outlets.create.restaurant',
      'outlets.read.outlet',
      'outlets.update.outlet',
      'settings.read.outlet',
      'settings.update.outlet',
      'settings.update.restaurant',
      'permissions.assign.organization',
      'permissions.remove.organization',
      'users.assign.organization',
      'users.remove.organization',
      'customers.read.restaurant',
      'customers.create.restaurant',
      'customers.delete.restaurant',
    ]) {
      const permission = await PermissionModel.findOne({ where: { code, status: 'ACTIVE' } });
      if (!permission) throw new Error(`Required catalog permission is missing: ${code}`);
      permissionIds.set(code, permission.id);
    }
    await assignRole(users.adminA, 'ORGANIZATION', identity.organizationA, [
      'organizations.read.organization',
      'restaurants.read.workspace',
      'restaurants.create.workspace',
      'restaurants.read.restaurant',
      'restaurants.update.restaurant',
      'outlets.read.restaurant',
      'outlets.create.restaurant',
      'outlets.read.outlet',
      'outlets.update.outlet',
      'permissions.remove.organization',
      'permissions.assign.organization',
      'users.assign.organization',
      'users.remove.organization',
      'customers.create.restaurant',
    ], permissionIds);
    await assignRole(users.outletA1, 'OUTLET', identity.outletA1, [
      'outlets.read.outlet',
      'settings.read.outlet',
      'settings.update.outlet',
    ], permissionIds);
    await assignRole(users.outletA2, 'OUTLET', identity.outletA2, ['outlets.read.outlet'], permissionIds);
    await assignRole(users.restricted, 'OUTLET', identity.outletA1, ['settings.read.outlet'], permissionIds);
    await assignRole(users.restaurantA, 'RESTAURANT', identity.restaurantA, [
      'settings.update.restaurant',
      'customers.read.restaurant',
      'customers.delete.restaurant',
    ], permissionIds);
    await assignRole(users.adminB, 'ORGANIZATION', identity.organizationB, [
      'organizations.read.organization',
      'outlets.read.restaurant',
      'customers.create.restaurant',
    ], permissionIds);
  }

  async function createOutlet(id: string, restaurantId: string, label: string): Promise<void> {
    await OutletModel.create({
      id,
      restaurantId,
      name: `051-R Outlet ${label}`,
      code: `051R-${label}-${id.slice(0, 8)}`,
      addressLine1: '1 Acceptance Way',
      addressLine2: null,
      city: 'Test City',
      state: null,
      country: 'US',
      postalCode: null,
      phone: null,
      email: null,
      status: 'ACTIVE',
      timezone: 'UTC',
      currency: 'USD',
    });
  }

  async function assignRole(
    user: { id: string; roleId: string },
    scopeType: 'ORGANIZATION' | 'RESTAURANT' | 'OUTLET',
    scopeId: string,
    permissionCodes: string[],
    permissionIds: Map<string, string>,
  ): Promise<void> {
    await UserRoleAssignmentModel.create({
      userId: user.id,
      roleId: user.roleId,
      scopeType,
      scopeId,
    });
    await RolePermissionModel.bulkCreate(permissionCodes.map((code) => ({
      roleId: user.roleId,
      permissionId: permissionIds.get(code)!,
    })));
  }

  async function createCustomer(
    organizationId: string,
    workspaceId: string,
    restaurantId: string,
    label: string,
  ): Promise<CustomerModel> {
    return CustomerModel.create({
      organizationId,
      workspaceId,
      restaurantId,
      customerNumber: `051R-${label}-${randomUUID()}`,
      firstName: 'Acceptance',
      lastName: label,
      displayName: `051-R ${label}`,
      phone: null,
      email: null,
      dateOfBirth: null,
      gender: null,
      notes: null,
      status: 'ACTIVE',
    });
  }

  async function expectCapabilitySet(
    userId: string,
    token: string,
    scope: { scopeType: 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET'; scopeId: string },
  ): Promise<void> {
    const expected = await independentlyDerivedCapabilitySet(userId, scope);
    const response = await request(app)
      .get('/api/v1/auth/capabilities')
      .query(scope)
      .set('Authorization', `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      scopeType: scope.scopeType,
      scopeId: scope.scopeId,
    });
    const actual = (response.body.data.capabilities as Array<{ domain: string; action: string; scope: string }>)
      .map(({ domain, action, scope: permissionScope }) => ({ domain, action, scope: permissionScope }))
      .sort((left, right) => `${left.domain}.${left.action}.${left.scope}`.localeCompare(`${right.domain}.${right.action}.${right.scope}`));
    expect(actual).toEqual(expected);
  }

  async function independentlyDerivedCapabilitySet(
    userId: string,
    requested: { scopeType: 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET'; scopeId: string },
  ): Promise<Array<{ domain: string; action: string; scope: string }>> {
    const target = await resolveFixtureScope(requested.scopeType, requested.scopeId);
    if (!target) throw new Error('Capability expectation scope does not exist in the database fixture.');
    const user = await UserModel.findByPk(userId);
    if (!user || user.status !== 'ACTIVE') return [];

    const expected = new Map<string, { domain: string; action: string; scope: string }>();
    const assignments = await UserRoleAssignmentModel.findAll({ where: { userId } });
    for (const assignment of assignments) {
      const role = await RoleModel.findByPk(assignment.roleId);
      const assignedScope = await resolveFixtureScope(assignment.scopeType, assignment.scopeId);
      if (!role || role.status !== 'ACTIVE' || role.organizationId !== user.organizationId || !assignedScope) continue;
      if (!fixtureScopeContains(assignedScope, target)) continue;

      const rolePermissions = await RolePermissionModel.findAll({ where: { roleId: role.id } });
      for (const rolePermission of rolePermissions) {
        const permission = await PermissionModel.findByPk(rolePermission.permissionId);
        if (!permission || permission.status !== 'ACTIVE') continue;
        const capability = { domain: permission.domain, action: permission.action, scope: permission.scope };
        expected.set(`${capability.domain}.${capability.action}.${capability.scope}`.toLowerCase(), capability);
      }
    }

    return [...expected.values()]
      .sort((left, right) => `${left.domain}.${left.action}.${left.scope}`.localeCompare(`${right.domain}.${right.action}.${right.scope}`));
  }

  async function resolveFixtureScope(
    scopeType: 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET',
    scopeId: string,
  ): Promise<{ organizationId: string; workspaceId?: string; restaurantId?: string; outletId?: string } | null> {
    if (scopeType === 'ORGANIZATION') {
      const organization = await OrganizationModel.findByPk(scopeId);
      return organization ? { organizationId: organization.id } : null;
    }
    if (scopeType === 'WORKSPACE') {
      const workspace = await WorkspaceModel.findByPk(scopeId);
      return workspace ? { organizationId: workspace.organizationId, workspaceId: workspace.id } : null;
    }
    if (scopeType === 'RESTAURANT') {
      const restaurant = await RestaurantModel.findByPk(scopeId);
      if (!restaurant) return null;
      const workspace = await WorkspaceModel.findByPk(restaurant.workspaceId);
      return workspace ? {
        organizationId: workspace.organizationId,
        workspaceId: workspace.id,
        restaurantId: restaurant.id,
      } : null;
    }
    const outlet = await OutletModel.findByPk(scopeId);
    if (!outlet) return null;
    const restaurant = await RestaurantModel.findByPk(outlet.restaurantId);
    if (!restaurant) return null;
    const workspace = await WorkspaceModel.findByPk(restaurant.workspaceId);
    return workspace ? {
      organizationId: workspace.organizationId,
      workspaceId: workspace.id,
      restaurantId: restaurant.id,
      outletId: outlet.id,
    } : null;
  }

  function fixtureScopeContains(
    ancestor: { organizationId: string; workspaceId?: string; restaurantId?: string; outletId?: string },
    descendant: { organizationId: string; workspaceId?: string; restaurantId?: string; outletId?: string },
  ): boolean {
    if (ancestor.organizationId !== descendant.organizationId) return false;
    if (ancestor.outletId) return ancestor.outletId === descendant.outletId;
    if (ancestor.restaurantId) return ancestor.restaurantId === descendant.restaurantId;
    if (ancestor.workspaceId) return ancestor.workspaceId === descendant.workspaceId;
    return true;
  }
});

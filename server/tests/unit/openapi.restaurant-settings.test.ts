import { buildOpenApiSpec } from '../../src/infrastructure/openapi/openapi';

function createConfig() {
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
      passwordSaltRounds: 12,
      accessSecret: 'replace-with-a-long-random-string-at-least-32-chars',
      refreshSecret: 'replace-with-a-long-random-string-at-least-32-chars',
      issuer: 'restaurant-api',
      audience: 'restaurant-web',
      accessTokenExpiresIn: '15m',
      refreshTokenExpiresIn: '30d',
    },
    database: {
      enabled: false,
      poolMax: 5,
      idleTimeoutMillis: 1000,
      connectionTimeoutMillis: 1000,
    },
  } as const;
}

describe('openapi restaurant settings contract', () => {
  it('documents the restaurant and outlet settings endpoints with canonical schemas', () => {
    const spec = buildOpenApiSpec(createConfig() as never);

    expect(spec.paths['/api/v1/restaurants/{restaurantId}/settings']).toBeDefined();
    expect(spec.paths['/api/v1/restaurants/{restaurantId}/settings/notifications']).toBeDefined();
    expect(spec.paths['/api/v1/outlets/{outletId}/settings']).toBeDefined();

    expect(spec.components.parameters.RestaurantSettingsRestaurantId.name).toBe('restaurantId');
    expect(spec.components.parameters.OutletSettingsOutletId.name).toBe('outletId');

    expect(spec.components.schemas.RestaurantSettings.properties).toEqual(expect.objectContaining({
      restaurantId: expect.anything(),
      currency: expect.anything(),
      timezone: expect.anything(),
      locale: expect.anything(),
      businessHours: expect.anything(),
      serviceConfiguration: expect.anything(),
      receiptConfiguration: expect.anything(),
      orderNumberConfiguration: expect.anything(),
      kitchenConfiguration: expect.anything(),
      onlineOrderingConfiguration: expect.anything(),
      qrConfiguration: expect.anything(),
      taxConfiguration: expect.anything(),
    }));

    expect(spec.components.schemas.OutletSettings.properties).toEqual(expect.objectContaining({
      outletId: expect.anything(),
      code: expect.anything(),
      phone: expect.anything(),
      email: expect.anything(),
      openingTime: expect.anything(),
      closingTime: expect.anything(),
      capacity: expect.anything(),
      defaultPreparationTime: expect.anything(),
      receiptHeader: expect.anything(),
      receiptFooter: expect.anything(),
      address: expect.anything(),
    }));

    expect(spec.components.schemas.NotificationSettings.properties).toEqual(expect.objectContaining({
      restaurantId: expect.anything(),
      emailEnabled: expect.anything(),
      smsEnabled: expect.anything(),
      whatsappEnabled: expect.anything(),
      pushEnabled: expect.anything(),
    }));
  });
});
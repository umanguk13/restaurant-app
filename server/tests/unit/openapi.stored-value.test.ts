import { buildStoredValueOpenApiPaths } from '../../src/infrastructure/openapi/stored-value.openapi';

describe('stored-value OpenAPI paths', () => {
  it('documents protected financial commands with idempotency headers', () => {
    const paths = buildStoredValueOpenApiPaths('/api/v1');
    expect(paths['/api/v1/restaurants/{restaurantId}/gift-cards']?.post?.security).toEqual([{ bearerAuth: [] }]);
    expect(paths['/api/v1/restaurants/{restaurantId}/gift-cards']?.post?.parameters?.[0]).toMatchObject({ name: 'Idempotency-Key', required: true });
    expect(paths['/api/v1/gift-cards/redeem']?.post).toBeDefined();
    expect(paths['/api/v1/wallets/{walletId}/redeem']?.post).toBeDefined();
    expect(paths['/api/v1/wallets/{walletId}/adjust']?.post).toBeDefined();
  });
});

import { AppConfig } from '../../src/config/app.config';
import { buildOpenApiSpec } from '../../src/infrastructure/openapi/openapi';

describe('settings OpenAPI contract', () => {
  it('documents scope-aware listing, update, and reset endpoints', () => {
    const config = {
      apiPrefix: '/api',
      apiVersion: 'v1',
      serviceVersion: 'test',
    } as AppConfig;
    const spec = buildOpenApiSpec(config);
    const paths = spec.paths as Record<string, Record<string, unknown>>;

    expect(paths['/api/v1/settings']).toHaveProperty('get');
    expect(paths['/api/v1/settings/{key}']).toHaveProperty('put');
    expect(paths['/api/v1/settings/{key}/reset']).toHaveProperty('post');
    expect(spec.components.schemas).toHaveProperty('ResolvedSetting');
  });
});

export function buildSettingsOpenApiPaths(apiRoot: string): Record<string, unknown> {
  const scopeParameters = [
    { in: 'query', name: 'scopeType', required: true, schema: { type: 'string', enum: ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'] } },
    { in: 'query', name: 'scopeId', required: true, schema: { type: 'string', format: 'uuid' } },
  ];
  return {
    [`${apiRoot}/settings`]: {
      get: {
        summary: 'List supported settings resolved for an authorized tenant scope',
        parameters: scopeParameters,
        responses: {
          200: { description: 'Resolved setting values and their source scopes' },
          400: { description: 'Invalid scope' },
          401: { description: 'Authentication required' },
          403: { description: 'Settings read capability denied' },
        },
      },
    },
    [`${apiRoot}/settings/{key}`]: {
      put: {
        summary: 'Set a supported feature availability restriction at a tenant scope',
        parameters: [{ in: 'path', name: 'key', required: true, schema: { type: 'string', enum: ['features.onlineOrderingEnabled', 'features.qrOrderingEnabled'] } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['scopeType', 'scopeId', 'value'],
                properties: {
                  scopeType: { type: 'string', enum: ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'] },
                  scopeId: { type: 'string', format: 'uuid' },
                  value: { type: 'boolean' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Setting saved and effective values refreshed' }, 403: { description: 'Update denied or scope cannot configure this setting' } },
      },
    },
    [`${apiRoot}/settings/{key}/reset`]: {
      post: {
        summary: 'Remove a scope override and resolve the inherited value',
        parameters: [{ in: 'path', name: 'key', required: true, schema: { type: 'string' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['scopeType', 'scopeId'], properties: { scopeType: { type: 'string' }, scopeId: { type: 'string', format: 'uuid' } } } } } },
        responses: { 200: { description: 'Override removed' }, 403: { description: 'Update denied' } },
      },
    },
  };
}

export function buildSettingsOpenApiSchemas(): Record<string, unknown> {
  return {
    ResolvedSetting: {
      type: 'object',
      required: ['definition', 'value', 'sourceScope', 'isOverridden', 'isRestrictedByAncestor'],
      properties: {
        definition: { type: 'object', properties: { key: { type: 'string' }, label: { type: 'string' }, category: { type: 'string' }, allowedScopes: { type: 'array', items: { type: 'string' } }, inheritable: { type: 'boolean' } } },
        value: { type: 'boolean', nullable: true },
        sourceScope: { type: 'object', nullable: true, properties: { scopeType: { type: 'string' }, scopeId: { type: 'string', format: 'uuid' } } },
        isOverridden: { type: 'boolean' },
        isRestrictedByAncestor: { type: 'boolean' },
      },
    },
  };
}

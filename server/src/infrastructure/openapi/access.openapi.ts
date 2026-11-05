type AccessOpenApiParameter = {
  name: string;
  in: 'path' | 'query';
  required?: boolean;
  schema: Record<string, unknown>;
};

function uuid(name: string, location: 'path' | 'query', required = false): AccessOpenApiParameter {
  return { name, in: location, required, schema: { type: 'string', format: 'uuid' } };
}

function response(description: string, schemaName?: string) {
  return {
    description,
    ...(schemaName ? { content: { 'application/json': { schema: { $ref: `#/components/schemas/${schemaName}` } } } } : {}),
  };
}

function jsonBody(schemaName: string) {
  return { required: true, content: { 'application/json': { schema: { $ref: `#/components/schemas/${schemaName}` } } } };
}

function secured(summary: string, responses: Record<string, ReturnType<typeof response>>, parameters?: AccessOpenApiParameter[]) {
  return { summary, security: [{ bearerAuth: [] }], ...(parameters ? { parameters } : {}), responses };
}

export function buildAccessOpenApiPaths(apiRoot: string): Record<string, unknown> {
  const errors = {
    400: response('Validation or scope error', 'ApiError'),
    401: response('Authentication required', 'ApiError'),
    403: response('Insufficient capability or scope', 'ApiError'),
    404: response('Resource not found', 'ApiError'),
    409: response('Duplicate or protected system resource', 'ApiError'),
  };
  const listQuery: AccessOpenApiParameter[] = [
    { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
    { name: 'pageSize', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
    { name: 'search', in: 'query', schema: { type: 'string', maxLength: 120 } },
    { name: 'status', in: 'query', schema: { type: 'string' } },
  ];

  return {
    [`${apiRoot}/users`]: {
      get: secured('Search and paginate users in the authenticated organization', {
        200: response('User page', 'AccessUserListResponse'),
        ...errors,
      }, listQuery),
      post: {
        ...secured('Create a local user account. No invitation email is sent.', {
          201: response('Created user', 'AccessUserResponse'),
          ...errors,
        }),
        requestBody: jsonBody('CreateAccessUserRequest'),
      },
    },
    [`${apiRoot}/users/{id}`]: {
      get: secured('Get user, role assignments, and effective permissions by assigned scope', {
        200: response('User detail', 'AccessUserDetailResponse'),
        ...errors,
      }, [uuid('id', 'path', true)]),
      patch: {
        ...secured('Update user details or account status; deactivation revokes sessions', {
          200: response('Updated user', 'AccessUserResponse'),
          ...errors,
        }, [uuid('id', 'path', true)]),
        requestBody: jsonBody('UpdateAccessUserRequest'),
      },
    },
    [`${apiRoot}/users/{id}/roles`]: {
      get: secured('List user role assignments and their scopes', {
        200: response('Role assignment list', 'UserRoleAssignmentListResponse'),
        ...errors,
      }, [uuid('id', 'path', true)]),
      post: {
        ...secured('Assign an active role at an authorized hierarchy scope', {
          201: response('Role assignment', 'UserRoleAssignmentResponse'),
          ...errors,
        }, [uuid('id', 'path', true)]),
        requestBody: jsonBody('CreateUserRoleAssignmentRequest'),
      },
    },
    [`${apiRoot}/users/{id}/roles/{roleId}`]: {
      delete: secured('Remove a role assignment at the specified scope', {
        200: response('Role assignment removed'),
        ...errors,
      }, [
        uuid('id', 'path', true),
        uuid('roleId', 'path', true),
        { name: 'scopeType', in: 'query', required: true, schema: { type: 'string', enum: ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'] } },
        uuid('scopeId', 'query', true),
      ]),
    },
    [`${apiRoot}/roles`]: {
      get: secured('Search and paginate organization roles', {
        200: response('Role page', 'AccessRoleListResponse'),
        ...errors,
      }, listQuery),
      post: {
        ...secured('Create an organization role', { 201: response('Created role', 'AccessRoleResponse'), ...errors }),
        requestBody: jsonBody('CreateAccessRoleRequest'),
      },
    },
    [`${apiRoot}/roles/{id}`]: {
      get: secured('Get role metadata', { 200: response('Role detail', 'AccessRoleResponse'), ...errors }, [uuid('id', 'path', true)]),
      patch: {
        ...secured('Update role metadata or active status; INITIAL_ADMIN is protected', {
          200: response('Updated role', 'AccessRoleResponse'),
          ...errors,
        }, [uuid('id', 'path', true)]),
        requestBody: jsonBody('UpdateAccessRoleRequest'),
      },
    },
    [`${apiRoot}/roles/{id}/permissions`]: {
      get: secured('List permissions assigned to a role', {
        200: response('Role permission list', 'RolePermissionListResponse'),
        ...errors,
      }, [uuid('id', 'path', true)]),
      post: {
        ...secured('Grant a permission the actor is authorized to delegate', {
          201: response('Role permission assignment', 'RolePermissionResponse'),
          ...errors,
        }, [uuid('id', 'path', true)]),
        requestBody: jsonBody('CreateRolePermissionRequest'),
      },
    },
    [`${apiRoot}/roles/{id}/permissions/{permissionId}`]: {
      delete: secured('Revoke a role permission; INITIAL_ADMIN is protected', {
        200: response('Role permission removed'),
        ...errors,
      }, [uuid('id', 'path', true), uuid('permissionId', 'path', true)]),
    },
    [`${apiRoot}/permissions`]: {
      get: secured('List active and inactive permission catalog entries', {
        200: response('Permission page', 'AccessPermissionListResponse'),
        ...errors,
      }, [
        ...listQuery,
        { name: 'domain', in: 'query', schema: { type: 'string' } },
        { name: 'action', in: 'query', schema: { type: 'string' } },
        { name: 'scope', in: 'query', schema: { type: 'string', enum: ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'] } },
      ]),
    },
    [`${apiRoot}/permissions/{id}`]: {
      get: secured('Get one permission catalog entry', {
        200: response('Permission detail', 'AccessPermissionResponse'),
        ...errors,
      }, [uuid('id', 'path', true)]),
    },
  };
}

export function buildAccessOpenApiSchemas(): Record<string, unknown> {
  const scope = { type: 'string', enum: ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'] };
  const user = {
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid' },
      organizationId: { type: 'string', format: 'uuid' },
      email: { type: 'string', format: 'email' },
      firstName: { type: 'string' },
      lastName: { type: 'string' },
      displayName: { type: 'string', nullable: true },
      phone: { type: 'string', nullable: true },
      status: { type: 'string', enum: ['ACTIVE', 'INVITED', 'SUSPENDED', 'INACTIVE'] },
      createdAt: { type: 'string', format: 'date-time' },
      updatedAt: { type: 'string', format: 'date-time' },
    },
  };
  const role = {
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid' },
      organizationId: { type: 'string', format: 'uuid' },
      name: { type: 'string' },
      code: { type: 'string' },
      description: { type: 'string', nullable: true },
      status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
    },
  };
  const permission = {
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid' },
      code: { type: 'string' },
      name: { type: 'string' },
      description: { type: 'string', nullable: true },
      domain: { type: 'string' },
      action: { type: 'string' },
      scope,
      status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
    },
  };
  const paged = (itemSchema: string) => ({
    type: 'object',
    properties: {
      data: { type: 'array', items: { $ref: `#/components/schemas/${itemSchema}` } },
      pagination: {
        type: 'object',
        properties: {
          page: { type: 'integer' },
          pageSize: { type: 'integer' },
          total: { type: 'integer' },
          totalPages: { type: 'integer' },
        },
      },
    },
  });

  return {
    AccessUser: user,
    AccessRole: role,
    AccessPermission: permission,
    UserRoleAssignment: {
      type: 'object',
      properties: {
        assignment: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, userId: { type: 'string', format: 'uuid' }, roleId: { type: 'string', format: 'uuid' }, scopeType: scope, scopeId: { type: 'string', format: 'uuid' } } },
        role: { $ref: '#/components/schemas/AccessRole' },
      },
    },
    RolePermission: {
      type: 'object',
      properties: {
        assignment: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, roleId: { type: 'string', format: 'uuid' }, permissionId: { type: 'string', format: 'uuid' } } },
        permission: { $ref: '#/components/schemas/AccessPermission' },
      },
    },
    EffectivePermissionScope: {
      type: 'object',
      properties: {
        scopeType: scope,
        scopeId: { type: 'string', format: 'uuid' },
        capabilities: { type: 'array', items: { type: 'object', properties: { domain: { type: 'string' }, action: { type: 'string' }, scope } } },
      },
    },
    AccessUserListResponse: paged('AccessUser'),
    AccessRoleListResponse: paged('AccessRole'),
    AccessPermissionListResponse: paged('AccessPermission'),
    AccessPermissionResponse: { type: 'object', properties: { data: { $ref: '#/components/schemas/AccessPermission' } } },
    UserRoleAssignmentListResponse: paged('UserRoleAssignment'),
    RolePermissionListResponse: paged('RolePermission'),
    AccessUserResponse: { type: 'object', properties: { data: { $ref: '#/components/schemas/AccessUser' }, message: { type: 'string' } } },
    AccessUserDetailResponse: { type: 'object', properties: { data: { allOf: [{ $ref: '#/components/schemas/AccessUser' }, { type: 'object', properties: { roleAssignments: { type: 'array', items: { $ref: '#/components/schemas/UserRoleAssignment' } }, effectivePermissions: { type: 'array', items: { $ref: '#/components/schemas/EffectivePermissionScope' } } } }] } } },
    AccessRoleResponse: { type: 'object', properties: { data: { $ref: '#/components/schemas/AccessRole' } } },
    UserRoleAssignmentResponse: { type: 'object', properties: { data: { type: 'object' }, message: { type: 'string' } } },
    RolePermissionResponse: { type: 'object', properties: { data: { type: 'object' }, message: { type: 'string' } } },
    CreateAccessUserRequest: {
      type: 'object',
      required: ['organizationId', 'email', 'firstName', 'lastName'],
      properties: {
        organizationId: { type: 'string', format: 'uuid' },
        email: { type: 'string', format: 'email' },
        firstName: { type: 'string', maxLength: 120 },
        lastName: { type: 'string', maxLength: 120 },
        displayName: { type: 'string', nullable: true, maxLength: 250 },
        phone: { type: 'string', nullable: true, maxLength: 30 },
        password: { type: 'string', minLength: 12, maxLength: 200, writeOnly: true },
        status: { type: 'string', enum: ['ACTIVE', 'INVITED', 'SUSPENDED', 'INACTIVE'] },
      },
    },
    UpdateAccessUserRequest: {
      type: 'object',
      minProperties: 1,
      properties: {
        email: { type: 'string', format: 'email' },
        firstName: { type: 'string', maxLength: 120 },
        lastName: { type: 'string', maxLength: 120 },
        displayName: { type: 'string', nullable: true, maxLength: 250 },
        phone: { type: 'string', nullable: true, maxLength: 30 },
        status: { type: 'string', enum: ['ACTIVE', 'INVITED', 'SUSPENDED', 'INACTIVE'] },
      },
    },
    CreateAccessRoleRequest: {
      type: 'object',
      required: ['organizationId', 'name', 'code'],
      properties: {
        organizationId: { type: 'string', format: 'uuid' },
        name: { type: 'string', minLength: 2, maxLength: 200 },
        code: { type: 'string', minLength: 2, maxLength: 80 },
        description: { type: 'string', nullable: true, maxLength: 500 },
      },
    },
    UpdateAccessRoleRequest: {
      type: 'object',
      minProperties: 1,
      properties: {
        name: { type: 'string', minLength: 2, maxLength: 200 },
        code: { type: 'string', minLength: 2, maxLength: 80 },
        description: { type: 'string', nullable: true, maxLength: 500 },
        status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
      },
    },
    CreateUserRoleAssignmentRequest: {
      type: 'object',
      required: ['roleId'],
      properties: { roleId: { type: 'string', format: 'uuid' }, scopeType: scope, scopeId: { type: 'string', format: 'uuid' } },
    },
    CreateRolePermissionRequest: {
      type: 'object',
      required: ['permissionId'],
      properties: { permissionId: { type: 'string', format: 'uuid' } },
    },
  };
}

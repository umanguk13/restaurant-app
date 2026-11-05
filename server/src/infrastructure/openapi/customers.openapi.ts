type OpenApiOperation = { summary: string; security?: Array<Record<string, string[]>>; parameters?: Array<Record<string, unknown>>; requestBody?: Record<string, unknown>; responses: Record<string, unknown> };
function errorResponses() { return { 400: { description: 'Validation error' }, 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' }, 404: { description: 'Not found' }, 409: { description: 'Conflict' }, 500: { description: 'Server error' } }; }
const secured = [{ bearerAuth: [] }];
export function buildCustomersOpenApiPaths(apiRoot: string): Record<string, Record<string, OpenApiOperation>> {
  const customer = { $ref: '#/components/schemas/Customer' };
  const address = { $ref: '#/components/schemas/CustomerAddress' };
  const queryParam = (name: string, schema: Record<string, unknown>) => ({ name, in: 'query', required: false, schema });
  const customerListQuery = [
    queryParam('page', { type: 'integer', minimum: 1 }),
    queryParam('pageSize', { type: 'integer', minimum: 1, maximum: 100 }),
    queryParam('search', { type: 'string', maxLength: 120 }),
    queryParam('phone', { type: 'string', maxLength: 30 }),
    queryParam('email', { type: 'string', format: 'email' }),
    queryParam('status', { type: 'string', enum: ['ACTIVE', 'INACTIVE'] }),
    queryParam('createdFrom', { type: 'string', format: 'date' }),
    queryParam('createdTo', { type: 'string', format: 'date' }),
    queryParam('sortBy', { type: 'string', enum: ['createdAt', 'updatedAt', 'firstName', 'lastName', 'customerNumber'] }),
    queryParam('sortOrder', { type: 'string', enum: ['asc', 'desc'] }),
  ];
  const customerOrderQuery = [
    queryParam('page', { type: 'integer', minimum: 1 }),
    queryParam('pageSize', { type: 'integer', minimum: 1, maximum: 100 }),
    queryParam('sortBy', { type: 'string', enum: ['createdAt', 'updatedAt', 'orderNumber'] }),
    queryParam('sortOrder', { type: 'string', enum: ['asc', 'desc'] }),
  ];
  return {
    [`${apiRoot}/customers`]: {
      get: { summary: 'List customers', security: secured, parameters: customerListQuery, responses: { 200: { description: 'Paginated customer list' }, ...errorResponses() } },
      post: { summary: 'Create customer', security: secured, requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CustomerCreateRequest' } } } }, responses: { 201: { description: 'Customer created', content: { 'application/json': { schema: { type: 'object', properties: { data: customer } } } } }, ...errorResponses() } },
    },
    [`${apiRoot}/customers/{customerId}`]: {
      get: { summary: 'Get customer', security: secured, parameters: [{ name: 'customerId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { 200: { description: 'Customer', content: { 'application/json': { schema: { type: 'object', properties: { data: customer } } } } }, ...errorResponses() } },
      patch: { summary: 'Update customer', security: secured, parameters: [{ name: 'customerId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CustomerUpdateRequest' } } } }, responses: { 200: { description: 'Customer updated' }, ...errorResponses() } },
      delete: { summary: 'Deactivate customer', security: secured, parameters: [{ name: 'customerId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { 200: { description: 'Customer deactivated' }, ...errorResponses() } },
    },
    [`${apiRoot}/customers/{customerId}/addresses`]: {
      get: { summary: 'List customer addresses', security: secured, parameters: [{ name: 'customerId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { 200: { description: 'Address list' }, ...errorResponses() } },
      post: { summary: 'Create customer address', security: secured, parameters: [{ name: 'customerId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CustomerAddressCreateRequest' } } } }, responses: { 201: { description: 'Address created' }, ...errorResponses() } },
    },
    [`${apiRoot}/customers/{customerId}/addresses/{addressId}`]: {
      get: { summary: 'Get customer address', security: secured, parameters: [{ name: 'customerId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }, { name: 'addressId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { 200: { description: 'Address', content: { 'application/json': { schema: { type: 'object', properties: { data: address } } } } }, ...errorResponses() } },
      patch: { summary: 'Update customer address', security: secured, parameters: [{ name: 'customerId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }, { name: 'addressId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CustomerAddressUpdateRequest' } } } }, responses: { 200: { description: 'Address updated' }, ...errorResponses() } },
      delete: { summary: 'Delete customer address', security: secured, parameters: [{ name: 'customerId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }, { name: 'addressId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { 200: { description: 'Address deleted' }, ...errorResponses() } },
    },
    [`${apiRoot}/customers/{customerId}/orders`]: { get: { summary: 'List customer order history', security: secured, parameters: [{ name: 'customerId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }, ...customerOrderQuery], responses: { 200: { description: 'Paginated customer order history' }, ...errorResponses() } } },
  };
}

export function buildCustomersOpenApiSchemas() {
  return {
    Customer: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, organizationId: { type: 'string', format: 'uuid' }, workspaceId: { type: 'string', format: 'uuid' }, restaurantId: { type: 'string', format: 'uuid' }, customerNumber: { type: 'string' }, firstName: { type: 'string' }, lastName: { type: 'string' }, displayName: { type: 'string', nullable: true }, phone: { type: 'string', nullable: true }, email: { type: 'string', format: 'email', nullable: true }, dateOfBirth: { type: 'string', format: 'date', nullable: true }, gender: { type: 'string', nullable: true }, notes: { type: 'string', nullable: true }, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } } },
    CustomerAddress: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, customerId: { type: 'string', format: 'uuid' }, label: { type: 'string', nullable: true }, recipientName: { type: 'string', nullable: true }, phone: { type: 'string', nullable: true }, addressLine1: { type: 'string' }, addressLine2: { type: 'string', nullable: true }, landmark: { type: 'string', nullable: true }, city: { type: 'string' }, state: { type: 'string', nullable: true }, postalCode: { type: 'string', nullable: true }, country: { type: 'string' }, latitude: { type: 'string', nullable: true }, longitude: { type: 'string', nullable: true }, isDefault: { type: 'boolean' } } },
    CustomerCreateRequest: { type: 'object', required: ['firstName', 'lastName'], properties: { firstName: { type: 'string' }, lastName: { type: 'string' }, displayName: { type: 'string', nullable: true }, phone: { type: 'string', nullable: true }, email: { type: 'string', format: 'email', nullable: true }, dateOfBirth: { type: 'string', format: 'date', nullable: true }, gender: { type: 'string', nullable: true }, notes: { type: 'string', nullable: true }, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] } } },
    CustomerUpdateRequest: { type: 'object', minProperties: 1, properties: { firstName: { type: 'string' }, lastName: { type: 'string' }, displayName: { type: 'string', nullable: true }, phone: { type: 'string', nullable: true }, email: { type: 'string', format: 'email', nullable: true }, dateOfBirth: { type: 'string', format: 'date', nullable: true }, gender: { type: 'string', nullable: true }, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] }, notes: { type: 'string', nullable: true } } },
    CustomerAddressCreateRequest: { type: 'object', required: ['addressLine1', 'city', 'country'], properties: { addressLine1: { type: 'string' }, addressLine2: { type: 'string', nullable: true }, city: { type: 'string' }, state: { type: 'string', nullable: true }, country: { type: 'string' }, label: { type: 'string', nullable: true }, recipientName: { type: 'string', nullable: true }, phone: { type: 'string', nullable: true }, landmark: { type: 'string', nullable: true }, postalCode: { type: 'string', nullable: true }, latitude: { type: 'string', nullable: true }, longitude: { type: 'string', nullable: true }, isDefault: { type: 'boolean' } } },
    CustomerAddressUpdateRequest: { type: 'object', minProperties: 1, properties: { addressLine1: { type: 'string' }, addressLine2: { type: 'string', nullable: true }, city: { type: 'string' }, state: { type: 'string', nullable: true }, country: { type: 'string' }, label: { type: 'string', nullable: true }, recipientName: { type: 'string', nullable: true }, phone: { type: 'string', nullable: true }, landmark: { type: 'string', nullable: true }, postalCode: { type: 'string', nullable: true }, latitude: { type: 'string', nullable: true }, longitude: { type: 'string', nullable: true }, isDefault: { type: 'boolean' } } },
  };
}

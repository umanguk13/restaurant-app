import { AppConfig } from '../../config/app.config';
import { buildCatalogOpenApiPaths, buildCatalogOpenApiSchemas } from './catalog.openapi';
import { buildInventoryOpenApiPaths, buildInventoryOpenApiSchemas } from './inventory.openapi';
import { buildInventoryReplenishmentOpenApiPaths, buildInventoryReplenishmentOpenApiSchemas } from './inventory-replenishment.openapi';
import { buildInventoryRecipesOpenApiPaths, buildInventoryRecipesOpenApiSchemas } from './inventory-recipes.openapi';
import { buildInventoryConsumptionsOpenApiPaths, buildInventoryConsumptionsOpenApiSchemas } from './inventory-consumptions.openapi';
import { buildProcurementOpenApiPaths, buildProcurementOpenApiSchemas } from './procurement.openapi';
import { buildPaymentsOpenApiPaths, buildPaymentsOpenApiSchemas } from './payments.openapi';
import { buildKitchenOpenApiPaths, buildKitchenOpenApiSchemas } from './kitchen.openapi';
import { buildOrdersOpenApiPaths, buildOrdersOpenApiSchemas } from './orders.openapi';
import { buildOnlineOrderingOpenApiPaths, buildOnlineOrderingOpenApiSchemas } from './online-ordering.openapi';
import { buildCustomersOpenApiPaths, buildCustomersOpenApiSchemas } from './customers.openapi';
import { buildLoyaltyOpenApiPaths, buildLoyaltyOpenApiSchemas } from './loyalty.openapi';
import { buildReportingOpenApiPaths, buildReportingOpenApiSchemas } from './reporting.openapi';
import { buildNotificationsOpenApiPaths, buildNotificationsOpenApiSchemas } from './notifications.openapi';
import { buildWorkforceOpenApiPaths, buildWorkforceOpenApiSchemas } from './workforce.openapi';
import { buildWorkforceLeaveOpenApiPaths, buildWorkforceLeaveOpenApiSchemas } from './workforce-leave.openapi';
import { buildWorkforcePerformanceOpenApiPaths, buildWorkforcePerformanceOpenApiSchemas } from './workforce-performance.openapi';
import { buildExpensesOpenApiPaths, buildExpensesOpenApiSchemas } from './expenses.openapi';
import { buildFeedbackOpenApiPaths, buildFeedbackOpenApiSchemas } from './feedback.openapi';
import { buildCrmEngagementOpenApiPaths, buildCrmEngagementOpenApiSchemas } from './crm-engagement.openapi';
import { buildStoredValueOpenApiPaths, buildStoredValueOpenApiSchemas } from './stored-value.openapi';
import { buildIntegrationOpenApiPaths, buildIntegrationOpenApiSchemas } from './integration.openapi';
import { buildAccessOpenApiPaths, buildAccessOpenApiSchemas } from './access.openapi';
import { buildSettingsOpenApiPaths, buildSettingsOpenApiSchemas } from './settings.openapi';

export function buildOpenApiSpec(config: AppConfig): any {
  const apiRoot = `${config.apiPrefix}/${config.apiVersion}`;
  return {
    openapi: '3.0.3',
    info: {
      title: 'Restaurant Operations & Management Platform API',
      version: config.serviceVersion,
      description: 'Backend foundation for the restaurant operations platform.',
    },
    security: [
      {
        bearerAuth: [],
      },
    ],
    servers: [
      {
        url: apiRoot,
        description: 'Versioned API root',
      },
    ],
    paths: {
      [`${apiRoot}/health`]: {
        security: [],
        get: {
          summary: 'Liveness check',
          responses: {
            200: {
              description: 'API process liveness and safe dependency status, including Redis state/latency when enabled.',
            },
          },
        },
      },
      [`${apiRoot}/health/readiness`]: {
        security: [],
        get: {
          summary: 'Readiness check',
          responses: {
            200: { description: 'Database ready; Redis may be disabled or degraded because core requests fall back to PostgreSQL.' },
            503: { description: 'PostgreSQL is unavailable.' },
          },
        },
      },
      [`${apiRoot}/auth/login`]: {
        security: [],
        post: { summary: 'Login', responses: { 200: { description: 'Access token issued' }, 401: { description: 'Invalid credentials' } } },
      },
      [`${apiRoot}/auth/refresh`]: {
        security: [],
        post: { summary: 'Refresh access token', responses: { 200: { description: 'Tokens rotated' }, 401: { description: 'Invalid refresh token' } } },
      },
      [`${apiRoot}/auth/logout`]: {
        post: { summary: 'Logout', responses: { 200: { description: 'Session revoked' }, 401: { description: 'Unauthorized' } } },
      },
      [`${apiRoot}/auth/me`]: {
        get: { summary: 'Get authenticated user', responses: { 200: { description: 'Authenticated user' }, 401: { description: 'Unauthorized' } } },
      },
      [`${apiRoot}/auth/capabilities`]: {
        get: {
          summary: 'Get effective capabilities for an authenticated tenant scope',
          parameters: [
            { in: 'query', name: 'scopeType', required: true, schema: { type: 'string', enum: ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'] } },
            { in: 'query', name: 'scopeId', required: true, schema: { type: 'string', format: 'uuid' } },
          ],
          responses: {
            200: { description: 'Effective capabilities resolved for the authenticated user and requested scope' },
            400: { description: 'Invalid or incomplete scope parameters' },
            401: { description: 'Unauthorized' },
            403: { description: 'Scope outside the authenticated organization or not authorized' },
            503: { description: 'Authorization data unavailable' },
          },
        },
      },
      [`${apiRoot}/auth/context-options`]: {
        get: {
          summary: 'Get authorized tenant context options, including the server-derived restaurant binding',
          responses: {
            200: { description: 'Authorized organization and descendant workspace, restaurant, and outlet options; restaurantBoundRestaurantId is the assigned restaurant for restaurant-bound identities, otherwise null' },
            401: { description: 'Unauthorized' },
            403: { description: 'Selected tenant context is outside the authenticated user assignments' },
            400: { description: 'An authorized outlet must be selected before accessing outlet-scoped data' },
            503: { description: 'Authorization data unavailable' },
          },
        },
      },
      [`${apiRoot}/auth/password`]: {
        patch: { summary: 'Change password', responses: { 200: { description: 'Password changed' }, 401: { description: 'Unauthorized' } } },
      },
      [`${apiRoot}/users`]: {
        get: { summary: 'List users', responses: { 200: { description: 'Users list' } } },
        post: { summary: 'Create user', responses: { 201: { description: 'User created' } } },
      },
      [`${apiRoot}/users/{id}`]: {
        get: { summary: 'Get user', responses: { 200: { description: 'User' }, 404: { description: 'Not found' } } },
        patch: { summary: 'Update user', responses: { 200: { description: 'User updated' } } },
      },
      [`${apiRoot}/users/{id}/roles`]: {
        get: { summary: 'List user roles', responses: { 200: { description: 'User roles' } } },
        post: { summary: 'Assign role to user', responses: { 201: { description: 'Role assigned' } } },
      },
      [`${apiRoot}/users/{id}/roles/{roleId}`]: {
        delete: { summary: 'Remove role from user', responses: { 200: { description: 'Role removed' } } },
      },
      [`${apiRoot}/roles`]: {
        get: { summary: 'List roles', responses: { 200: { description: 'Roles list' } } },
        post: { summary: 'Create role', responses: { 201: { description: 'Role created' } } },
      },
      [`${apiRoot}/roles/{id}`]: {
        get: { summary: 'Get role', responses: { 200: { description: 'Role' }, 404: { description: 'Not found' } } },
        patch: { summary: 'Update role', responses: { 200: { description: 'Role updated' } } },
      },
      [`${apiRoot}/roles/{id}/permissions`]: {
        get: { summary: 'List role permissions', responses: { 200: { description: 'Role permissions' } } },
        post: { summary: 'Assign permission to role', responses: { 201: { description: 'Permission assigned' } } },
      },
      [`${apiRoot}/roles/{id}/permissions/{permissionId}`]: {
        delete: { summary: 'Remove permission from role', responses: { 200: { description: 'Permission removed' } } },
      },
      [`${apiRoot}/permissions`]: {
        get: { summary: 'List permissions', responses: { 200: { description: 'Permissions list' } } },
      },
      [`${apiRoot}/permissions/{id}`]: {
        get: { summary: 'Get permission', responses: { 200: { description: 'Permission' }, 404: { description: 'Not found' } } },
      },
      [`${apiRoot}/audit-logs`]: {
        security: [
          {
            bearerAuth: [],
          },
        ],
        get: {
          summary: 'List audit logs',
          parameters: [
            { $ref: '#/components/parameters/AuditOrganizationId' },
            { $ref: '#/components/parameters/AuditWorkspaceId' },
            { $ref: '#/components/parameters/AuditRestaurantId' },
            { $ref: '#/components/parameters/AuditOutletId' },
            { $ref: '#/components/parameters/AuditActorUserId' },
            { $ref: '#/components/parameters/AuditDomain' },
            { $ref: '#/components/parameters/AuditAction' },
            { $ref: '#/components/parameters/AuditStatus' },
            { $ref: '#/components/parameters/AuditResourceType' },
            { $ref: '#/components/parameters/AuditResourceId' },
            { $ref: '#/components/parameters/AuditRequestId' },
            { $ref: '#/components/parameters/AuditFromDate' },
            { $ref: '#/components/parameters/AuditToDate' },
            { $ref: '#/components/parameters/AuditPage' },
            { $ref: '#/components/parameters/AuditPageSize' },
            { $ref: '#/components/parameters/AuditSortBy' },
            { $ref: '#/components/parameters/AuditSortOrder' },
          ],
          responses: {
            200: {
              description: 'Audit log list',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/AuditLogListResponse' },
                },
              },
            },
            400: { description: 'Validation error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            401: { description: 'Unauthorized', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            403: { description: 'Forbidden', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            500: { description: 'Server error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
          },
        },
      },
      [`${apiRoot}/audit-logs/{id}`]: {
        security: [
          {
            bearerAuth: [],
          },
        ],
        get: {
          summary: 'Get audit log',
          parameters: [
            { $ref: '#/components/parameters/AuditId' },
          ],
          responses: {
            200: {
              description: 'Audit log',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/AuditLogResponse' },
                },
              },
            },
            400: { description: 'Validation error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            401: { description: 'Unauthorized', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            403: { description: 'Forbidden', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            404: { description: 'Not found', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            500: { description: 'Server error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
          },
        },
      },
      ...buildCatalogOpenApiPaths(apiRoot),
      ...buildInventoryOpenApiPaths(apiRoot),
      ...buildInventoryReplenishmentOpenApiPaths(apiRoot),
      ...buildInventoryRecipesOpenApiPaths(apiRoot),
      ...buildInventoryConsumptionsOpenApiPaths(apiRoot),
      ...buildProcurementOpenApiPaths(apiRoot),
      ...buildPaymentsOpenApiPaths(apiRoot),
      ...buildKitchenOpenApiPaths(apiRoot),
      ...buildOrdersOpenApiPaths(apiRoot),
      ...buildOnlineOrderingOpenApiPaths(apiRoot),
      ...buildCustomersOpenApiPaths(apiRoot),
      ...buildLoyaltyOpenApiPaths(apiRoot),
      ...buildReportingOpenApiPaths(apiRoot),
      ...buildNotificationsOpenApiPaths(apiRoot),
      ...buildWorkforceOpenApiPaths(apiRoot),
      ...buildWorkforceLeaveOpenApiPaths(apiRoot),
      ...buildWorkforcePerformanceOpenApiPaths(apiRoot),
      ...buildExpensesOpenApiPaths(apiRoot),
      ...buildFeedbackOpenApiPaths(apiRoot),
      ...buildCrmEngagementOpenApiPaths(apiRoot),
      ...buildStoredValueOpenApiPaths(apiRoot),
      ...buildIntegrationOpenApiPaths(apiRoot),
      ...buildAccessOpenApiPaths(apiRoot),
      ...buildSettingsOpenApiPaths(apiRoot),
      [`${apiRoot}/restaurants/{restaurantId}/settings`]: {
        security: [
          {
            bearerAuth: [],
          },
        ],
        get: {
          summary: 'Get restaurant settings',
          parameters: [
            { $ref: '#/components/parameters/RestaurantSettingsRestaurantId' },
          ],
          responses: {
            200: {
              description: 'Restaurant settings',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/RestaurantSettingsResponse' },
                },
              },
            },
            401: { description: 'Unauthorized', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            403: { description: 'Forbidden', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            404: { description: 'Not found', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            500: { description: 'Server error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
          },
        },
        put: {
          summary: 'Save restaurant settings',
          parameters: [
            { $ref: '#/components/parameters/RestaurantSettingsRestaurantId' },
          ],
          responses: {
            200: {
              description: 'Restaurant settings saved',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/RestaurantSettingsResponse' },
                },
              },
            },
            400: { description: 'Validation error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            401: { description: 'Unauthorized', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            403: { description: 'Forbidden', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            500: { description: 'Server error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
          },
        },
      },
      [`${apiRoot}/restaurants/{restaurantId}/settings/notifications`]: {
        security: [
          {
            bearerAuth: [],
          },
        ],
        get: {
          summary: 'Get notification settings',
          parameters: [
            { $ref: '#/components/parameters/RestaurantSettingsRestaurantId' },
          ],
          responses: {
            200: {
              description: 'Notification settings',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/NotificationSettingsResponse' },
                },
              },
            },
            401: { description: 'Unauthorized', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            403: { description: 'Forbidden', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            404: { description: 'Not found', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            500: { description: 'Server error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
          },
        },
        put: {
          summary: 'Save notification settings',
          parameters: [
            { $ref: '#/components/parameters/RestaurantSettingsRestaurantId' },
          ],
          responses: {
            200: {
              description: 'Notification settings saved',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/NotificationSettingsResponse' },
                },
              },
            },
            400: { description: 'Validation error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            401: { description: 'Unauthorized', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            403: { description: 'Forbidden', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            500: { description: 'Server error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
          },
        },
      },
      [`${apiRoot}/outlets/{outletId}/settings`]: {
        security: [
          {
            bearerAuth: [],
          },
        ],
        get: {
          summary: 'Get outlet settings',
          parameters: [
            { $ref: '#/components/parameters/OutletSettingsOutletId' },
          ],
          responses: {
            200: {
              description: 'Outlet settings',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/OutletSettingsResponse' },
                },
              },
            },
            401: { description: 'Unauthorized', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            403: { description: 'Forbidden', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            404: { description: 'Not found', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            500: { description: 'Server error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
          },
        },
        put: {
          summary: 'Save outlet settings',
          parameters: [
            { $ref: '#/components/parameters/OutletSettingsOutletId' },
          ],
          responses: {
            200: {
              description: 'Outlet settings saved',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/OutletSettingsResponse' },
                },
              },
            },
            400: { description: 'Validation error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            401: { description: 'Unauthorized', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            403: { description: 'Forbidden', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
            500: { description: 'Server error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      parameters: {
        AuditId: {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string', format: 'uuid' },
        },
        AuditOrganizationId: {
          name: 'organizationId',
          in: 'query',
          required: false,
          schema: { type: 'string', format: 'uuid' },
        },
        AuditWorkspaceId: {
          name: 'workspaceId',
          in: 'query',
          required: false,
          schema: { type: 'string', format: 'uuid' },
        },
        AuditRestaurantId: {
          name: 'restaurantId',
          in: 'query',
          required: false,
          schema: { type: 'string', format: 'uuid' },
        },
        AuditOutletId: {
          name: 'outletId',
          in: 'query',
          required: false,
          schema: { type: 'string', format: 'uuid' },
        },
        AuditActorUserId: {
          name: 'actorUserId',
          in: 'query',
          required: false,
          schema: { type: 'string', format: 'uuid' },
        },
        AuditDomain: {
          name: 'domain',
          in: 'query',
          required: false,
          schema: { type: 'string', enum: ['AUTH', 'ACCESS', 'TENANCY', 'AUTHORIZATION', 'SYSTEM', 'MENU', 'ORDER', 'KITCHEN', 'INVENTORY', 'PROCUREMENT', 'PAYMENT', 'CUSTOMER', 'REPORT', 'ONLINE_ORDERING', 'SETTINGS'] },
        },
        AuditAction: {
          name: 'action',
          in: 'query',
          required: false,
          schema: { type: 'string', enum: ['CREATE', 'UPDATE', 'DELETE', 'READ', 'LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'PASSWORD_CHANGED', 'TOKEN_REFRESHED', 'ROLE_ASSIGNED', 'ROLE_REMOVED', 'PERMISSION_GRANTED', 'PERMISSION_REVOKED', 'AUTHORIZATION_DENIED', 'EXPORT', 'IMPORT', 'CONFIG_CHANGED', 'ORDER_CREATED', 'ORDER_UPDATED', 'ORDER_PLACED', 'ORDER_CONFIRMED', 'ORDER_CANCELLED', 'ORDER_STATUS_CHANGED', 'ORDER_DISCOUNT_CHANGED', 'ORDER_ITEM_CHANGED'] },
        },
        AuditStatus: {
          name: 'status',
          in: 'query',
          required: false,
          schema: { type: 'string', enum: ['SUCCESS', 'FAILURE', 'DENIED'] },
        },
        AuditResourceType: {
          name: 'resourceType',
          in: 'query',
          required: false,
          schema: { type: 'string', maxLength: 120 },
        },
        AuditResourceId: {
          name: 'resourceId',
          in: 'query',
          required: false,
          schema: { type: 'string', format: 'uuid' },
        },
        AuditRequestId: {
          name: 'requestId',
          in: 'query',
          required: false,
          schema: { type: 'string', maxLength: 120 },
        },
        AuditFromDate: {
          name: 'fromDate',
          in: 'query',
          required: false,
          schema: { type: 'string', format: 'date-time' },
        },
        AuditToDate: {
          name: 'toDate',
          in: 'query',
          required: false,
          schema: { type: 'string', format: 'date-time' },
        },
        AuditPage: {
          name: 'page',
          in: 'query',
          required: false,
          schema: { type: 'integer', minimum: 1 },
        },
        AuditPageSize: {
          name: 'pageSize',
          in: 'query',
          required: false,
          schema: { type: 'integer', minimum: 1, maximum: 100 },
        },
        AuditSortBy: {
          name: 'sortBy',
          in: 'query',
          required: false,
          schema: { type: 'string', enum: ['createdAt'] },
        },
        AuditSortOrder: {
          name: 'sortOrder',
          in: 'query',
          required: false,
          schema: { type: 'string', enum: ['asc', 'desc'] },
        },
        RestaurantSettingsRestaurantId: {
          name: 'restaurantId',
          in: 'path',
          required: true,
          schema: { type: 'string', format: 'uuid' },
        },
        OutletSettingsOutletId: {
          name: 'outletId',
          in: 'path',
          required: true,
          schema: { type: 'string', format: 'uuid' },
        },
      },
      schemas: {
        ApiError: {
          type: 'object',
          properties: {
            error: {
              type: 'object',
              properties: {
                code: { type: 'string' },
                message: { type: 'string' },
                details: { type: 'object' },
              },
            },
            requestId: { type: 'string' },
          },
        },
        Unauthorized: {
          description: 'Authentication is required or the provided token is invalid.',
        },
        Forbidden: {
          description: 'The authenticated user does not have permission to perform the requested action.',
        },
        Pagination: {
          type: 'object',
          properties: {
            page: { type: 'integer' },
            pageSize: { type: 'integer' },
            total: { type: 'integer' },
            totalPages: { type: 'integer' },
          },
        },
        RequestContext: {
          type: 'object',
          properties: {
            organizationId: { type: 'string', format: 'uuid', nullable: true },
            workspaceId: { type: 'string', format: 'uuid', nullable: true },
            restaurantId: { type: 'string', format: 'uuid', nullable: true },
            outletId: { type: 'string', format: 'uuid', nullable: true },
            requestId: { type: 'string' },
            correlationId: { type: 'string' },
            traceId: { type: 'string', nullable: true },
            spanId: { type: 'string', nullable: true },
          },
        },
        User: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            organizationId: { type: 'string', format: 'uuid' },
            email: { type: 'string' },
            firstName: { type: 'string' },
            lastName: { type: 'string' },
            displayName: { type: 'string', nullable: true },
            phone: { type: 'string', nullable: true },
            status: { type: 'string' },
          },
        },
        Role: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            organizationId: { type: 'string', format: 'uuid' },
            name: { type: 'string' },
            code: { type: 'string' },
            description: { type: 'string', nullable: true },
            status: { type: 'string' },
          },
        },
        Permission: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            code: { type: 'string' },
            name: { type: 'string' },
            description: { type: 'string', nullable: true },
            domain: { type: 'string' },
            action: { type: 'string' },
            scope: { type: 'string' },
            status: { type: 'string' },
          },
        },
        UserRoleAssignment: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            userId: { type: 'string', format: 'uuid' },
            roleId: { type: 'string', format: 'uuid' },
            scopeType: { type: 'string' },
            scopeId: { type: 'string', format: 'uuid' },
          },
        },
        RolePermission: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            roleId: { type: 'string', format: 'uuid' },
            permissionId: { type: 'string', format: 'uuid' },
          },
        },
        AuditLog: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            organizationId: { type: 'string', format: 'uuid' },
            workspaceId: { type: 'string', format: 'uuid', nullable: true },
            restaurantId: { type: 'string', format: 'uuid', nullable: true },
            outletId: { type: 'string', format: 'uuid', nullable: true },
            actorType: { type: 'string', enum: ['USER', 'SYSTEM', 'ANONYMOUS'] },
            actorUserId: { type: 'string', format: 'uuid', nullable: true },
            sessionId: { type: 'string', format: 'uuid', nullable: true },
            requestId: { type: 'string', nullable: true },
            action: { type: 'string', enum: ['CREATE', 'UPDATE', 'DELETE', 'READ', 'LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'PASSWORD_CHANGED', 'TOKEN_REFRESHED', 'ROLE_ASSIGNED', 'ROLE_REMOVED', 'PERMISSION_GRANTED', 'PERMISSION_REVOKED', 'AUTHORIZATION_DENIED', 'EXPORT', 'IMPORT', 'CONFIG_CHANGED'] },
            domain: { type: 'string', enum: ['AUTH', 'ACCESS', 'TENANCY', 'AUTHORIZATION', 'SYSTEM', 'MENU', 'ORDER', 'KITCHEN', 'INVENTORY', 'PROCUREMENT', 'PAYMENT', 'CUSTOMER', 'REPORT', 'ONLINE_ORDERING', 'SETTINGS'] },
            resourceType: { type: 'string', nullable: true },
            resourceId: { type: 'string', format: 'uuid', nullable: true },
            scope: { type: 'string', enum: ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'] },
            scopeType: { type: 'string', enum: ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'] },
            scopeId: { type: 'string', format: 'uuid' },
            status: { type: 'string', enum: ['SUCCESS', 'FAILURE', 'DENIED'] },
            ipAddress: { type: 'string', nullable: true },
            userAgent: { type: 'string', nullable: true },
            metadata: { type: 'object', nullable: true },
            beforeState: { type: 'object', nullable: true },
            afterState: { type: 'object', nullable: true },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
        AuditLogListResponse: {
          type: 'object',
          properties: {
            data: {
              type: 'array',
              items: { $ref: '#/components/schemas/AuditLog' },
            },
            pagination: { $ref: '#/components/schemas/Pagination' },
          },
        },
        AuditLogResponse: {
          type: 'object',
          properties: {
            data: { $ref: '#/components/schemas/AuditLog' },
          },
        },
        Address: {
          type: 'object',
          properties: {
            line1: { type: 'string' },
            line2: { type: 'string', nullable: true },
            city: { type: 'string' },
            state: { type: 'string', nullable: true },
            country: { type: 'string' },
            postalCode: { type: 'string', nullable: true },
          },
        },
        BusinessHoursPeriod: {
          type: 'object',
          properties: {
            label: { type: 'string', nullable: true },
            openTime: { type: 'string' },
            closeTime: { type: 'string' },
          },
        },
        BusinessHoursDay: {
          type: 'object',
          properties: {
            dayOfWeek: { type: 'string', enum: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] },
            enabled: { type: 'boolean' },
            periods: {
              type: 'array',
              items: { $ref: '#/components/schemas/BusinessHoursPeriod' },
            },
          },
        },
        BusinessHoursSchedule: {
          type: 'object',
          properties: {
            days: {
              type: 'array',
              items: { $ref: '#/components/schemas/BusinessHoursDay' },
            },
          },
        },
        ServiceConfiguration: {
          type: 'object',
          properties: {
            dineIn: { type: 'boolean' },
            takeaway: { type: 'boolean' },
            delivery: { type: 'boolean' },
            pickup: { type: 'boolean' },
            onlineOrdering: { type: 'boolean' },
            qrOrdering: { type: 'boolean' },
          },
        },
        ReceiptConfiguration: {
          type: 'object',
          properties: {
            receiptHeader: { type: 'string', nullable: true },
            receiptFooter: { type: 'string', nullable: true },
            showRestaurantAddress: { type: 'boolean' },
            showOutletAddress: { type: 'boolean' },
            showCustomerPhone: { type: 'boolean' },
            showTaxBreakdown: { type: 'boolean' },
            showDiscount: { type: 'boolean' },
            showOrderNumber: { type: 'boolean' },
          },
        },
        OrderNumberConfiguration: {
          type: 'object',
          properties: {
            prefix: { type: 'string' },
            startingNumber: { type: 'integer' },
            resetFrequency: { type: 'string', enum: ['NEVER', 'DAILY', 'MONTHLY', 'YEARLY'] },
          },
        },
        KitchenConfiguration: {
          type: 'object',
          properties: {
            kotEnabled: { type: 'boolean' },
            autoPrintKot: { type: 'boolean' },
            showCustomerName: { type: 'boolean' },
            showTableNumber: { type: 'boolean' },
            showOrderType: { type: 'boolean' },
            showModifiers: { type: 'boolean' },
            defaultPreparationTime: { type: 'integer', nullable: true },
          },
        },
        OnlineOrderingConfiguration: {
          type: 'object',
          properties: {
            enabled: { type: 'boolean' },
            acceptOrders: { type: 'boolean' },
            acceptPreorders: { type: 'boolean' },
            minimumOrderAmount: { type: 'number', nullable: true },
            maximumOrderAmount: { type: 'number', nullable: true },
            estimatedPreparationMinutes: { type: 'integer', nullable: true },
            deliveryEnabled: { type: 'boolean' },
            pickupEnabled: { type: 'boolean' },
          },
        },
        QrConfiguration: {
          type: 'object',
          properties: {
            qrOrderingEnabled: { type: 'boolean' },
            tableOrderingEnabled: { type: 'boolean' },
            allowGuestOrdering: { type: 'boolean' },
            requireCustomerName: { type: 'boolean' },
            requireCustomerPhone: { type: 'boolean' },
          },
        },
        TaxConfiguration: {
          type: 'object',
          properties: {
            taxEnabled: { type: 'boolean' },
            taxInclusivePricing: { type: 'boolean' },
            defaultTaxRate: { type: 'number' },
          },
        },
        RestaurantSettings: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            restaurantId: { type: 'string', format: 'uuid' },
            status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
            displayName: { type: 'string', nullable: true },
            legalName: { type: 'string', nullable: true },
            description: { type: 'string', nullable: true },
            logoUrl: { type: 'string', nullable: true },
            website: { type: 'string', nullable: true },
            email: { type: 'string', nullable: true },
            phone: { type: 'string', nullable: true },
            supportEmail: { type: 'string', nullable: true },
            currency: { type: 'string' },
            timezone: { type: 'string' },
            locale: { type: 'string' },
            dateFormat: { type: 'string', nullable: true },
            timeFormat: { type: 'string', nullable: true },
            taxRegistrationNumber: { type: 'string', nullable: true },
            businessRegistrationNumber: { type: 'string', nullable: true },
            address: { $ref: '#/components/schemas/Address' },
            businessHours: { $ref: '#/components/schemas/BusinessHoursSchedule' },
            serviceConfiguration: { $ref: '#/components/schemas/ServiceConfiguration' },
            receiptConfiguration: { $ref: '#/components/schemas/ReceiptConfiguration' },
            orderNumberConfiguration: { $ref: '#/components/schemas/OrderNumberConfiguration' },
            kitchenConfiguration: { $ref: '#/components/schemas/KitchenConfiguration' },
            onlineOrderingConfiguration: { $ref: '#/components/schemas/OnlineOrderingConfiguration' },
            qrConfiguration: { $ref: '#/components/schemas/QrConfiguration' },
            taxConfiguration: { $ref: '#/components/schemas/TaxConfiguration' },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        OutletSettings: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            outletId: { type: 'string', format: 'uuid' },
            status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
            displayName: { type: 'string', nullable: true },
            code: { type: 'string', nullable: true },
            phone: { type: 'string', nullable: true },
            email: { type: 'string', nullable: true },
            description: { type: 'string', nullable: true },
            currency: { type: 'string' },
            timezone: { type: 'string' },
            openingTime: { type: 'string', nullable: true },
            closingTime: { type: 'string', nullable: true },
            capacity: { type: 'integer', nullable: true },
            defaultPreparationTime: { type: 'integer', nullable: true },
            receiptHeader: { type: 'string', nullable: true },
            receiptFooter: { type: 'string', nullable: true },
            address: { $ref: '#/components/schemas/Address' },
            businessHours: { $ref: '#/components/schemas/BusinessHoursSchedule' },
            serviceConfiguration: { $ref: '#/components/schemas/ServiceConfiguration' },
            receiptConfiguration: { $ref: '#/components/schemas/ReceiptConfiguration' },
            orderNumberConfiguration: { $ref: '#/components/schemas/OrderNumberConfiguration' },
            kitchenConfiguration: { $ref: '#/components/schemas/KitchenConfiguration' },
            qrConfiguration: { $ref: '#/components/schemas/QrConfiguration' },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        NotificationSettings: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            restaurantId: { type: 'string', format: 'uuid' },
            status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
            emailEnabled: { type: 'boolean' },
            smsEnabled: { type: 'boolean' },
            whatsappEnabled: { type: 'boolean' },
            pushEnabled: { type: 'boolean' },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        RestaurantSettingsResponse: {
          type: 'object',
          properties: {
            data: { $ref: '#/components/schemas/RestaurantSettings' },
          },
        },
        OutletSettingsResponse: {
          type: 'object',
          properties: {
            data: { $ref: '#/components/schemas/OutletSettings' },
          },
        },
        NotificationSettingsResponse: {
          type: 'object',
          properties: {
            data: { $ref: '#/components/schemas/NotificationSettings' },
          },
        },
        ...buildCatalogOpenApiSchemas(),
        ...buildInventoryOpenApiSchemas(),
        ...buildInventoryReplenishmentOpenApiSchemas(),
        ...buildInventoryRecipesOpenApiSchemas(),
        ...buildInventoryConsumptionsOpenApiSchemas(),
        StockConsumptionRequest: {
          type: 'object',
          required: ['inventoryItemId', 'outletId', 'quantity'],
          properties: {
            inventoryItemId: { type: 'string', format: 'uuid' },
            outletId: { type: 'string', format: 'uuid' },
            quantity: { type: 'string', description: 'Positive quantity to consume.' },
            referenceType: { type: 'string', enum: ['MANUAL'], description: 'Optional traceability metadata; not an Order/KOT relationship.' },
            referenceId: { type: 'string', maxLength: 120, description: 'Optional manual reference identifier.' },
            reason: { type: 'string', nullable: true },
          },
        },
        ...buildProcurementOpenApiSchemas(),
        ...buildPaymentsOpenApiSchemas(),
        ...buildKitchenOpenApiSchemas(),
        ...buildOrdersOpenApiSchemas(),
        ...buildOnlineOrderingOpenApiSchemas(),
        ...buildCustomersOpenApiSchemas(),
        ...buildLoyaltyOpenApiSchemas(),
        ...buildReportingOpenApiSchemas(),
        ...buildNotificationsOpenApiSchemas(),
        ...buildWorkforceOpenApiSchemas(),
        ...buildWorkforceLeaveOpenApiSchemas(),
        ...buildWorkforcePerformanceOpenApiSchemas(),
        ...buildExpensesOpenApiSchemas(),
        ...buildFeedbackOpenApiSchemas(),
        ...buildCrmEngagementOpenApiSchemas(),
        ...buildStoredValueOpenApiSchemas(),
        ...buildIntegrationOpenApiSchemas(),
        ...buildAccessOpenApiSchemas(),
        ...buildSettingsOpenApiSchemas(),
      },
    },
  };
}
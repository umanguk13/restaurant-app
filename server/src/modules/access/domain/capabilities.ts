import { OwnershipScope, PermissionAction, PermissionDomain, Permission } from './entities';

export interface AuthorizationCapability {
  domain: PermissionDomain | string;
  action: PermissionAction;
  scope: OwnershipScope;
}

export function buildPermissionCode(capability: AuthorizationCapability): string {
  return `${capability.domain}.${capability.action}.${capability.scope}`.toLowerCase();
}

export function toCapability(permission: Permission): AuthorizationCapability {
  return {
    domain: permission.domain,
    action: permission.action,
    scope: permission.scope,
  };
}

const scopes: OwnershipScope[] = ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'];

function createScopedPermissions(
  domain: PermissionDomain,
  actions: PermissionAction[],
  descriptionPrefix: string,
): Array<Omit<Permission, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>> {
  return scopes.flatMap((scope) => actions.map((action) => ({
    code: `${domain}.${action}.${scope}`.toLowerCase(),
    name: `${action[0]}${action.slice(1).toLowerCase()} ${domain}`,
    description: `${descriptionPrefix} at ${scope.toLowerCase()} scope.`,
    domain,
    action,
    scope,
    status: 'ACTIVE' as const,
  })));
}

export const foundationalPermissions: Array<Omit<Permission, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>> = [
  ...createScopedPermissions('audit', ['READ'], 'Read audit logs'),
  ...createScopedPermissions('organizations', ['READ', 'CREATE', 'UPDATE'], 'Manage organizations'),
  ...createScopedPermissions('workspaces', ['READ', 'CREATE', 'UPDATE'], 'Manage workspaces'),
  ...createScopedPermissions('restaurants', ['READ', 'CREATE', 'UPDATE'], 'Manage restaurants'),
  ...createScopedPermissions('outlets', ['READ', 'CREATE', 'UPDATE'], 'Manage outlets'),
  ...createScopedPermissions('settings', ['READ', 'UPDATE'], 'Manage restaurant and outlet settings'),
  ...createScopedPermissions('menu', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage menus'),
  ...createScopedPermissions('menu-categories', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage menu categories'),
  ...createScopedPermissions('menu-items', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage menu items'),
  ...createScopedPermissions('modifier-groups', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage modifier groups'),
  ...createScopedPermissions('modifiers', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage modifiers'),
  ...createScopedPermissions('tax-categories', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage tax categories'),
  ...createScopedPermissions('menu-item-prices', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage menu item prices'),
  ...createScopedPermissions('menu-item-availability', ['READ', 'UPDATE'], 'Manage menu item availability'),
  ...createScopedPermissions('orders', ['READ', 'CREATE', 'UPDATE', 'PLACE', 'CONFIRM', 'CANCEL', 'STATUS'], 'Manage orders'),
  ...createScopedPermissions('online-ordering', ['READ', 'CREATE', 'UPDATE', 'MANAGE'], 'Manage online ordering channels, tables, and sessions'),
  ...createScopedPermissions('customers', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage restaurant customers'),
  ...createScopedPermissions('customer-addresses', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage customer addresses'),
  ...createScopedPermissions('customer-orders', ['READ'], 'Read customer order history'),
  ...createScopedPermissions('loyalty-programs', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage loyalty programs'),
  ...createScopedPermissions('loyalty-accounts', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage loyalty accounts'),
  ...createScopedPermissions('loyalty-transactions', ['READ', 'CREATE'], 'Manage loyalty transactions'),
  ...createScopedPermissions('loyalty-rewards', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage loyalty rewards'),
  ...createScopedPermissions('reporting-reports', ['READ', 'CREATE', 'UPDATE', 'DELETE', 'EXECUTE'], 'Manage operational reports'),
  ...createScopedPermissions('reporting-definitions', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage report definitions'),
  ...createScopedPermissions('reporting-metrics', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage analytics metrics'),
  ...createScopedPermissions('notifications', ['READ', 'CREATE', 'UPDATE', 'DISMISS', 'READ_ALL', 'DELETE'], 'Manage operational notifications'),
  ...createScopedPermissions('workforce-staff', ['READ', 'CREATE', 'UPDATE', 'DEACTIVATE'], 'Manage operational staff'),
  ...createScopedPermissions('workforce-outlet-assignments', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage staff outlet assignments'),
  ...createScopedPermissions('workforce-departments', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage staff departments'),
  ...createScopedPermissions('workforce-job-titles', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage operational job titles'),
  ...createScopedPermissions('workforce-shifts', ['READ', 'CREATE', 'UPDATE', 'DEACTIVATE'], 'Manage shift templates'),
  ...createScopedPermissions('workforce-shift-assignments', ['READ', 'CREATE', 'UPDATE', 'CONFIRM', 'CANCEL', 'NO_SHOW'], 'Manage shift assignments'),
  ...createScopedPermissions('workforce-attendance', ['READ', 'CHECK_IN', 'CHECK_OUT', 'UPDATE', 'CORRECT'], 'Manage attendance'),
  ...createScopedPermissions('workforce-availability', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage staff availability'),
  ...createScopedPermissions('workforce-leave-types', ['READ', 'CREATE', 'UPDATE', 'DEACTIVATE'], 'Manage leave types'),
  ...createScopedPermissions('workforce-leave-policies', ['READ', 'CREATE', 'UPDATE', 'DEACTIVATE'], 'Manage leave policies'),
  ...createScopedPermissions('workforce-leave-balances', ['READ', 'CREATE', 'UPDATE'], 'Manage leave balances'),
  ...createScopedPermissions('workforce-leave-requests', ['READ', 'CREATE', 'UPDATE', 'SUBMIT', 'APPROVE', 'REJECT', 'CANCEL'], 'Manage leave requests'),
  ...createScopedPermissions('workforce-holidays', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage holidays'),
  ...createScopedPermissions('workforce-workday-rules', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage working-day rules'),
  ...createScopedPermissions('workforce-schedule', ['OVERRIDE'], 'Override scheduling conflicts'),
  ...createScopedPermissions('workforce-calendar', ['READ'], 'Read workforce calendar'),
  ...createScopedPermissions('workforce-performance', ['READ', 'CALCULATE', 'RECALCULATE', 'EXPORT'], 'Read and calculate workforce performance'),
  ...createScopedPermissions('workforce-performance-targets', ['READ', 'CREATE', 'UPDATE', 'DELETE'], 'Manage workforce performance targets'),
  ...createScopedPermissions('workforce-performance-periods', ['READ', 'CREATE', 'UPDATE', 'ACTIVATE', 'CLOSE'], 'Manage workforce performance periods'),
  ...createScopedPermissions('expenses', ['READ', 'CREATE', 'UPDATE', 'SUBMIT', 'APPROVE', 'REJECT', 'CANCEL', 'MARK_PAID'], 'Manage restaurant expenses'),
  ...createScopedPermissions('expenses-categories', ['READ', 'CREATE', 'UPDATE', 'ACTIVATE', 'DEACTIVATE'], 'Manage expense categories'),
  ...createScopedPermissions('expenses-petty-cash', ['READ', 'CREATE', 'UPDATE', 'MANAGE', 'RECONCILE'], 'Manage petty cash'),
  ...createScopedPermissions('expenses-attachments', ['READ', 'CREATE', 'DELETE'], 'Manage expense attachment metadata'),
  ...createScopedPermissions('expenses-analytics', ['READ'], 'Read expense analytics'),
  ...createScopedPermissions('feedback', ['READ', 'CREATE', 'UPDATE', 'SUBMIT', 'EXECUTE', 'ASSIGN', 'RESPOND', 'RESOLVE', 'CLOSE', 'REJECT'], 'Manage restaurant feedback'),
  ...createScopedPermissions('feedback-categories', ['READ', 'CREATE', 'UPDATE', 'ACTIVATE', 'DEACTIVATE'], 'Manage feedback categories'),
  ...createScopedPermissions('feedback-moderation', ['READ', 'APPROVE', 'REJECT', 'HIDE'], 'Moderate feedback'),
  ...createScopedPermissions('feedback-followups', ['READ', 'CREATE', 'UPDATE', 'COMPLETE', 'CANCEL'], 'Manage feedback follow-ups'),
  ...createScopedPermissions('feedback-attachments', ['READ', 'CREATE', 'DELETE'], 'Manage feedback attachment metadata'),
  ...createScopedPermissions('feedback-analytics', ['READ', 'EXPORT'], 'Read feedback analytics'),
  ...createScopedPermissions('crm-segments', ['READ', 'CREATE', 'UPDATE', 'CALCULATE', 'MANAGE_MEMBERS', 'ARCHIVE'], 'Manage customer segments'),
  ...createScopedPermissions('crm-campaigns', ['READ', 'CREATE', 'UPDATE', 'SCHEDULE', 'START', 'PAUSE', 'RESUME', 'COMPLETE', 'CANCEL', 'PREPARE'], 'Manage CRM campaigns'),
  ...createScopedPermissions('crm-templates', ['READ', 'CREATE', 'UPDATE', 'ACTIVATE', 'DEACTIVATE'], 'Manage CRM campaign templates'),
  ...createScopedPermissions('crm-preferences', ['READ', 'UPDATE'], 'Manage customer communication preferences'),
  ...createScopedPermissions('crm-analytics', ['READ', 'EXPORT'], 'Read CRM campaign analytics'),
  ...createScopedPermissions('stored-value-gift-cards', ['READ', 'CREATE', 'UPDATE', 'ACTIVATE', 'REDEEM', 'REFUND', 'ADJUST', 'CANCEL'], 'Manage restaurant gift cards'),
  ...createScopedPermissions('stored-value-wallets', ['READ', 'CREATE', 'UPDATE', 'CREDIT', 'DEBIT', 'REDEEM', 'REFUND', 'ADJUST'], 'Manage customer stored-value wallets'),
  ...createScopedPermissions('stored-value-analytics', ['READ', 'EXPORT'], 'Read stored-value analytics'),
  ...createScopedPermissions('integration-diagnostics', ['READ'], 'Read internal integration diagnostics and event catalog'),
  ...createScopedPermissions('aggregator-integrations', ['READ', 'CREATE', 'UPDATE'], 'Manage delivery aggregator integration mappings'),
  ...createScopedPermissions('aggregator-events', ['READ', 'UPDATE'], 'Inspect and retry delivery aggregator events'),
  ...createScopedPermissions('kitchen', ['READ', 'CREATE', 'UPDATE'], 'Manage kitchens'),
  ...createScopedPermissions('kitchen-stations', ['READ', 'CREATE', 'UPDATE'], 'Manage kitchen stations'),
  ...createScopedPermissions('kot', ['READ', 'CREATE', 'UPDATE', 'STATUS', 'TRANSITION', 'REPRINT', 'VOID'], 'Manage kitchen tickets'),
  ...createScopedPermissions('kot-items', ['READ', 'STATUS', 'TRANSITION'], 'Manage kitchen ticket items'),
  ...createScopedPermissions('inventory', ['READ', 'CREATE', 'UPDATE'], 'Manage inventory master data'),
  ...createScopedPermissions('inventory-stock', ['READ', 'OPENING', 'ADJUST', 'TRANSFER', 'RESERVE', 'RELEASE', 'CONSUME'], 'Manage inventory stock'),
  ...createScopedPermissions('inventory-movements', ['READ'], 'Read inventory movements'),
  ...createScopedPermissions('inventory-reorder', ['READ', 'MANAGE'], 'Manage inventory reorder configuration and alerts'),
  ...createScopedPermissions('inventory-recipes', ['READ', 'MANAGE', 'PREVIEW'], 'Manage outlet inventory recipes and theoretical consumption previews'),
  ...createScopedPermissions('procurement-suppliers', ['READ', 'CREATE', 'UPDATE'], 'Manage suppliers'),
  ...createScopedPermissions('procurement-purchase-orders', ['READ', 'CREATE', 'UPDATE', 'SUBMIT', 'APPROVE', 'REJECT', 'CANCEL'], 'Manage purchase orders'),
  ...createScopedPermissions('procurement-goods-receipts', ['READ', 'CREATE', 'POST', 'CANCEL'], 'Manage goods receipts'),
  ...createScopedPermissions('payments', ['READ', 'CREATE', 'UPDATE', 'TRANSITION', 'CAPTURE', 'CANCEL'], 'Manage payments'),
  ...createScopedPermissions('refunds', ['READ', 'CREATE', 'PROCESS', 'CANCEL'], 'Manage refunds'),
  ...createScopedPermissions('users', ['READ', 'CREATE', 'UPDATE', 'ASSIGN', 'REMOVE'], 'Manage users'),
  ...createScopedPermissions('roles', ['READ', 'CREATE', 'UPDATE', 'ASSIGN', 'REMOVE'], 'Manage roles'),
  ...createScopedPermissions('permissions', ['READ', 'ASSIGN', 'REMOVE'], 'Manage permissions'),
];

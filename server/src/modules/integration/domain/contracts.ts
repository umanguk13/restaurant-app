export interface ApiContractReference {
  domain: string;
  version: string;
  endpointFamily: string;
  openApiModule: string;
  requestContextRequired: boolean;
  notes: string;
}

export const apiContractRegistry: readonly ApiContractReference[] = [
  { domain: 'authentication', version: 'v1', endpointFamily: '/auth', openApiModule: 'auth.openapi', requestContextRequired: false, notes: 'Authentication and session identity are owned by Auth.' },
  { domain: 'tenancy', version: 'v1', endpointFamily: '/organizations,/workspaces,/restaurants,/outlets', openApiModule: 'tenancy.openapi', requestContextRequired: true, notes: 'Tenant hierarchy and scope resolution are owned by Tenancy.' },
  { domain: 'access-control', version: 'v1', endpointFamily: '/users,/roles,/permissions', openApiModule: 'access.openapi', requestContextRequired: true, notes: 'Role and capability assignments are owned by Access.' },
  { domain: 'audit', version: 'v1', endpointFamily: '/audit-logs', openApiModule: 'audit.openapi', requestContextRequired: true, notes: 'Audit records remain append-oriented and best-effort.' },
  { domain: 'catalog', version: 'v1', endpointFamily: '/menus,/menu-items,/categories,/modifiers', openApiModule: 'catalog.openapi', requestContextRequired: true, notes: 'Catalog remains the source of menu definitions and prices.' },
  { domain: 'restaurant-administration', version: 'v1', endpointFamily: '/restaurants/{restaurantId}/settings,/outlets/{outletId}/settings', openApiModule: 'restaurant-settings.openapi', requestContextRequired: true, notes: 'Operational configuration is owned by Restaurant Administration.' },
  { domain: 'orders', version: 'v1', endpointFamily: '/orders', openApiModule: 'orders.openapi', requestContextRequired: true, notes: 'Order lifecycle commands emit post-commit Order events.' },
  { domain: 'kitchen', version: 'v1', endpointFamily: '/kitchens,/kots', openApiModule: 'kitchen.openapi', requestContextRequired: true, notes: 'Kitchen lifecycle remains owned by Kitchen.' },
  { domain: 'payments', version: 'v1', endpointFamily: '/payments,/refunds', openApiModule: 'payments.openapi', requestContextRequired: true, notes: 'Payments retains financial source-of-truth behavior.' },
  { domain: 'customers', version: 'v1', endpointFamily: '/customers', openApiModule: 'customers.openapi', requestContextRequired: true, notes: 'Customer data remains owned by Customers.' },
  { domain: 'loyalty', version: 'v1', endpointFamily: '/loyalty', openApiModule: 'loyalty.openapi', requestContextRequired: true, notes: 'Loyalty rules remain owned by Loyalty.' },
  { domain: 'inventory', version: 'v1', endpointFamily: '/inventory', openApiModule: 'inventory.openapi', requestContextRequired: true, notes: 'Inventory ledger remains authoritative.' },
  { domain: 'procurement', version: 'v1', endpointFamily: '/procurement', openApiModule: 'procurement.openapi', requestContextRequired: true, notes: 'Goods receipt remains decoupled from inventory.' },
  { domain: 'notifications', version: 'v1', endpointFamily: '/notifications', openApiModule: 'notifications.openapi', requestContextRequired: true, notes: 'Notification persistence is owned by Notifications.' },
  { domain: 'online-ordering', version: 'v1', endpointFamily: '/ordering-sessions,/public/menu', openApiModule: 'online-ordering.openapi', requestContextRequired: true, notes: 'Public ordering boundaries are owned by Online Ordering.' },
  { domain: 'workforce', version: 'v1', endpointFamily: '/staff,/shifts', openApiModule: 'workforce.openapi', requestContextRequired: true, notes: 'Workforce records remain owned by Workforce.' },
  { domain: 'workforce-leave', version: 'v1', endpointFamily: '/leave-requests,/leave-balances', openApiModule: 'workforce-leave.openapi', requestContextRequired: true, notes: 'Leave policy and balances remain owned by Workforce.' },
  { domain: 'workforce-performance', version: 'v1', endpointFamily: '/performance/reviews,/performance/goals', openApiModule: 'workforce-performance.openapi', requestContextRequired: true, notes: 'Performance reviews and goals remain owned by Workforce.' },
  { domain: 'expenses', version: 'v1', endpointFamily: '/expenses,/cash-sessions', openApiModule: 'expenses.openapi', requestContextRequired: true, notes: 'Expense and cash-session ledgers remain owned by Expenses.' },
  { domain: 'feedback', version: 'v1', endpointFamily: '/feedback', openApiModule: 'feedback.openapi', requestContextRequired: true, notes: 'Feedback lifecycle remains owned by Feedback.' },
  { domain: 'crm-engagement', version: 'v1', endpointFamily: '/crm/segments,/crm/campaigns,/crm/automations', openApiModule: 'crm-engagement.openapi', requestContextRequired: true, notes: 'CRM engagement workflows remain owned by CRM Engagement.' },
  { domain: 'stored-value', version: 'v1', endpointFamily: '/gift-cards,/wallets', openApiModule: 'stored-value.openapi', requestContextRequired: true, notes: 'Stored-value ledgers remain financially authoritative.' },
  { domain: 'reporting', version: 'v1', endpointFamily: '/reports', openApiModule: 'reporting.openapi', requestContextRequired: true, notes: 'Reporting is read-only and consumes domain-owned data.' },
  { domain: 'delivery-aggregators', version: 'v1', endpointFamily: '/integration/aggregators', openApiModule: 'integration.openapi', requestContextRequired: true, notes: 'Provider-neutral configuration, event inspection, and fail-closed webhook boundary; provider contracts and live adapters remain pending.' },
];

import { Routes } from '@angular/router';
import { LoginComponent } from './features/auth/login.component';
import { ShellComponent } from './features/shell/shell.component';
import { RestaurantDashboardComponent } from './features/dashboard/dashboard-restaurant.component';
import { PosComponent } from './features/pos/pos.component';
import { OrdersComponent } from './features/orders/orders.component';
import { KitchenComponent } from './features/kitchen/kitchen.component';
import { ContextSelectionComponent } from './features/context/context-selection.component';
import { MenuCrudComponent } from './features/menu/menu-crud.component';
import { CustomerCrudComponent } from './features/customers/customer-crud.component';
import { PaymentsUxComponent } from './features/payments/payments-ux.component';
import { AnalyticsComponent } from './features/analytics/analytics.component';
import { AdminComponent } from './features/admin/admin.component';
import { UsersComponent } from './features/access/users.component';
import { RolesComponent } from './features/roles/roles.component';
import { ProfileComponent } from './features/profile/profile.component';
import { SettingsComponent } from './features/settings/settings.component';
import { OnlineOrderingComponent } from './features/online-ordering/online-ordering.component';
import { OfflineComponent } from './features/offline/offline.component';
import { FeaturePlaceholderComponent } from './shared/feature-placeholder/feature-placeholder.component';
import { authGuard, guestGuard } from './core/guards/auth.guard';
import { AccessDeniedComponent } from './shared/access-denied/access-denied.component';
import { ContextErrorComponent } from './shared/context-error/context-error.component';
import { NotFoundComponent } from './shared/not-found/not-found.component';
import { applicationContextGuard } from './core/guards/application-context.guard';
import { capabilityGuard } from './core/guards/capability.guard';

const featurePlaceholder = (title: string, icon: string, ownership: string, description?: string) => ({
  component: FeaturePlaceholderComponent,
  data: {
    title,
    icon,
    ownership,
    description: description ?? `This ${title} area is reserved for the next Restaurant Platform module.`,
  },
});

export const routes: Routes = [
    {
        path: 'login',
        component: LoginComponent,
        canActivate: [guestGuard],
    },
    {
        path: 'forbidden',
        component: AccessDeniedComponent,
    },
    {
        path: 'context-error',
        component: ContextErrorComponent,
        canActivate: [authGuard],
    },
    {
        path: '',
        component: ShellComponent,
        canActivate: [authGuard],
        canActivateChild: [applicationContextGuard],
        runGuardsAndResolvers: 'always',
        children: [
            { path: 'context', component: ContextSelectionComponent },
            { path: 'dashboard', component: RestaurantDashboardComponent },
            { path: 'pos', component: PosComponent },
            { path: 'orders', component: OrdersComponent },
            { path: 'orders/:id', component: OrdersComponent },
            { path: 'kot', component: KitchenComponent },
            { path: 'kitchen', component: KitchenComponent },
            { path: 'inventory', loadComponent: () => import('./features/inventory/inventory.component').then((m) => m.InventoryComponent), pathMatch: 'full' },
            { path: 'inventory/new', redirectTo: 'inventory', pathMatch: 'full' },
            { path: 'inventory/:id/edit', redirectTo: 'inventory', pathMatch: 'full' },
            { path: 'inventory/:id', loadComponent: () => import('./features/inventory/inventory.component').then((m) => m.InventoryComponent) },
            { path: 'procurement', loadComponent: () => import('./features/procurement/procurement-crud.component').then((m) => m.ProcurementCrudComponent), pathMatch: 'full' },
            { path: 'procurement/new', loadComponent: () => import('./features/procurement/procurement-crud.component').then((m) => m.ProcurementCrudComponent) },
            { path: 'procurement/:id', loadComponent: () => import('./features/procurement/procurement-crud.component').then((m) => m.ProcurementCrudComponent) },
            { path: 'procurement/:id/edit', loadComponent: () => import('./features/procurement/procurement-crud.component').then((m) => m.ProcurementCrudComponent) },
            { path: 'suppliers', redirectTo: 'procurement?section=suppliers', pathMatch: 'full' },
            { path: 'suppliers/new', redirectTo: 'procurement?section=suppliers', pathMatch: 'full' },
            { path: 'suppliers/:id', redirectTo: 'procurement?section=suppliers', pathMatch: 'full' },
            { path: 'suppliers/:id/edit', redirectTo: 'procurement?section=suppliers', pathMatch: 'full' },
            { path: 'menu', component: MenuCrudComponent, pathMatch: 'full' },
            { path: 'menu/new', component: MenuCrudComponent },
            { path: 'menu/:id', component: MenuCrudComponent },
            { path: 'menu/:id/edit', component: MenuCrudComponent },
            { path: 'customers', component: CustomerCrudComponent, pathMatch: 'full' },
            { path: 'customers/new', component: CustomerCrudComponent },
            { path: 'customers/:id', component: CustomerCrudComponent },
            { path: 'customers/:id/edit', component: CustomerCrudComponent },
            {
                path: 'integrations/aggregators',
                loadComponent: () => import('./features/integrations/aggregator-operations.component').then((m) => m.AggregatorOperationsComponent),
                canActivate: [capabilityGuard],
                data: {
                    contextLevel: 'RESTAURANT',
                    capabilities: [{ domain: 'aggregator-integrations', action: 'READ', scope: 'RESTAURANT' }],
                },
            },
            {
                path: 'workforce',
                loadComponent: () => import('./features/workforce/workforce.component').then((m) => m.WorkforceComponent),
                canActivate: [capabilityGuard],
                data: { contextLevel: 'RESTAURANT', capabilities: [{ domain: 'workforce-staff', action: 'READ', scope: 'RESTAURANT' }] },
                pathMatch: 'full',
            },
            {
                path: 'workforce/new',
                loadComponent: () => import('./features/workforce/workforce.component').then((m) => m.WorkforceComponent),
                canActivate: [capabilityGuard],
                data: { contextLevel: 'RESTAURANT', capabilities: [{ domain: 'workforce-staff', action: 'CREATE', scope: 'RESTAURANT' }] },
            },
            {
                path: 'workforce/:id/edit',
                loadComponent: () => import('./features/workforce/workforce.component').then((m) => m.WorkforceComponent),
                canActivate: [capabilityGuard],
                data: { contextLevel: 'RESTAURANT', capabilities: [
                    { domain: 'workforce-staff', action: 'READ', scope: 'RESTAURANT' },
                    { domain: 'workforce-staff', action: 'UPDATE', scope: 'RESTAURANT' },
                ] },
            },
            {
                path: 'workforce/:id',
                loadComponent: () => import('./features/workforce/workforce.component').then((m) => m.WorkforceComponent),
                canActivate: [capabilityGuard],
                data: { contextLevel: 'RESTAURANT', capabilities: [{ domain: 'workforce-staff', action: 'READ', scope: 'RESTAURANT' }] },
            },
            { path: 'loyalty', ...featurePlaceholder('Loyalty', 'gift', 'Restaurant', 'Loyalty APIs are managed by a separate module and are not yet integrated into the CRM customer workspace.') },
            { path: 'payments/refunds/:id', component: PaymentsUxComponent, data: { paymentsView: 'refund-detail' } },
            { path: 'payments/refunds', component: PaymentsUxComponent, data: { paymentsView: 'refunds' } },
            { path: 'payments/:id', component: PaymentsUxComponent, data: { paymentsView: 'payment-detail' } },
            { path: 'payments', component: PaymentsUxComponent, data: { paymentsView: 'payments' } },
            {
                path: 'reports',
                component: AnalyticsComponent,
                canActivate: [capabilityGuard],
                data: {
                    contextLevel: 'RESTAURANT',
                    capabilities: [
                        { domain: 'reporting-reports', action: 'READ', scope: 'RESTAURANT' },
                        { domain: 'reporting-definitions', action: 'READ', scope: 'RESTAURANT' },
                    ],
                },
            },
            {
                path: 'analytics',
                component: AnalyticsComponent,
                canActivate: [capabilityGuard],
                data: {
                    contextLevel: 'RESTAURANT',
                    capabilities: [
                        { domain: 'reporting-reports', action: 'READ', scope: 'RESTAURANT' },
                        { domain: 'reporting-definitions', action: 'READ', scope: 'RESTAURANT' },
                    ],
                },
            },
            { path: 'restaurant', component: AdminComponent, pathMatch: 'full' },
            { path: 'restaurant/new', component: AdminComponent },
            { path: 'restaurant/:id', component: AdminComponent },
            { path: 'restaurant/:id/edit', component: AdminComponent },
            { path: 'outlets', component: AdminComponent },
            { path: 'outlets/new', component: AdminComponent },
            { path: 'outlets/:id', component: AdminComponent },
            { path: 'outlets/:id/edit', component: AdminComponent },
            { path: 'users', component: UsersComponent, pathMatch: 'full' },
            { path: 'users/new', component: UsersComponent },
            { path: 'users/:id', component: UsersComponent },
            { path: 'users/:id/edit', component: UsersComponent },
            { path: 'roles', component: RolesComponent, pathMatch: 'full' },
            { path: 'roles/new', component: RolesComponent },
            { path: 'roles/:id', component: RolesComponent },
            { path: 'roles/:id/edit', component: RolesComponent },
            { path: 'settings', component: SettingsComponent },
            { path: 'profile', component: ProfileComponent },
            { path: 'online-order', component: OnlineOrderingComponent },
            { path: 'qr/:restaurantSlug/:outletSlug/:tableNumber', component: OnlineOrderingComponent },
            { path: 'sync', component: OfflineComponent },
            { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
            { path: '**', component: NotFoundComponent },
        ],
    },
    {
        path: '**',
        redirectTo: '',
    },
];

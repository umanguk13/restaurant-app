import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { LoginComponent } from './features/auth/login.component';
import { ShellComponent } from './features/shell/shell.component';
import { DashboardComponent } from './features/dashboard/dashboard.component';
import { CrmComponent } from './features/crm/crm.component';
import { CrmListComponent } from './features/crm/crm-list.component';
import { ProjectsComponent } from './features/projects/projects.component';
import { ProjectFormComponent } from './features/projects/project-form.component';
import { ProjectUnitsComponent } from './features/projects/project-units.component';
import { CustomersComponent } from './features/customers/customers.component';
import { CustomerFormComponent } from './features/customers/customer-form.component';
import { SalesComponent } from './features/sales/sales.component';
import { SalesListComponent } from './features/sales/sales-list.component';
import { PaymentsComponent } from './features/payments/payments.component';
import { PaymentsListComponent } from './features/payments/payments-list.component';
import { SuperAdminComponent } from './features/super-admin/super-admin.component';
import { SuperAdminCompanyFormComponent } from './features/super-admin/super-admin-company-form.component';
import { SuperAdminCompanyAccessComponent } from './features/super-admin/super-admin-company-access.component';
import { CompanyAdminComponent } from './features/company-admin/company-admin.component';
import { CompanyAdminListComponent } from './features/company-admin/company-admin-list.component';
import { CompanyAdminUsersListComponent } from './features/company-admin/company-admin-users-list.component';
import { CompanyAdminUserFormComponent } from './features/company-admin/company-admin-user-form.component';
import { DocumentsComponent } from './features/documents/documents.component';
import { DocumentsListComponent } from './features/documents/documents-list.component';
import { CommissionsComponent } from './features/commissions/commissions.component';
import { ReportsComponent } from './features/reports/reports.component';
import { ProfileComponent } from './features/profile/profile.component';
import { PortalsComponent } from './features/portals/portals.component';
import { PortalFormComponent } from './features/portals/portal-form.component';
import { RolesComponent } from './features/roles/roles.component';
import { RoleFormComponent } from './features/roles/role-form.component';

export const routes: Routes = [
    {
        path: 'login',
        component: LoginComponent,
    },
    {
        path: '',
        canActivate: [authGuard],
        component: ShellComponent,
        children: [
            { path: 'dashboard', component: DashboardComponent },
            { path: 'crm', component: CrmListComponent },
            { path: 'crm/manage', component: CrmComponent },
            { path: 'customers', component: CustomersComponent },
            { path: 'customers/new', component: CustomerFormComponent },
            { path: 'customers/:id/edit', component: CustomerFormComponent },
            { path: 'projects', component: ProjectsComponent },
            { path: 'projects/new', component: ProjectFormComponent },
            { path: 'projects/:id/units', component: ProjectUnitsComponent },
            { path: 'projects/:id/edit', component: ProjectFormComponent },
            { path: 'sales', component: SalesListComponent },
            { path: 'sales/manage', component: SalesComponent },
            { path: 'payments', component: PaymentsListComponent },
            { path: 'payments/manage', component: PaymentsComponent },
            { path: 'super-admin', component: SuperAdminComponent },
            { path: 'super-admin/company/new', component: SuperAdminCompanyFormComponent },
            { path: 'super-admin/company/:id/access', component: SuperAdminCompanyAccessComponent },
            { path: 'super-admin/company/:id/edit', component: SuperAdminCompanyFormComponent },
            { path: 'company-admin', component: CompanyAdminListComponent },
            { path: 'company-admin/users', component: CompanyAdminUsersListComponent },
            { path: 'company-admin/users/manage', component: CompanyAdminUserFormComponent },
            { path: 'company-admin/users/manage/:id/edit', component: CompanyAdminUserFormComponent },
            { path: 'company-admin/manage', component: CompanyAdminComponent },
            { path: 'documents', component: DocumentsListComponent },
            { path: 'documents/manage', component: DocumentsComponent },
            { path: 'commissions', component: CommissionsComponent },
            { path: 'reports', component: ReportsComponent },
            { path: 'profile', component: ProfileComponent },
            { path: 'portals', component: PortalsComponent },
            { path: 'portals/new', component: PortalFormComponent },
            { path: 'portals/:id/edit', component: PortalFormComponent },
            { path: 'roles', component: RolesComponent },
            { path: 'roles/new', component: RoleFormComponent },
            { path: 'roles/:id/edit', component: RoleFormComponent },
            { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
        ],
    },
    {
        path: '**',
        redirectTo: '',
    },
];

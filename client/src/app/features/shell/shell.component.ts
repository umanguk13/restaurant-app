import { Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

type NavigationItem = {
  label: string;
  path: string;
  globalOnly?: boolean;
  adminOnly?: boolean;
};

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent {
  public readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  sidebarOpen = false;
  profileOpen = false;

  private readonly navigationItems: NavigationItem[] = [
    { label: 'Dashboard', path: '/dashboard' },
    { label: 'Companies', path: '/super-admin', globalOnly: true },
    { label: 'Projects', path: '/projects' },
    { label: 'Customers', path: '/customers' },
    { label: 'Inquiries', path: '/crm' },
    { label: 'Sales', path: '/sales' },
    { label: 'Commissions', path: '/commissions' },
    { label: 'Reports', path: '/reports' },
    { label: 'User', path: '/company-admin/users', adminOnly: true },
    { label: 'Documents', path: '/documents' },
    { label: 'Roles', path: '/roles', adminOnly: true },
  ];

  readonly activeCompany = this.authService.activeCompany;
  readonly navigation = computed(() => {
    const portalMode = !!this.activeCompany();
    const role = this.authService.user()?.role_name;
    const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
    return this.navigationItems.filter((item) =>
      (!portalMode || !item.globalOnly) && (!item.adminOnly || isAdmin)
    );
  });

  initials(): string {
    const name = this.authService.user()?.full_name || 'User';
    return name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  }

  toggleSidebar(): void { this.sidebarOpen = !this.sidebarOpen; }
  closeSidebar(): void { this.sidebarOpen = false; }
  toggleProfile(): void { this.profileOpen = !this.profileOpen; }
  closeMenus(): void { this.profileOpen = false; this.sidebarOpen = false; }

  logout(): void {
    this.closeMenus();
    this.authService.logout();
    this.router.navigateByUrl('/login');
  }

  exitPortal(): void {
    this.authService.setActiveCompany(null);
    this.router.navigateByUrl('/super-admin');
  }
}

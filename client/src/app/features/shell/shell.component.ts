import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { filter, forkJoin } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { NavigationService } from '../../core/services/navigation.service';
import { ApplicationContextService } from '../../core/services/application-context.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { CapabilityService } from '../../core/auth/capability.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationCapability, RequiredContextLevel } from '../../core/models/navigation.model';

const PLATFORM_ADMIN_CAPABILITY = { domain: 'restaurants', action: 'READ', scope: 'ORGANIZATION' } as const;
const PLATFORM_ADMIN_NAV_IDS = new Set(['restaurant', 'users', 'roles', 'settings']);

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
  private readonly destroyRef = inject(DestroyRef);
  private readonly documentTitle = inject(Title);
  private readonly navService = inject(NavigationService);
  private readonly capabilities = inject(CapabilityService);
  readonly contextService = inject(TenantContextService);
  readonly applicationContext = inject(ApplicationContextService);
  sidebarOpen = false;
  profileOpen = false;
  readonly navigationState = signal<'loading' | 'ready' | 'error'>('loading');
  private navigationGeneration = 0;

  readonly context = this.contextService.context;
  readonly routeUrl = signal(this.router.url);
  readonly pageTitle = computed(() => this.pageLabel(this.routeUrl()));
  readonly isOrganizationWideRestaurantDirectory = computed(() =>
    this.routeUrl().split(/[?#]/)[0].replace(/\/+$/, '') === '/restaurant',
  );
  readonly breadcrumbs = computed(() => {
    const context = this.context();
    const hierarchy = this.isOrganizationWideRestaurantDirectory()
      ? ['DineMitra']
      : this.contextService.isRestaurantBound()
        ? [
            this.contextService.restaurantBoundRestaurant()?.name,
            this.contextService.outlets().find((item) => item.id === context.outletId)?.name,
          ]
      : [
          this.contextService.organization()?.name,
          this.contextService.workspaces().find((item) => item.id === context.workspaceId)?.name,
          this.contextService.restaurants().find((item) => item.id === context.restaurantId)?.name,
          this.contextService.outlets().find((item) => item.id === context.outletId)?.name,
        ];
    return [...hierarchy, this.pageTitle()].filter((label): label is string => !!label);
  });
  readonly contextBusy = computed(() =>
    this.contextService.optionsLoading() || this.applicationContext.state() === 'loading',
  );
  private readonly platformAdminLatch = signal(false);
  readonly isPlatformAdmin = computed(() => {
    const organizationId = this.context().organizationId;
    if (!organizationId) return false;
    if (!this.capabilities.isScopeLoaded('ORGANIZATION', organizationId)) return this.platformAdminLatch();
    return this.capabilities.canForScope(PLATFORM_ADMIN_CAPABILITY, organizationId);
  });
  readonly navigation = computed(() => {
    const context = this.context();
    const contextLevel: RequiredContextLevel = context.outletId ? 'OUTLET' :
      context.restaurantId ? 'RESTAURANT' : context.workspaceId ? 'WORKSPACE' : 'ORGANIZATION';
    const hasCapability = (required: NavigationCapability): boolean => {
      const scopeId = this.scopeIdFor(required);
      return scopeId !== null && this.capabilities.canForScope(required, scopeId);
    };
    if (this.isPlatformAdmin()) {
      // Platform administrators navigate without tenant context selectors, so the
      // whitelisted items are gated by capability only, not by required context level.
      return this.navService.flatten().filter((item) =>
        PLATFORM_ADMIN_NAV_IDS.has(item.id) &&
        !!item.requiredCapability &&
        [item.requiredCapability, ...(item.additionalRequiredCapabilities ?? [])].every(hasCapability));
    }
    return this.navService.visibleForContext(contextLevel, hasCapability);
  });
  readonly navigationEvaluating = computed(() => {
    if (this.navigationState() === 'loading') return true;
    if (this.navigationState() === 'error') return false;
    const scopes = this.navigationScopes();
    return scopes.some(({ scope, scopeId }) =>
      !this.capabilities.isScopeLoaded(scope, scopeId) &&
      !this.capabilities.hasErrorForScope(scope, scopeId),
    );
  });
  readonly navigationEvaluationError = computed(() => {
    if (this.navigationState() === 'error') return true;
    const scopes = this.navigationScopes();
    return scopes.some(({ scope, scopeId }) =>
      this.capabilities.hasErrorForScope(scope, scopeId),
    );
  });

  constructor() {
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((event) => {
      this.routeUrl.set(event.urlAfterRedirects);
      this.documentTitle.setTitle(`${this.pageTitle()} | DineMitra`);
    });
    this.documentTitle.setTitle(`${this.pageTitle()} | DineMitra`);
    effect(() => {
      const organizationId = this.context().organizationId;
      if (organizationId && this.capabilities.isScopeLoaded('ORGANIZATION', organizationId)) {
        this.platformAdminLatch.set(this.capabilities.canForScope(PLATFORM_ADMIN_CAPABILITY, organizationId));
      } else if (!organizationId) {
        this.platformAdminLatch.set(false);
      }
    });
    effect(() => {
      const state = this.applicationContext.state();
      this.context();
      if (state === 'ready') this.loadNavigationCapabilities();
      else if (state === 'loading') {
        this.navigationGeneration += 1;
        this.navigationState.set('loading');
      } else if (state === 'error') {
        this.navigationGeneration += 1;
        this.navigationState.set('error');
      }
    });
    this.applicationContext.initialize()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  initials(): string {
    const user = this.authService.user();
    const name = user?.displayName || `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || 'User';
    return name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  }

  toggleSidebar(): void { this.sidebarOpen = !this.sidebarOpen; }
  closeSidebar(): void { this.sidebarOpen = false; }
  toggleProfile(): void { this.profileOpen = !this.profileOpen; }
  closeMenus(): void { this.profileOpen = false; this.sidebarOpen = false; }

  changeWorkspace(event: Event): void {
    const workspaceId = this.selectedId(event);
    this.applicationContext.selectWorkspace(workspaceId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((ready) => {
      this.onContextChanged(ready);
    });
  }

  changeRestaurant(event: Event): void {
    const restaurantId = this.selectedId(event);
    this.applicationContext.selectRestaurant(restaurantId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((ready) => {
      this.onContextChanged(ready);
    });
  }

  changeOutlet(event: Event): void {
    const outletId = this.selectedId(event);
    this.applicationContext.selectOutlet(outletId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((ready) => {
      this.onContextChanged(ready);
    });
  }

  resetContext(): void {
    this.applicationContext.selectWorkspace(null).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((ready) => {
      this.onContextChanged(ready);
    });
  }

  logout(): void {
    this.closeMenus();
    this.authService.logout().subscribe(() => void this.router.navigateByUrl('/login'));
  }

  contextLabel(): string {
    const c = this.context();
    if (this.contextService.isRestaurantBound()) {
      return [
        this.contextService.restaurantBoundRestaurant()?.name,
        this.contextService.outlets().find((item) => item.id === c.outletId)?.name,
      ].filter(Boolean).join(' / ');
    }
    return [
      this.contextService.organization()?.name,
      this.contextService.workspaces().find((item) => item.id === c.workspaceId)?.name,
      this.contextService.restaurants().find((item) => item.id === c.restaurantId)?.name,
      this.contextService.outlets().find((item) => item.id === c.outletId)?.name,
    ].filter(Boolean).join(' / ');
  }

  private pageLabel(url: string): string {
    const segment = url.split(/[/?#]/).filter(Boolean)[0] ?? 'dashboard';
    const navigationItem = this.navService.flatten().find((item) =>
      item.route?.split('/').filter(Boolean)[0] === segment,
    );
    if (navigationItem) return navigationItem.label;
    const labels: Record<string, string> = {
      context: 'Context',
      profile: 'Profile',
      'online-order': 'Online ordering',
      qr: 'Online ordering',
      sync: 'Offline sync',
      forbidden: 'Access denied',
      'context-error': 'Context unavailable',
    };
    return labels[segment] ?? (segment === 'dashboard' ? 'Dashboard' : 'Page not found');
  }

  private selectedId(event: Event): string | null {
    const value = (event.target as HTMLSelectElement | null)?.value ?? '';
    return value || null;
  }

  private onContextChanged(ready: boolean): void {
    if (ready) this.rerunCurrentRoute();
  }

  private loadNavigationCapabilities(): void {
    const generation = ++this.navigationGeneration;
    this.navigationState.set('loading');
    const context = this.context();
    const contextLevel: RequiredContextLevel = context.outletId ? 'OUTLET' :
      context.restaurantId ? 'RESTAURANT' : context.workspaceId ? 'WORKSPACE' : 'ORGANIZATION';
    const scopes = this.navigationScopes(contextLevel);
    if (!scopes.length) {
      this.navigationState.set('ready');
      return;
    }
    forkJoin(scopes.map(({ scope, scopeId }) => this.capabilities.loadForScope(scope, scopeId)))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((results) => {
        if (generation === this.navigationGeneration) {
          this.navigationState.set(results.every(Boolean) ? 'ready' : 'error');
        }
      });
  }

  private navigationScopes(
    contextLevel?: RequiredContextLevel,
  ): Array<{ scope: NavigationCapability['scope']; scopeId: string }> {
    const context = this.context();
    const level = contextLevel ?? (context.outletId ? 'OUTLET' :
      context.restaurantId ? 'RESTAURANT' : context.workspaceId ? 'WORKSPACE' : 'ORGANIZATION');
    const scopes = new Map<string, { scope: NavigationCapability['scope']; scopeId: string }>();
    for (const required of this.navService.requirementsForContext(level)) {
      const scopeId = this.scopeIdFor(required);
      if (!scopeId) continue;
      scopes.set(`${required.scope}:${scopeId}`, { scope: required.scope, scopeId });
    }
    return [...scopes.values()];
  }

  private scopeIdFor(required: NavigationCapability): string | null {
    const context = this.context();
    switch (required.scope) {
      case 'ORGANIZATION': return context.organizationId;
      case 'WORKSPACE': return context.workspaceId;
      case 'RESTAURANT': return context.restaurantId;
      case 'OUTLET': return context.outletId;
    }
  }

  private rerunCurrentRoute(): void {
    void this.router.navigateByUrl(this.router.url);
  }
}

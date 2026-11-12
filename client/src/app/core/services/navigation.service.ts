import { Injectable } from '@angular/core';
import { NavigationCapability, NavigationItem, RequiredContextLevel } from '../models/navigation.model';

const organizationCapability = (domain: string): NavigationCapability => ({
  domain, action: 'READ', scope: 'ORGANIZATION' as const,
});
const restaurantCapability = (domain: string, action = 'READ'): NavigationCapability => ({
  domain, action, scope: 'RESTAURANT' as const,
});
const outletCapability = (domain: string, action = 'READ'): NavigationCapability => ({
  domain, action, scope: 'OUTLET' as const,
});

@Injectable({ providedIn: 'root' })
export class NavigationService {
  readonly items: NavigationItem[] = [
    {
      id: 'overview',
      label: 'Overview',
      icon: '◈',
      section: 'overview',
      children: [
        { id: 'dashboard', label: 'Dashboard', icon: '▣', route: '/dashboard', requiredCapability: restaurantCapability('reporting-reports'), requiredContextLevel: 'RESTAURANT' },
      ],
    },
    {
      id: 'sales',
      label: 'Sales & Orders',
      icon: '◉',
      section: 'sales',
      children: [
        { id: 'pos', label: 'POS', icon: '◫', route: '/pos', feature: 'pos', requiredCapability: outletCapability('orders', 'CREATE'), additionalRequiredCapabilities: [outletCapability('menu-items')], requiredContextLevel: 'RESTAURANT' },
        { id: 'orders', label: 'Orders', icon: '▤', route: '/orders', feature: 'orders', requiredCapability: outletCapability('orders'), requiredContextLevel: 'RESTAURANT' },
        { id: 'kot', label: 'KOT', icon: '▥', route: '/kot', feature: 'kot', requiredCapability: outletCapability('kot'), requiredContextLevel: 'OUTLET' },
      ],
    },
    {
      id: 'operations',
      label: 'Operations',
      icon: '◎',
      section: 'operations',
      children: [
        { id: 'kitchen', label: 'Kitchen / KDS', icon: '▧', route: '/kitchen', feature: 'kitchen', requiredCapability: restaurantCapability('kitchen'), requiredContextLevel: 'OUTLET' },
        { id: 'inventory', label: 'Inventory', icon: '▨', route: '/inventory', feature: 'inventory', requiredCapability: restaurantCapability('inventory-stock'), requiredContextLevel: 'RESTAURANT' },
        { id: 'procurement', label: 'Procurement', icon: '▩', route: '/procurement', feature: 'procurement', requiredCapability: restaurantCapability('procurement-purchase-orders'), requiredContextLevel: 'RESTAURANT' },
        { id: 'workforce', label: 'Workforce & Staff', icon: '♙', route: '/workforce', feature: 'workforce', requiredCapability: restaurantCapability('workforce-staff'), requiredContextLevel: 'RESTAURANT' },
        { id: 'aggregator-integrations', label: 'Delivery aggregators', icon: '⇄', route: '/integrations/aggregators', feature: 'aggregators', requiredCapability: restaurantCapability('aggregator-integrations'), requiredContextLevel: 'RESTAURANT' },
      ],
    },
    {
      id: 'catalog',
      label: 'Catalog',
      icon: '◌',
      section: 'catalog',
      children: [
        { id: 'menu', label: 'Menu', icon: '▦', route: '/menu', feature: 'menu', requiredCapability: restaurantCapability('menu'), requiredContextLevel: 'RESTAURANT' },
      ],
    },
    {
      id: 'customers',
      label: 'Customers',
      icon: '◍',
      section: 'customers',
      children: [
        { id: 'customers', label: 'Customers', icon: '▪', route: '/customers', feature: 'customers', requiredCapability: restaurantCapability('customers'), requiredContextLevel: 'RESTAURANT' },
        { id: 'loyalty', label: 'Loyalty', icon: '▫', route: '/loyalty', feature: 'loyalty', requiredCapability: restaurantCapability('loyalty-programs'), requiredContextLevel: 'RESTAURANT' },
      ],
    },
    {
      id: 'finance',
      label: 'Finance',
      icon: '◔',
      section: 'finance',
      children: [
        { id: 'payments', label: 'Payments', icon: '▬', route: '/payments', feature: 'payments', requiredCapability: restaurantCapability('payments'), requiredContextLevel: 'RESTAURANT' },
        { id: 'reports', label: 'Reports', icon: '▭', route: '/reports', feature: 'reports', requiredCapability: restaurantCapability('reporting-reports'), additionalRequiredCapabilities: [restaurantCapability('reporting-definitions')], requiredContextLevel: 'RESTAURANT' },
      ],
    },
    {
      id: 'analytics',
      label: 'Analytics',
      icon: '◐',
      section: 'analytics',
      children: [
        { id: 'analytics', label: 'Analytics', icon: '▮', route: '/analytics', feature: 'analytics', requiredCapability: restaurantCapability('reporting-reports'), additionalRequiredCapabilities: [restaurantCapability('reporting-definitions')], requiredContextLevel: 'RESTAURANT' },
      ],
    },
    {
      id: 'administration',
      label: 'Administration',
      icon: '◖',
      section: 'administration',
      children: [
        { id: 'restaurant', label: 'Restaurants', icon: '▯', route: '/restaurant', feature: 'restaurant', requiredCapability: organizationCapability('restaurants'), requiredContextLevel: 'ORGANIZATION' },
        { id: 'outlets', label: 'Outlets', icon: '▰', route: '/outlets', feature: 'outlets', requiredCapability: restaurantCapability('outlets'), requiredContextLevel: 'RESTAURANT' },
        { id: 'users', label: 'Users', icon: '▱', route: '/users', feature: 'users', requiredCapability: organizationCapability('users'), requiredContextLevel: 'ORGANIZATION' },
        { id: 'roles', label: 'Roles & Permissions', icon: '▲', route: '/roles', feature: 'roles', requiredCapability: organizationCapability('roles'), requiredContextLevel: 'ORGANIZATION' },
        { id: 'menu-admin', label: 'Menu', icon: '▦', route: '/menu', feature: 'menu', requiredCapability: restaurantCapability('menu'), requiredContextLevel: 'RESTAURANT' },
        { id: 'customers-admin', label: 'Customers', icon: '▪', route: '/customers', feature: 'customers', requiredCapability: restaurantCapability('customers'), requiredContextLevel: 'RESTAURANT' },
        { id: 'inventory-admin', label: 'Inventory', icon: '▨', route: '/inventory', feature: 'inventory', requiredCapability: restaurantCapability('inventory-stock'), requiredContextLevel: 'RESTAURANT' },
        { id: 'suppliers-admin', label: 'Suppliers', icon: '▩', route: '/suppliers', feature: 'suppliers', requiredCapability: restaurantCapability('procurement-suppliers'), requiredContextLevel: 'RESTAURANT' },
        { id: 'procurement-admin', label: 'Procurement', icon: '▤', route: '/procurement', feature: 'procurement', requiredCapability: restaurantCapability('procurement-purchase-orders'), requiredContextLevel: 'RESTAURANT' },
        { id: 'settings', label: 'Settings', icon: '△', route: '/settings', feature: 'settings', requiredCapability: restaurantCapability('settings'), requiredContextLevel: 'RESTAURANT' },
      ],
    },
  ];

  flatten(): NavigationItem[] {
    return this.items.flatMap((section) => section.children ?? [section]);
  }

  visibleForContext(
    contextLevel: RequiredContextLevel | null,
    hasCapability: (required: NavigationCapability) => boolean,
  ): NavigationItem[] {
    const currentRank = contextLevel ? contextRank[contextLevel] : -1;
    return this.flatten().filter((item) => {
      if (!item.requiredCapability) return true;
      const requiredLevel = item.requiredContextLevel ?? item.requiredCapability.scope;
      const required = [item.requiredCapability, ...(item.additionalRequiredCapabilities ?? [])];
      return currentRank >= contextRank[requiredLevel] && required.every(hasCapability);
    });
  }

  requirementsForContext(contextLevel: RequiredContextLevel | null): NavigationCapability[] {
    const currentRank = contextLevel ? contextRank[contextLevel] : -1;
    const requirements = new Map<string, NavigationCapability>();
    for (const item of this.flatten()) {
      if (!item.requiredCapability) continue;
      const requiredLevel = item.requiredContextLevel ?? item.requiredCapability.scope;
      if (currentRank < contextRank[requiredLevel]) continue;
      for (const requirement of [item.requiredCapability, ...(item.additionalRequiredCapabilities ?? [])]) {
        requirements.set(`${requirement.domain}:${requirement.action}:${requirement.scope}`, requirement);
      }
    }
    return [...requirements.values()];
  }

  requirementForRoute(routePath: string): NavigationItem | null {
    const firstSegment = routePath.split('/').filter(Boolean)[0];
    if (!firstSegment) return null;
    return this.flatten().find((item) => item.route?.split('/').filter(Boolean)[0] === firstSegment &&
      item.requiredCapability !== undefined) ?? null;
  }
}

const contextRank: Record<RequiredContextLevel, number> = {
  ORGANIZATION: 0,
  WORKSPACE: 1,
  RESTAURANT: 2,
  OUTLET: 3,
};

import { Injectable, signal } from '@angular/core';

export interface RestaurantOutletContext {
  organizationId: string;
  workspaceId: string;
  restaurantId: string;
  outletId?: string;
}

const STORAGE_KEY = 'restaurant-os-context';

const defaultContext: RestaurantOutletContext = {
  organizationId: 'All organizations',
  workspaceId: 'All workspaces',
  restaurantId: 'All restaurants',
  outletId: 'All outlets',
};

const restaurantCatalog = [
  { id: 'All restaurants', label: 'All restaurants' },
  { id: 'Urban Spice', label: 'Urban Spice' },
  { id: 'Harbor Bites', label: 'Harbor Bites' },
  { id: 'Saffron Grove', label: 'Saffron Grove' },
];

const outletCatalog: Record<string, string[]> = {
  'All restaurants': ['All outlets', 'Main Outlet', 'Satellite Outlet', 'Garden Terrace'],
  'Urban Spice': ['All outlets', 'Main Outlet', 'Satellite Outlet', 'Rooftop Lounge'],
  'Harbor Bites': ['All outlets', 'Harbor Kitchen', 'Waterfront Bar', 'Delivery Hub'],
  'Saffron Grove': ['All outlets', 'Central Dining', 'Express Counter', 'Private Dining'],
};

@Injectable({ providedIn: 'root' })
export class RestaurantContextService {
  readonly context = signal<RestaurantOutletContext>(this.readPersistedContext());

  readonly restaurantOptions = restaurantCatalog.map((item) => item.id);

  getOutletOptions(restaurantId: string): string[] {
    return outletCatalog[restaurantId] ?? outletCatalog['All restaurants'];
  }

  setOrganization(organizationId: string): void {
    this.context.update((ctx) => ({ ...ctx, organizationId }));
    this.persist();
  }

  setWorkspace(workspaceId: string): void {
    this.context.update((ctx) => ({ ...ctx, workspaceId }));
    this.persist();
  }

  setRestaurant(restaurantId: string): void {
    const nextRestaurant = restaurantId || 'All restaurants';
    const nextOutlet = this.getOutletOptions(nextRestaurant).includes(this.context().outletId ?? '') ? this.context().outletId : 'All outlets';
    this.context.update((ctx) => ({ ...ctx, restaurantId: nextRestaurant, outletId: nextOutlet }));
    this.persist();
  }

  setOutlet(outletId?: string): void {
    this.context.update((ctx) => ({ ...ctx, outletId: outletId || 'All outlets' }));
    this.persist();
  }

  clear(): void {
    this.context.set({ ...defaultContext });
    localStorage.removeItem(STORAGE_KEY);
  }

  restore(): void {
    this.context.set(this.readPersistedContext());
  }

  private persist(): void {
    const current = this.context();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  }

  private readPersistedContext(): RestaurantOutletContext {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return { ...defaultContext };
      }

      const parsed = JSON.parse(raw) as Partial<RestaurantOutletContext>;
      if (!parsed.organizationId || !parsed.workspaceId || !parsed.restaurantId) {
        return { ...defaultContext };
      }

      return {
        organizationId: parsed.organizationId,
        workspaceId: parsed.workspaceId,
        restaurantId: parsed.restaurantId,
        outletId: parsed.outletId || 'All outlets',
      };
    } catch {
      return { ...defaultContext };
    }
  }
}

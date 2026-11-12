import { Injectable, computed, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { AuthUser } from '../auth/auth.models';
import { Organization, Outlet, Restaurant, Workspace } from '../api/api.types';

export interface TenantContext {
  organizationId: string | null;
  workspaceId: string | null;
  restaurantId: string | null;
  outletId: string | null;
}

export interface TenantContextOptions {
  organizations: Organization[];
  workspaces: Workspace[];
  restaurants: Restaurant[];
  outlets: Outlet[];
  restaurantBoundRestaurantId?: string | null;
}

const CONTEXT_STORAGE_KEY = 'restaurant-os-authorized-context-v1';

interface PersistedTenantContext extends TenantContext {
  version: 1;
}

@Injectable({ providedIn: 'root' })
export class TenantContextService {
  private readonly contextSignal = signal<TenantContext>({
    organizationId: null,
    workspaceId: null,
    restaurantId: null,
    outletId: null,
  });
  private readonly organizationsSignal = signal<Organization[]>([]);
  private readonly workspacesSignal = signal<Workspace[]>([]);
  private readonly restaurantsSignal = signal<Restaurant[]>([]);
  private readonly outletsSignal = signal<Outlet[]>([]);
  private readonly restaurantBoundRestaurantIdSignal = signal<string | null>(null);
  private readonly optionsLoadingSignal = signal(false);
  private readonly optionsErrorSignal = signal<string | null>(null);
  private readonly restorationNoticeSignal = signal<string | null>(null);
  private readonly storageWarningSignal = signal<string | null>(null);
  private readonly versionSignal = signal(0);
  private pendingRestoration: TenantContext | null = null;
  readonly context = this.contextSignal.asReadonly();
  readonly organizationId = computed(() => this.contextSignal().organizationId);
  readonly workspaceId = computed(() => this.contextSignal().workspaceId);
  readonly restaurantId = computed(() => this.contextSignal().restaurantId);
  readonly outletId = computed(() => this.contextSignal().outletId);
  readonly organizations = this.organizationsSignal.asReadonly();
  readonly organization = computed(() =>
    this.organizationsSignal().find((item) => item.id === this.organizationId()) ?? null
  );
  readonly authorizedRestaurants = this.restaurantsSignal.asReadonly();
  readonly authorizedOutlets = this.outletsSignal.asReadonly();
  readonly workspaces = computed(() =>
    this.workspacesSignal().filter((item) => item.organizationId === this.organizationId())
  );
  readonly restaurants = computed(() =>
    this.restaurantsSignal().filter((item) => item.workspaceId === this.workspaceId())
  );
  readonly outlets = computed(() =>
    this.outletsSignal().filter((item) => item.restaurantId === this.restaurantId())
  );
  readonly restaurantBoundRestaurantId = this.restaurantBoundRestaurantIdSignal.asReadonly();
  readonly restaurantBoundRestaurant = computed(() =>
    this.restaurantsSignal().find((item) => item.id === this.restaurantBoundRestaurantId()) ?? null,
  );
  readonly isRestaurantBound = computed(() => this.restaurantBoundRestaurantIdSignal() !== null);
  readonly optionsLoading = this.optionsLoadingSignal.asReadonly();
  readonly optionsError = this.optionsErrorSignal.asReadonly();
  readonly restorationNotice = this.restorationNoticeSignal.asReadonly();
  readonly storageWarning = this.storageWarningSignal.asReadonly();
  readonly version = this.versionSignal.asReadonly();
  readonly contextChanged$ = new Subject<TenantContext>();

  initializeFromUser(user: AuthUser): void {
    if (user.status !== 'ACTIVE' || !user.organizationId) {
      throw new Error('Cannot initialize tenant context from an inactive or unscoped user.');
    }
    this.organizationsSignal.set([]);
    this.workspacesSignal.set([]);
    this.restaurantsSignal.set([]);
    this.outletsSignal.set([]);
    this.restaurantBoundRestaurantIdSignal.set(null);
    this.optionsErrorSignal.set(null);
    this.restorationNoticeSignal.set(null);
    this.storageWarningSignal.set(null);
    this.pendingRestoration = this.readPersistedContext(user.organizationId);
    this.setContext({
      organizationId: user.organizationId,
      workspaceId: null,
      restaurantId: null,
      outletId: null,
    }, false);
  }

  setContextOptions(options: TenantContextOptions): void {
    const organizationId = this.contextSignal().organizationId;
    if (!organizationId || options.organizations.length !== 1 ||
        options.organizations[0].id !== organizationId ||
        options.organizations[0].status !== 'ACTIVE') {
      throw new Error('Backend context options must contain only the authenticated active organization.');
    }
    const workspaceIds = new Set(options.workspaces.map((workspace) => workspace.id));
    const restaurantIds = new Set(options.restaurants.map((restaurant) => restaurant.id));
    const restaurantBoundId = options.restaurantBoundRestaurantId ?? null;
    if (options.workspaces.some((workspace) =>
      workspace.organizationId !== organizationId || workspace.status !== 'ACTIVE') ||
      options.restaurants.some((restaurant) =>
        !workspaceIds.has(restaurant.workspaceId) || restaurant.status !== 'ACTIVE') ||
      options.outlets.some((outlet) =>
        !restaurantIds.has(outlet.restaurantId) || outlet.status !== 'ACTIVE') ||
      (restaurantBoundId !== null && !restaurantIds.has(restaurantBoundId))) {
      throw new Error('Backend context options contain an inactive or inconsistent tenant hierarchy.');
    }

    this.organizationsSignal.set(options.organizations);
    this.workspacesSignal.set(options.workspaces);
    this.restaurantsSignal.set(options.restaurants);
    this.outletsSignal.set(options.outlets);
    this.restaurantBoundRestaurantIdSignal.set(restaurantBoundId);

    const savedContext = this.pendingRestoration;
    const context = savedContext ?? this.contextSignal();
    const boundRestaurant = restaurantBoundId
      ? options.restaurants.find((item) => item.id === restaurantBoundId) ?? null
      : null;
    const workspaceId = boundRestaurant?.workspaceId ??
      (context.workspaceId && workspaceIds.has(context.workspaceId) ? context.workspaceId : null);
    const restaurantId = boundRestaurant?.id ?? (workspaceId && context.restaurantId && options.restaurants.some((item) =>
      item.id === context.restaurantId && item.workspaceId === workspaceId) ? context.restaurantId : null);
    const outletId = restaurantId && context.outletId && options.outlets.some((item) =>
      item.id === context.outletId && item.restaurantId === restaurantId) ? context.outletId : null;
    const validatedContext = { organizationId, workspaceId, restaurantId, outletId };
    if (savedContext && (
      savedContext.workspaceId !== workspaceId ||
      savedContext.restaurantId !== restaurantId ||
      savedContext.outletId !== outletId
    )) {
      this.restorationNoticeSignal.set('Your previous location is no longer available. Choose an authorized location.');
    }
    this.pendingRestoration = null;
    this.setContext(validatedContext, false);
    this.persistContext(validatedContext);
  }

  setOrganizations(options: Organization[]): void {
    const organizationId = this.contextSignal().organizationId;
    if (organizationId && !options.some((option) => option.id === organizationId)) {
      throw new Error('The backend organization list does not include the authenticated organization.');
    }
    this.organizationsSignal.set(options);
  }

  setWorkspaces(options: Workspace[]): void {
    const organizationId = this.contextSignal().organizationId;
    if (options.some((option) => option.organizationId !== organizationId)) {
      throw new Error('A workspace does not belong to the authenticated organization.');
    }
    this.workspacesSignal.set(options);
    const selected = this.contextSignal().workspaceId;
    if (selected && !options.some((option) => option.id === selected)) {
      this.selectWorkspace(null);
    }
  }

  setRestaurants(options: Restaurant[]): void {
    const workspaceId = this.contextSignal().workspaceId;
    if (options.some((option) => option.workspaceId !== workspaceId)) {
      throw new Error('A restaurant does not belong to the selected workspace.');
    }
    this.restaurantsSignal.set(options);
    const selected = this.contextSignal().restaurantId;
    if (selected && !options.some((option) => option.id === selected)) {
      this.selectRestaurant(null);
    }
  }

  setOutlets(options: Outlet[]): void {
    const restaurantId = this.contextSignal().restaurantId;
    if (options.some((option) => option.restaurantId !== restaurantId)) {
      throw new Error('An outlet does not belong to the selected restaurant.');
    }
    this.outletsSignal.set(options);
    const selected = this.contextSignal().outletId;
    if (selected && !options.some((option) => option.id === selected)) {
      this.selectOutlet(null);
    }
  }

  selectWorkspace(workspaceId: string | null): void {
    const boundRestaurant = this.restaurantBoundRestaurant();
    if (boundRestaurant && workspaceId !== boundRestaurant.workspaceId) {
      throw new Error('A restaurant-bound user cannot change workspace context.');
    }
    if (workspaceId && !this.workspacesSignal().some((workspace) => workspace.id === workspaceId)) {
      throw new Error('Workspace selection must come from the backend-provided workspace list.');
    }
    this.setContext({ ...this.contextSignal(), workspaceId, restaurantId: null, outletId: null });
  }

  selectRestaurant(restaurantId: string | null): void {
    if (this.isRestaurantBound() && restaurantId !== this.restaurantBoundRestaurantId()) {
      throw new Error('A restaurant-bound user cannot change restaurant context.');
    }
    if (restaurantId && !this.restaurantsSignal().some((restaurant) => restaurant.id === restaurantId)) {
      throw new Error('Restaurant selection must come from the backend-provided restaurant list.');
    }
    this.setContext({ ...this.contextSignal(), restaurantId, outletId: null });
  }

  selectOutlet(outletId: string | null): void {
    if (outletId && !this.outletsSignal().some((outlet) => outlet.id === outletId)) {
      throw new Error('Outlet selection must come from the backend-provided outlet list.');
    }
    this.setContext({ ...this.contextSignal(), outletId });
  }

  setOptionsLoading(loading: boolean): void {
    this.optionsLoadingSignal.set(loading);
  }

  setOptionsError(message: string | null): void {
    this.optionsErrorSignal.set(message);
  }

  clearContextOptions(message: string): void {
    this.workspacesSignal.set([]);
    this.restaurantsSignal.set([]);
    this.outletsSignal.set([]);
    this.restaurantBoundRestaurantIdSignal.set(null);
    this.setContext({
      organizationId: this.contextSignal().organizationId,
      workspaceId: null,
      restaurantId: null,
      outletId: null,
    }, false);
    this.optionsErrorSignal.set(message);
  }

  clear(): void {
    this.organizationsSignal.set([]);
    this.workspacesSignal.set([]);
    this.restaurantsSignal.set([]);
    this.outletsSignal.set([]);
    this.restaurantBoundRestaurantIdSignal.set(null);
    this.optionsLoadingSignal.set(false);
    this.optionsErrorSignal.set(null);
    this.restorationNoticeSignal.set(null);
    this.storageWarningSignal.set(null);
    this.pendingRestoration = null;
    this.clearPersistedContext();
    this.setContext({
      organizationId: null,
      workspaceId: null,
      restaurantId: null,
      outletId: null,
    }, false);
  }

  private setContext(context: TenantContext, persist = true): void {
    if (JSON.stringify(context) === JSON.stringify(this.contextSignal())) return;
    this.contextSignal.set(context);
    this.versionSignal.update((version) => version + 1);
    this.contextChanged$.next(context);
    if (persist) this.persistContext(context);
  }

  private readPersistedContext(organizationId: string): TenantContext | null {
    if (typeof window === 'undefined') return null;
    let raw: string | null;
    try {
      raw = window.sessionStorage.getItem(CONTEXT_STORAGE_KEY);
    } catch {
      this.storageWarningSignal.set('This browser cannot read your remembered location; choose an authorized location.');
      return null;
    }
    if (!raw) return null;
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      this.restorationNoticeSignal.set('Your previous location could not be restored. Choose an authorized location.');
      this.clearPersistedContext();
      return null;
    }
    if (!isPersistedTenantContext(value) || value.organizationId !== organizationId) {
      this.restorationNoticeSignal.set('Your previous location could not be restored. Choose an authorized location.');
      this.clearPersistedContext();
      return null;
    }
    return {
      organizationId: value.organizationId,
      workspaceId: value.workspaceId,
      restaurantId: value.restaurantId,
      outletId: value.outletId,
    };
  }

  private persistContext(context: TenantContext): void {
    if (typeof window === 'undefined') return;
    try {
      const value: PersistedTenantContext = { version: 1, ...context };
      window.sessionStorage.setItem(CONTEXT_STORAGE_KEY, JSON.stringify(value));
      this.storageWarningSignal.set(null);
    } catch {
      this.storageWarningSignal.set('This browser cannot remember your selected location; it will reset after refresh.');
    }
  }

  private clearPersistedContext(): void {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.removeItem(CONTEXT_STORAGE_KEY);
      this.storageWarningSignal.set(null);
    } catch {
      this.storageWarningSignal.set('This browser could not clear the remembered location.');
    }
  }
}

function isPersistedTenantContext(value: unknown): value is PersistedTenantContext {
  if (typeof value !== 'object' || value === null) return false;
  const context = value as Record<string, unknown>;
  const optionalId = (id: unknown): id is string | null => id === null || typeof id === 'string';
  return context['version'] === 1 &&
    typeof context['organizationId'] === 'string' &&
    optionalId(context['workspaceId']) &&
    optionalId(context['restaurantId']) &&
    optionalId(context['outletId']);
}

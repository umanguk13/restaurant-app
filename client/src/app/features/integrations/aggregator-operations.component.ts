import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { normalizeApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { AuthService } from '../../core/services/auth.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import {
  AggregatorApiService,
  AggregatorConnectionMode,
  AggregatorEvent,
  AggregatorMapping,
  AggregatorProvider,
  AggregatorProviderId,
} from './aggregator-api.service';

type LoadState = 'idle' | 'loading' | 'ready' | 'empty' | 'error' | 'unauthorized' | 'context-required';
type OperationsTab = 'mappings' | 'events';

@Component({
  selector: 'app-aggregator-operations',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './aggregator-operations.component.html',
  styleUrl: './aggregator-operations.component.scss',
})
export class AggregatorOperationsComponent {
  private readonly api = inject(AggregatorApiService);
  private readonly tenant = inject(TenantContextService);
  private readonly capabilities = inject(CapabilityService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private generation = 0;

  readonly context = this.tenant.context;
  readonly outlets = this.tenant.outlets;
  readonly tab = signal<OperationsTab>('mappings');
  readonly providers = signal<AggregatorProvider[]>([]);
  readonly mappings = signal<AggregatorMapping[]>([]);
  readonly events = signal<AggregatorEvent[]>([]);
  readonly mappingState = signal<LoadState>('idle');
  readonly eventState = signal<LoadState>('idle');
  readonly mappingPage = signal(1);
  readonly mappingTotalPages = signal(1);
  readonly eventPage = signal(1);
  readonly eventTotalPages = signal(1);
  readonly saving = signal(false);
  readonly retryingEventId = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly actionSuccess = signal<string | null>(null);
  readonly mappingError = signal<string | null>(null);
  readonly eventError = signal<string | null>(null);
  readonly provider = signal<AggregatorProviderId>('ZOMATO');
  readonly externalAccountReference = signal('');
  readonly outletId = signal('');
  readonly connectionMode = signal<AggregatorConnectionMode>('SANDBOX');
  readonly selectedRestaurantId = computed(() => this.context().restaurantId);
  readonly canCreateMapping = computed(() => this.hasCapability('aggregator-integrations', 'CREATE'));
  readonly canUpdateMapping = computed(() => this.hasCapability('aggregator-integrations', 'UPDATE'));
  readonly canReadEvents = computed(() => this.hasCapability('aggregator-events', 'READ'));
  readonly canRetryEvents = computed(() => this.hasCapability('aggregator-events', 'UPDATE'));

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.generation += 1;
      this.clearProtectedData();
    });
    this.tenant.contextChanged$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.generation += 1;
        this.clearProtectedData();
        this.load();
      });
    effect(() => {
      if (!this.auth.isAuthenticated()) this.clearProtectedData();
    });
    effect(() => {
      const restaurantId = this.selectedRestaurantId();
      if (!restaurantId || !this.capabilities.isScopeLoaded('RESTAURANT', restaurantId)) return;
      if (!this.capabilities.canForScope({ domain: 'aggregator-integrations', action: 'READ', scope: 'RESTAURANT' }, restaurantId)) {
        this.clearProtectedData();
        this.mappingState.set('unauthorized');
        this.eventState.set('unauthorized');
      } else if (this.mappingState() === 'unauthorized' && this.auth.isAuthenticated()) {
        this.load();
      }
    });
    this.load();
  }

  load(): void {
    const restaurantId = this.selectedRestaurantId();
    const generation = ++this.generation;
    this.actionError.set(null);
    this.actionSuccess.set(null);
    this.mappingError.set(null);
    this.eventError.set(null);
    if (!restaurantId) {
      this.clearProtectedData();
      this.mappingState.set('context-required');
      this.eventState.set('context-required');
      return;
    }
    this.mappingState.set('loading');
    this.api.listProviders()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (!this.isCurrent(generation, restaurantId)) return;
          this.providers.set(response.data.providers);
        },
        error: (error: unknown) => this.handleLoadError(error, 'mapping', generation, restaurantId),
      });
    this.loadMappings(generation, restaurantId);
    if (this.canReadEvents()) this.loadEvents(generation, restaurantId);
    else {
      this.events.set([]);
      this.eventState.set('unauthorized');
    }
  }

  createMapping(): void {
    const accountReference = this.externalAccountReference().trim();
    const restaurantId = this.selectedRestaurantId();
    if (!restaurantId || !this.canCreateMapping() || !accountReference || accountReference.length > 200 || this.saving()) return;
    const generation = this.generation;
    const selectedOutlet = this.context().outletId || this.outletId() || null;
    this.saving.set(true);
    this.actionError.set(null);
    this.actionSuccess.set(null);
    this.api.createMapping({
      provider: this.provider(),
      externalAccountReference: accountReference,
      outletId: selectedOutlet,
      connectionMode: this.connectionMode(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        if (!this.isCurrent(generation, restaurantId)) return;
        this.externalAccountReference.set('');
        this.actionSuccess.set('Disabled mapping created.');
        this.loadMappings(generation, restaurantId);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (!this.isCurrent(generation, restaurantId)) return;
        this.handleActionError(error);
      },
    });
  }

  updateMode(mapping: AggregatorMapping, mode: AggregatorConnectionMode): void {
    const restaurantId = this.selectedRestaurantId();
    if (!restaurantId || !this.canUpdateMapping() || this.saving() || mode === mapping.connectionMode) return;
    const generation = this.generation;
    this.saving.set(true);
    this.actionError.set(null);
    this.api.updateMapping(mapping.id, { connectionMode: mode }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        if (!this.isCurrent(generation, restaurantId)) return;
        this.actionSuccess.set('Mapping metadata updated.');
        this.loadMappings(generation, restaurantId);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (!this.isCurrent(generation, restaurantId)) return;
        this.handleActionError(error);
      },
    });
  }

  disableMapping(mapping: AggregatorMapping): void {
    const restaurantId = this.selectedRestaurantId();
    if (!restaurantId || !this.canUpdateMapping() || this.saving() || !mapping.enabled) return;
    const generation = this.generation;
    this.saving.set(true);
    this.actionError.set(null);
    this.api.updateMapping(mapping.id, { enabled: false }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        if (!this.isCurrent(generation, restaurantId)) return;
        this.actionSuccess.set('Mapping disabled.');
        this.loadMappings(generation, restaurantId);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (!this.isCurrent(generation, restaurantId)) return;
        this.handleActionError(error);
      },
    });
  }

  retry(event: AggregatorEvent): void {
    const restaurantId = this.selectedRestaurantId();
    if (!restaurantId || !this.canRetryEvents() || !this.isRetryable(event) || this.retryingEventId()) return;
    const generation = this.generation;
    this.retryingEventId.set(event.id);
    this.actionError.set(null);
    this.actionSuccess.set(null);
    this.api.retryEvent(event.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.retryingEventId.set(null);
        if (!this.isCurrent(generation, restaurantId)) return;
        this.actionSuccess.set(`Retry finished with status ${response.data.status}.`);
        this.loadEvents(generation, restaurantId);
      },
      error: (error: unknown) => {
        this.retryingEventId.set(null);
        if (!this.isCurrent(generation, restaurantId)) return;
        this.handleActionError(error);
      },
    });
  }

  isRetryable(event: AggregatorEvent): boolean {
    return event.status === 'RETRYABLE_FAILURE' &&
      event.attemptCount < event.maxAttempts &&
      (!event.nextAttemptAt || new Date(event.nextAttemptAt).getTime() <= Date.now());
  }

  setTab(tab: OperationsTab): void {
    this.tab.set(tab);
    if (tab === 'events' && this.eventState() === 'idle') this.load();
  }

  changePage(direction: -1 | 1, section: OperationsTab): void {
    const page = section === 'mappings' ? this.mappingPage() : this.eventPage();
    const totalPages = section === 'mappings' ? this.mappingTotalPages() : this.eventTotalPages();
    if (page + direction < 1 || page + direction > totalPages) return;
    if (section === 'mappings') this.mappingPage.set(page + direction);
    else this.eventPage.set(page + direction);
    const restaurantId = this.selectedRestaurantId();
    if (!restaurantId) return;
    if (section === 'mappings') this.loadMappings(this.generation, restaurantId);
    else this.loadEvents(this.generation, restaurantId);
  }

  providerStatus(providerId: AggregatorProviderId): string {
    return this.providers().find((item) => item.provider === providerId)?.status ?? 'CONTRACT_PENDING';
  }

  outletName(outletId: string): string {
    return this.outlets().find((outlet) => outlet.id === outletId)?.name ?? outletId;
  }

  private loadMappings(generation: number, restaurantId: string): void {
    if (!this.hasCapability('aggregator-integrations', 'READ')) {
      this.mappings.set([]);
      this.mappingState.set('unauthorized');
      return;
    }
    this.mappingState.set('loading');
    this.api.listMappings(this.mappingPage(), 25).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!this.isCurrent(generation, restaurantId)) return;
        this.mappings.set(response.data);
        this.mappingTotalPages.set(response.pagination.totalPages);
        this.mappingState.set(response.data.length ? 'ready' : 'empty');
      },
      error: (error: unknown) => this.handleLoadError(error, 'mapping', generation, restaurantId),
    });
  }

  private loadEvents(generation: number, restaurantId: string): void {
    if (!this.canReadEvents()) {
      this.events.set([]);
      this.eventState.set('unauthorized');
      return;
    }
    this.eventState.set('loading');
    this.api.listEvents(this.eventPage(), 25).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!this.isCurrent(generation, restaurantId)) return;
        this.events.set(response.data);
        this.eventTotalPages.set(response.pagination.totalPages);
        this.eventState.set(response.data.length ? 'ready' : 'empty');
      },
      error: (error: unknown) => this.handleLoadError(error, 'event', generation, restaurantId),
    });
  }

  private handleLoadError(error: unknown, section: 'mapping' | 'event', generation: number, restaurantId: string): void {
    if (!this.isCurrent(generation, restaurantId)) return;
    const normalized = normalizeApiError(error);
    if (section === 'mapping') {
      this.mappings.set([]);
      this.mappingError.set(normalized.message);
      this.mappingState.set(normalized.status === 403 ? 'unauthorized' : 'error');
    } else {
      this.events.set([]);
      this.eventError.set(normalized.message);
      this.eventState.set(normalized.status === 403 ? 'unauthorized' : 'error');
    }
    if (normalized.status === 403) this.refreshCapabilitiesAfterDenial(restaurantId);
  }

  private handleActionError(error: unknown): void {
    const normalized = normalizeApiError(error);
    this.actionError.set(normalized.message);
    if (normalized.status === 403) {
      this.clearProtectedData();
      const restaurantId = this.selectedRestaurantId();
      if (restaurantId) this.refreshCapabilitiesAfterDenial(restaurantId);
    }
  }

  private refreshCapabilitiesAfterDenial(restaurantId: string): void {
    this.capabilities.refreshForScope('RESTAURANT', restaurantId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((loaded) => {
      if (!loaded || !this.capabilities.canForScope(
        { domain: 'aggregator-integrations', action: 'READ', scope: 'RESTAURANT' },
        restaurantId,
      )) {
        this.clearProtectedData();
        this.mappingState.set('unauthorized');
        this.eventState.set('unauthorized');
      }
    });
  }

  private hasCapability(domain: string, action: 'READ' | 'CREATE' | 'UPDATE'): boolean {
    const restaurantId = this.selectedRestaurantId();
    return !!restaurantId && this.capabilities.canForScope(
      { domain, action, scope: 'RESTAURANT' },
      restaurantId,
    );
  }

  private isCurrent(generation: number, restaurantId: string): boolean {
    return generation === this.generation && this.selectedRestaurantId() === restaurantId && this.auth.isAuthenticated();
  }

  private clearProtectedData(): void {
    this.saving.set(false);
    this.retryingEventId.set(null);
    this.providers.set([]);
    this.mappings.set([]);
    this.events.set([]);
    this.mappingError.set(null);
    this.eventError.set(null);
    this.actionError.set(null);
    this.actionSuccess.set(null);
    this.mappingState.set('idle');
    this.eventState.set('idle');
  }
}

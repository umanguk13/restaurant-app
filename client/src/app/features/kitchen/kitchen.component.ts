import { CommonModule } from '@angular/common';
import { Component, DestroyRef, Injector, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { map, mergeMap, switchMap } from 'rxjs/operators';
import { normalizeApiError } from '../../core/api/api-error';
import { ApplicationContextService } from '../../core/services/application-context.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { CapabilityService } from '../../core/auth/capability.service';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { KitchenService, KitchenStation, Kot, KotItem, KotItemStatus, KotStatus, KnownKotItemStatus } from './kitchen.service';

type QueueState = 'idle' | 'context' | 'loading' | 'ready' | 'forbidden' | 'error';
interface ItemAction {
  status: KnownKotItemStatus;
  label: string;
}
interface PendingItemConfirmation {
  itemId: string;
  status: 'CANCELLED' | 'VOIDED';
}

const primaryStatuses: KotStatus[] = ['QUEUED', 'IN_PROGRESS', 'READY', 'COMPLETED'];
const statusOrder: KotStatus[] = ['DRAFT', ...primaryStatuses, 'CANCELLED', 'VOIDED'];
const itemActionsByStatus: Record<string, ItemAction[]> = {
  QUEUED: [
    { status: 'IN_PROGRESS', label: 'Start' },
    { status: 'CANCELLED', label: 'Cancel item' },
    { status: 'VOIDED', label: 'Void item' },
  ],
  IN_PROGRESS: [
    { status: 'READY', label: 'Mark ready' },
    { status: 'CANCELLED', label: 'Cancel item' },
    { status: 'VOIDED', label: 'Void item' },
  ],
  READY: [
    { status: 'COMPLETED', label: 'Complete' },
    { status: 'CANCELLED', label: 'Cancel item' },
  ],
};

@Component({
  selector: 'app-kitchen',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './kitchen.component.html',
  styleUrl: './kitchen.component.scss',
})
export class KitchenComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly service = inject(KitchenService);
  private readonly tenant = inject(TenantContextService);
  private readonly applicationContext = inject(ApplicationContextService);
  private readonly capabilities = inject(CapabilityService);
  private readonly realtime = inject(RealtimeService);
  private queueGeneration = 0;
  private unsubscribeKitchenChannel: (() => void) | null = null;
  private hasConnectedRealtime = false;

  readonly queueState = signal<QueueState>('idle');
  readonly queueError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly tickets = signal<Kot[]>([]);
  readonly stations = signal<KitchenStation[]>([]);
  readonly searchTerm = signal('');
  readonly stationFilter = signal('');
  readonly pendingItemId = signal<string | null>(null);
  readonly pendingKotId = signal<string | null>(null);
  readonly cancellingKotId = signal<string | null>(null);
  readonly confirmingItemAction = signal<PendingItemConfirmation | null>(null);
  readonly voidingKotId = signal<string | null>(null);
  readonly voidReason = signal('');
  readonly canTransition = computed(() => this.capabilities.can({
    domain: 'kot-items',
    action: 'TRANSITION',
    scope: 'OUTLET',
  }));
  readonly canVoidKot = computed(() => this.capabilities.can({
    domain: 'kot',
    action: 'VOID',
    scope: 'OUTLET',
  }));
  readonly canTransitionKot = computed(() => this.capabilities.can({
    domain: 'kot',
    action: 'TRANSITION',
    scope: 'OUTLET',
  }));
  readonly columns = computed(() => {
    const present = new Set(this.tickets().map((ticket) => ticket.status));
    const known = statusOrder.filter((status) => primaryStatuses.includes(status) || present.has(status));
    const unknown = [...present].filter((status) => !statusOrder.includes(status)).sort();
    return [...known, ...unknown];
  });
  readonly summary = computed(() => {
    const tickets = this.tickets();
    return {
      open: tickets.filter((ticket) => !isTerminalKotStatus(ticket.status)).length,
      queued: tickets.filter((ticket) => ticket.status === 'QUEUED').length,
      inProgress: tickets.filter((ticket) => ticket.status === 'IN_PROGRESS').length,
      ready: tickets.filter((ticket) => ticket.status === 'READY').length,
      completed: tickets.filter((ticket) => ticket.status === 'COMPLETED').length,
    };
  });

  readonly visibleTickets = computed(() => {
    const query = this.searchTerm().trim().toLowerCase();
    const stationId = this.stationFilter();
    return this.tickets().filter((ticket) => {
      const items = this.visibleItems(ticket);
      if (stationId && items.length === 0) return false;
      const searchMatches = !query || [
        ticket.kotNumber,
        ticket.orderId,
        ticket.customerName ?? '',
        ticket.tableReference ?? '',
        ticket.notes ?? '',
        ...items.map((item) => item.itemNameSnapshot),
      ].join(' ').toLowerCase().includes(query);
      return searchMatches;
    });
  });

  ngOnInit(): void {
    this.tenant.contextChanged$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.queueGeneration += 1;
      this.hasConnectedRealtime = false;
      this.closeKitchenChannel();
      this.clearOutletData();
    });
    effect(() => {
      const context = this.tenant.context();
      const appState = this.applicationContext.state();
      const capabilitiesLoading = this.capabilities.loading();
      const capabilitiesError = this.capabilities.hasError();

      if (appState === 'loading' || capabilitiesLoading) {
        this.closeKitchenChannel();
        this.clearOutletData(appState === 'ready' && capabilitiesLoading);
        this.queueState.set('idle');
        this.queueError.set(null);
        return;
      }
      if (appState === 'error' || capabilitiesError) {
        this.closeKitchenChannel();
        this.clearOutletData();
        this.queueState.set('error');
        this.queueError.set(this.applicationContext.error() ?? 'Unable to verify kitchen permissions.');
        return;
      }
      if (appState !== 'ready' || !context.restaurantId || !context.outletId) {
        this.closeKitchenChannel();
        this.clearOutletData();
        this.queueState.set('context');
        this.queueError.set('Select an authorized outlet to view its kitchen queue.');
        return;
      }

      if (!this.capabilities.can({ domain: 'kot', action: 'READ', scope: 'OUTLET' })) {
        this.closeKitchenChannel();
        this.clearOutletData();
        this.queueState.set('forbidden');
        this.queueError.set('You do not have permission to view KOTs for this outlet.');
        return;
      }
      this.subscribeToCurrentOutlet();
      this.loadQueue();
    }, { injector: this.injector });
    effect(() => {
      if (this.realtime.state() !== 'CONNECTED') return;
      if (this.hasConnectedRealtime) this.loadQueue(true);
      this.hasConnectedRealtime = true;
    }, { injector: this.injector });
  }

  ngOnDestroy(): void {
    this.queueGeneration += 1;
    this.closeKitchenChannel();
  }

  refresh(): void {
    this.loadQueue();
  }

  changeStationFilter(stationId: string): void {
    if (stationId === this.stationFilter()) return;
    this.stationFilter.set(stationId);
    this.loadQueue();
  }

  groupFor(status: KotStatus): Kot[] {
    return this.visibleTickets().filter((ticket) => ticket.status === status);
  }

  visibleItems(ticket: Kot): KotItem[] {
    const stationId = this.stationFilter();
    return (ticket.items ?? []).filter((item) => !stationId || item.stationId === stationId);
  }

  stationName(stationId: string): string {
    return this.stations().find((station) => station.id === stationId)?.name ?? `Station ${stationId}`;
  }

  itemActions(status: KotItemStatus): ItemAction[] {
    return itemActionsByStatus[status] ?? [];
  }

  canCancelKot(ticket: Kot): boolean {
    return this.canTransitionKot() && isKotCancellable(ticket.status);
  }

  transitionItem(item: KotItem, toStatus: KnownKotItemStatus): void {
    if (!this.canTransition() || this.pendingItemId() || !this.isCurrentItem(item) ||
        !this.itemActions(item.status).some((action) => action.status === toStatus)) return;
    if (toStatus === 'CANCELLED' || toStatus === 'VOIDED') {
      this.confirmingItemAction.set({ itemId: item.id, status: toStatus });
      return;
    }
    this.performItemTransition(item, toStatus);
  }

  confirmItemTransition(item: KotItem): void {
    const confirmation = this.confirmingItemAction();
    if (!confirmation || confirmation.itemId !== item.id) return;
    this.confirmingItemAction.set(null);
    this.performItemTransition(item, confirmation.status);
  }

  cancelItemConfirmation(): void {
    this.confirmingItemAction.set(null);
  }

  beginCancelKot(ticket: Kot): void {
    if (!this.canCancelKot(ticket) || this.pendingKotId() ||
        !this.isCurrentTicket(ticket)) return;
    this.cancellingKotId.set(ticket.id);
  }

  cancelKotConfirmation(): void {
    this.cancellingKotId.set(null);
  }

  cancelKot(ticket: Kot): void {
    const outletId = this.tenant.context().outletId;
    if (!outletId || !this.canCancelKot(ticket) || this.pendingKotId() ||
        this.cancellingKotId() !== ticket.id ||
        !this.isCurrentTicket(ticket)) return;
    const generation = this.queueGeneration;
    this.pendingKotId.set(ticket.id);
    this.actionError.set(null);
    this.service.transitionKot(ticket.id, 'CANCELLED', globalThis.crypto.randomUUID()).pipe(
      switchMap(() => this.service.getKot(ticket.id)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (updatedKot) => {
        if (generation !== this.queueGeneration || this.tenant.context().outletId !== outletId) return;
        this.replaceTicket(updatedKot);
        this.pendingKotId.set(null);
        this.cancelKotConfirmation();
      },
      error: (error: unknown) => {
        if (generation !== this.queueGeneration) return;
        this.pendingKotId.set(null);
        this.actionError.set(this.actionErrorMessage(error));
        this.cancelKotConfirmation();
        this.loadQueue(true);
      },
    });
  }

  beginVoidKot(ticket: Kot): void {
    if (!this.canVoidKot() || !isKotVoidable(ticket.status) || this.pendingKotId()) return;
    this.voidingKotId.set(ticket.id);
    this.voidReason.set('');
  }

  cancelVoidKot(): void {
    this.voidingKotId.set(null);
    this.voidReason.set('');
  }

  voidKot(ticket: Kot): void {
    const reason = this.voidReason().trim();
    const outletId = this.tenant.context().outletId;
    if (!reason || !outletId || !this.canVoidKot() || this.pendingKotId() ||
        this.voidingKotId() !== ticket.id || !isKotVoidable(ticket.status)) return;
    const generation = this.queueGeneration;
    this.pendingKotId.set(ticket.id);
    this.actionError.set(null);
    this.service.voidKot(ticket.id, reason, globalThis.crypto.randomUUID()).pipe(
      switchMap(() => this.service.getKot(ticket.id)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (updatedKot) => {
        if (generation !== this.queueGeneration || this.tenant.context().outletId !== outletId) return;
        this.replaceTicket(updatedKot);
        this.pendingKotId.set(null);
        this.cancelVoidKot();
      },
      error: (error: unknown) => {
        if (generation !== this.queueGeneration) return;
        this.pendingKotId.set(null);
        this.actionError.set(this.actionErrorMessage(error));
        this.cancelVoidKot();
        this.loadQueue(true);
      },
    });
  }

  elapsedMinutes(createdAt: string): number | null {
    const created = new Date(createdAt).getTime();
    return Number.isFinite(created) ? Math.max(0, Math.floor((Date.now() - created) / 60_000)) : null;
  }

  statusLabel(status: string): string {
    return status.replaceAll('_', ' ');
  }

  private performItemTransition(item: KotItem, toStatus: KnownKotItemStatus): void {
    const outletId = this.tenant.context().outletId;
    if (!outletId || !this.canTransition() || this.pendingItemId()) return;
    const generation = this.queueGeneration;
    this.pendingItemId.set(item.id);
    this.actionError.set(null);
    this.service.transitionItem(item.id, toStatus).pipe(
      switchMap((updated) => this.service.getKot(updated.kotId)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (updatedKot) => {
        if (generation !== this.queueGeneration || this.tenant.context().outletId !== outletId) return;
        this.replaceTicket(updatedKot);
        this.pendingItemId.set(null);
      },
      error: (error: unknown) => {
        if (generation !== this.queueGeneration) return;
        this.pendingItemId.set(null);
        this.actionError.set(this.actionErrorMessage(error));
        const normalized = normalizeApiError(error);
        if (normalized.status === 400 || normalized.status === 404 || normalized.status === 409) {
          this.loadQueue(true);
        }
      },
    });
  }

  private replaceTicket(updatedKot: Kot): void {
    this.tickets.update((tickets) => {
      const index = tickets.findIndex((ticket) => ticket.id === updatedKot.id);
      if (index < 0) return [...tickets, updatedKot];
      return tickets.map((ticket) => ticket.id === updatedKot.id ? updatedKot : ticket);
    });
  }

  private isCurrentItem(item: KotItem): boolean {
    return this.tickets().some((ticket) =>
      ticket.id === item.kotId && this.visibleItems(ticket).some((current) =>
        current.id === item.id && current.status === item.status,
      ),
    );
  }

  private isCurrentTicket(ticket: Kot): boolean {
    return this.tickets().some((current) => current.id === ticket.id && current.status === ticket.status);
  }

  private actionErrorMessage(error: unknown): string {
    const normalized = normalizeApiError(error);
    if (normalized.status === 409 || normalized.status === 400) {
      return 'This kitchen queue changed in another session. The queue has been refreshed; review its current status before trying again.';
    }
    if (normalized.status === 404) {
      return 'This kitchen ticket is no longer available in the selected outlet. The queue has been refreshed.';
    }
    return normalized.userMessage;
  }

  private loadQueue(preserveActionError = false): void {
    const generation = ++this.queueGeneration;
    const context = this.tenant.context();
    if (this.applicationContext.state() !== 'ready' || !context.restaurantId || !context.outletId) {
      this.clearOutletData();
      this.queueState.set('context');
      this.queueError.set('Select an authorized outlet to view its kitchen queue.');
      return;
    }
    const capabilitiesLoading = this.capabilities.loading();
    if (capabilitiesLoading || this.capabilities.hasError()) {
      this.clearOutletData(capabilitiesLoading);
      this.queueState.set(capabilitiesLoading ? 'idle' : 'error');
      this.queueError.set(capabilitiesLoading
        ? null
        : 'Unable to verify kitchen permissions. Refresh the application context and try again.');
      return;
    }
    if (!this.capabilities.can({ domain: 'kot', action: 'READ', scope: 'OUTLET' })) {
      this.queueState.set('loading');
      this.queueError.set(null);
      this.capabilities.loadForCurrentContext().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (loaded) => {
          if (generation !== this.queueGeneration) return;
          if (loaded && this.capabilities.can({ domain: 'kot', action: 'READ', scope: 'OUTLET' })) {
            this.loadQueue(preserveActionError);
            return;
          }
          this.clearOutletData();
          this.queueState.set(this.capabilities.hasError() ? 'error' : 'forbidden');
          this.queueError.set(this.capabilities.hasError()
            ? 'Unable to verify kitchen permissions. Refresh the application context and try again.'
            : 'You do not have permission to view KOTs for this outlet.');
        },
      });
      return;
    }

    this.queueState.set('loading');
    this.queueError.set(null);
    if (!preserveActionError) this.actionError.set(null);
    const stationId = this.stationFilter() || undefined;
    const hasKitchenRead = this.capabilities.can({ domain: 'kitchen', action: 'READ', scope: 'RESTAURANT' });
    const hasStationRead = this.capabilities.can({ domain: 'kitchen-stations', action: 'READ', scope: 'OUTLET' });
    const stations$ = hasKitchenRead && hasStationRead
      ? this.service.listActiveKitchens().pipe(
        mergeMap((kitchens) => kitchens.length
          ? forkJoin(kitchens.map((kitchen) => this.service.listActiveStations(kitchen.id)))
          : of([] as KitchenStation[][])),
        map((groups) => groups.flat()),
      )
      : of([] as KitchenStation[]);
    forkJoin({
      tickets: this.service.listKots(stationId),
      stations: stations$,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ tickets, stations }) => {
        if (generation !== this.queueGeneration || this.tenant.context().outletId !== context.outletId) return;
        this.tickets.set(tickets);
        this.stations.set(stations);
        this.queueState.set('ready');
      },
      error: (error: unknown) => {
        if (generation !== this.queueGeneration) return;
        const apiError = normalizeApiError(error);
        this.clearOutletData();
        this.queueState.set(apiError.status === 403 ? 'forbidden' : 'error');
        this.queueError.set(apiError.status === 403
          ? 'You do not have permission to view kitchen data for this outlet.'
          : apiError.userMessage);
      },
    });
  }

  private clearOutletData(preserveFilters = false): void {
    this.tickets.set([]);
    this.stations.set([]);
    if (!preserveFilters) {
      this.searchTerm.set('');
      this.stationFilter.set('');
    }
    this.pendingItemId.set(null);
    this.pendingKotId.set(null);
    this.cancellingKotId.set(null);
    this.confirmingItemAction.set(null);
    this.cancelVoidKot();
  }

  private subscribeToCurrentOutlet(): void {
    const context = this.tenant.context();
    if (!context.restaurantId || !context.outletId) {
      this.closeKitchenChannel();
      return;
    }
    const activeContext = `${context.restaurantId}:${context.outletId}`;
    if (this.activeRealtimeContext === activeContext) return;
    this.closeKitchenChannel();
    this.activeRealtimeContext = activeContext;
    this.unsubscribeKitchenChannel = this.realtime.subscribe(
      `operations.kitchen.outlet.${context.outletId}`,
      (event) => {
        if (event.restaurantId === context.restaurantId && event.outletId === context.outletId &&
            event.eventType.startsWith('KOT_')) {
          this.loadQueue(true);
        }
      },
    );
  }

  private closeKitchenChannel(): void {
    this.unsubscribeKitchenChannel?.();
    this.unsubscribeKitchenChannel = null;
    this.activeRealtimeContext = null;
  }

  private activeRealtimeContext: string | null = null;
}

function isTerminalKotStatus(status: string): boolean {
  return status === 'COMPLETED' || status === 'CANCELLED' || status === 'VOIDED';
}

function isKotVoidable(status: string): boolean {
  return status === 'QUEUED' || status === 'IN_PROGRESS';
}

function isKotCancellable(status: string): boolean {
  return status === 'DRAFT' || status === 'QUEUED' || status === 'IN_PROGRESS' || status === 'READY';
}

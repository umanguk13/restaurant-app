import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { ApiError, normalizeApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { RealtimeEvent } from '../../core/realtime/realtime.types';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { Order, OrderStatus, OrderType, OrdersService, UpdateOrderInput } from './orders.service';
import { Kitchen, KitchenService, KitchenStation, Kot } from '../kitchen/kitchen.service';

type DetailState = 'idle' | 'loading' | 'ready' | 'not-found' | 'forbidden' | 'error';
type OrderActionKind = 'place' | 'confirm' | 'cancel' | 'void' | 'transition';

interface OrderAction {
  label: string;
  toStatus: OrderStatus;
  kind: OrderActionKind;
  domainAction: string;
}

interface DraftItem {
  menuItemId: string;
  name: string;
  quantity: number;
  displayOrder: number;
  notes: string | null;
  modifiers: Array<{ modifierId: string; quantity: number }>;
}

const actionsByStatus: Record<OrderStatus, OrderAction[]> = {
  DRAFT: [
    { label: 'Place order', toStatus: 'PLACED', kind: 'place', domainAction: 'PLACE' },
    { label: 'Cancel order', toStatus: 'CANCELLED', kind: 'cancel', domainAction: 'CANCEL' },
  ],
  PLACED: [
    { label: 'Confirm order', toStatus: 'CONFIRMED', kind: 'confirm', domainAction: 'CONFIRM' },
    { label: 'Cancel order', toStatus: 'CANCELLED', kind: 'cancel', domainAction: 'CANCEL' },
  ],
  CONFIRMED: [
    { label: 'Start preparation', toStatus: 'PREPARING', kind: 'transition', domainAction: 'STATUS' },
    { label: 'Cancel order', toStatus: 'CANCELLED', kind: 'cancel', domainAction: 'CANCEL' },
  ],
  PREPARING: [{ label: 'Mark ready', toStatus: 'READY', kind: 'transition', domainAction: 'STATUS' }],
  READY: [{ label: 'Complete order', toStatus: 'COMPLETED', kind: 'transition', domainAction: 'STATUS' }],
  COMPLETED: [{ label: 'Void completed order', toStatus: 'VOIDED', kind: 'void', domainAction: 'CANCEL' }],
  CANCELLED: [],
  VOIDED: [],
};

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './orders.component.html',
  styleUrl: './orders.component.scss',
})
export class OrdersComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(OrdersService);
  private readonly tenant = inject(TenantContextService);
  private readonly capabilities = inject(CapabilityService);
  private readonly realtime = inject(RealtimeService);
  private detailGeneration = 0;
  private listGeneration = 0;
  private kotSetupGeneration = 0;
  private activeOrderId: string | null = null;
  private unsubscribeOrderChannel: (() => void) | null = null;
  private lastMutationOrderId: string | null = null;
  private kotRequestFingerprint: string | null = null;
  private kotIdempotencyKey: string | null = null;
  private readonly kitchenService = inject(KitchenService);

  readonly orders = signal<Order[]>([]);
  readonly pagination = signal({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  readonly search = signal('');
  readonly statusFilter = signal<OrderStatus | ''>('');
  readonly typeFilter = signal<OrderType | ''>('');
  readonly selectedOrder = signal<Order | null>(null);
  readonly draftItems = signal<DraftItem[]>([]);
  readonly draftNotes = signal('');
  readonly listLoading = signal(false);
  readonly listError = signal<string | null>(null);
  readonly detailState = signal<DetailState>('idle');
  readonly detailError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly pendingAction = signal<string | null>(null);
  readonly pendingSave = signal(false);
  readonly cancelReason = signal('');
  readonly voidConfirmationVisible = signal(false);
  readonly kotState = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  readonly kotError = signal<string | null>(null);
  readonly kotMessage = signal<string | null>(null);
  readonly kotKitchens = signal<Kitchen[]>([]);
  readonly kotStations = signal<KitchenStation[]>([]);
  readonly orderKots = signal<Kot[]>([]);
  readonly selectedKotKitchenId = signal('');
  readonly kotItemStations = signal<Record<string, string>>({});
  readonly kotPending = signal(false);
  readonly canCreateKot = computed(() => this.capabilities.can({
    domain: 'kot',
    action: 'CREATE',
    scope: 'OUTLET',
  }));
  readonly kotEligibleOrder = computed(() => {
    const order = this.selectedOrder();
    return !!order && ['PLACED', 'CONFIRMED', 'PREPARING', 'READY'].includes(order.status) &&
      !!order.outletId && order.outletId === this.tenant.context().outletId &&
      (order.items?.length ?? 0) > 0;
  });
  readonly unassignedKotItems = computed(() => (this.selectedOrder()?.items ?? [])
    .filter((item) => !this.kotItemStations()[item.id]));
  readonly kotAlreadyCreatedForKitchen = computed(() => {
    const kitchenId = this.selectedKotKitchenId();
    return !!kitchenId && this.orderKots().some((kot) => kot.kitchenId === kitchenId);
  });
  readonly detailOrderId = computed(() => this.selectedOrder()?.id ?? null);
  readonly visibleActions = computed(() => {
    const order = this.selectedOrder();
    if (!order) return [];
    const actions = isOrderStatus(order.status) ? actionsByStatus[order.status] : [];
    return actions.filter((action) => {
      const orderCapability = this.capabilities.can({
        domain: 'orders',
        action: action.domainAction,
        scope: this.capabilityScope(),
      });
      if (!orderCapability || action.kind !== 'void' || !this.requiresRefundCreateCapability(order)) {
        return orderCapability;
      }
      return this.capabilities.can({
        domain: 'refunds',
        action: 'CREATE',
        scope: this.capabilityScope(),
      });
    });
  });
  readonly canUpdateOrder = computed(() => this.capabilities.can({
    domain: 'orders',
    action: 'UPDATE',
    scope: this.capabilityScope(),
  }));
  readonly hasCancelAction = computed(() => this.visibleActions().some((action) => action.kind === 'cancel'));

  private requiresRefundCreateCapability(order: Order): boolean {
    return order.financialDisposition?.payments.some((payment) => Number(payment.refundableAmount) > 0) ?? false;
  }

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        this.activeOrderId = params.get('id');
        this.loadDetail();
      });

    this.tenant.contextChanged$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.kotSetupGeneration += 1;
        this.orders.set([]);
        this.selectedOrder.set(null);
        this.draftItems.set([]);
        this.clearKotSetup();
        this.detailState.set('idle');
        this.detailError.set(null);
        this.loadOrders();
        this.loadDetail();
        this.subscribeToCurrentOutlet();
      });

    this.loadOrders();
    this.subscribeToCurrentOutlet();
  }

  applyFilters(): void {
    this.pagination.update((page) => ({ ...page, page: 1 }));
    this.loadOrders();
  }

  changePage(page: number): void {
    const pagination = this.pagination();
    if (page < 1 || page > pagination.totalPages || this.listLoading()) return;
    this.pagination.set({ ...pagination, page });
    this.loadOrders();
  }

  setStatusFilter(value: string): void {
    this.statusFilter.set(isOrderStatus(value) ? value : '');
  }

  setTypeFilter(value: string): void {
    this.typeFilter.set(isOrderType(value) ? value : '');
  }

  openOrder(order: Order): void {
    void this.router.navigate(['/orders', order.id]);
  }

  returnToList(): void {
    void this.router.navigate(['/orders']);
  }

  selectKotKitchen(kitchenId: string): void {
    this.selectedKotKitchenId.set(kitchenId);
    this.kotStations.set([]);
    this.kotItemStations.set({});
    this.kotMessage.set(null);
    const order = this.selectedOrder();
    if (!order || !kitchenId) return;
    const generation = ++this.kotSetupGeneration;
    this.kitchenService.listActiveStations(kitchenId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (stations) => {
          if (generation !== this.kotSetupGeneration) return;
          this.kotStations.set(stations);
          if (stations.length === 1) {
            this.kotItemStations.set(Object.fromEntries(
              (order.items ?? []).map((item) => [item.id, stations[0].id]),
            ));
          }
        },
        error: (error: unknown) => {
          if (generation !== this.kotSetupGeneration) return;
          this.kotError.set(this.errorMessage(error));
          this.kotState.set('error');
        },
      });
  }

  setKotItemStation(orderItemId: string, stationId: string): void {
    this.kotItemStations.update((assignments) => ({ ...assignments, [orderItemId]: stationId }));
    this.kotMessage.set(null);
  }

  createKot(): void {
    const order = this.selectedOrder();
    const kitchenId = this.selectedKotKitchenId();
    if (!order || !this.kotEligibleOrder() || !this.canCreateKot() || !kitchenId ||
        this.kotPending() || this.unassignedKotItems().length > 0 ||
        this.orderKots().some((kot) => kot.kitchenId === kitchenId)) return;

    const input = {
      orderId: order.id,
      kitchenId,
      items: (order.items ?? []).map((item) => ({
        orderItemId: item.id,
        stationId: this.kotItemStations()[item.id],
        specialInstructions: item.notes,
      })),
    };
    const fingerprint = JSON.stringify(input);
    if (fingerprint !== this.kotRequestFingerprint || !this.kotIdempotencyKey) {
      this.kotRequestFingerprint = fingerprint;
      this.kotIdempotencyKey = globalThis.crypto.randomUUID();
    }

    this.kotPending.set(true);
    this.kotError.set(null);
    this.kotMessage.set(null);
    this.kitchenService.createKot(input, this.kotIdempotencyKey)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (kot) => {
          this.orderKots.update((kots) => [...kots.filter((existing) => existing.id !== kot.id), kot]);
          this.kotMessage.set(`KOT ${kot.kotNumber} was queued for the kitchen.`);
          this.kotPending.set(false);
          this.kotRequestFingerprint = null;
          this.kotIdempotencyKey = null;
        },
        error: (error: unknown) => {
          this.kotError.set(this.errorMessage(error));
          this.kotPending.set(false);
        },
      });
  }

  changeItemQuantity(index: number, delta: number): void {
    if (this.pendingSave()) return;
    this.draftItems.update((items) => items
      .map((item, itemIndex) => itemIndex === index
        ? { ...item, quantity: Math.max(0, item.quantity + delta) }
        : item)
      .filter((item) => item.quantity > 0));
  }

  saveDraft(): void {
    const order = this.selectedOrder();
    if (!order || order.status !== 'DRAFT' || !this.canUpdateOrder() || this.pendingSave()) return;
    if (this.draftItems().length === 0) {
      this.actionError.set('A draft order must contain at least one item.');
      return;
    }
    const input: UpdateOrderInput = {
      notes: this.draftNotes(),
      items: this.draftItems().map((item) => ({
        menuItemId: item.menuItemId,
        quantity: item.quantity,
        notes: item.notes,
        displayOrder: item.displayOrder,
        modifiers: item.modifiers,
      })),
    };
    this.pendingSave.set(true);
    this.actionError.set(null);
    this.service.updateOrder(order.id, input)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.lastMutationOrderId = updated.id;
          this.setSelectedOrder(updated);
          this.pendingSave.set(false);
          this.loadOrders();
        },
        error: (error: unknown) => {
          this.actionError.set(this.errorMessage(error));
          this.pendingSave.set(false);
        },
      });
  }

  transition(action: OrderAction): void {
    const order = this.selectedOrder();
    if (!order || this.pendingAction() || !this.visibleActions().some((candidate) => candidate.toStatus === action.toStatus)) return;
    if (action.kind === 'void') {
      this.voidConfirmationVisible.set(true);
      this.actionError.set(null);
      return;
    }
    this.performTransition(action);
  }

  confirmVoid(): void {
    const action = this.visibleActions().find((candidate) => candidate.kind === 'void');
    if (!action || !this.voidConfirmationVisible()) return;
    this.voidConfirmationVisible.set(false);
    this.performTransition(action);
  }

  private performTransition(action: OrderAction): void {
    const order = this.selectedOrder();
    if (!order || this.pendingAction() || !this.visibleActions().some((candidate) => candidate.toStatus === action.toStatus)) return;
    this.pendingAction.set(action.toStatus);
    this.actionError.set(null);
    let request;
    switch (action.kind) {
      case 'place':
        request = this.service.placeOrder(order.id);
        break;
      case 'confirm':
        request = this.service.confirmOrder(order.id);
        break;
      case 'cancel':
      case 'void':
        request = this.service.cancelOrder(order.id, this.cancelReason());
        break;
      case 'transition':
        request = this.service.transitionOrder(order.id, action.toStatus);
        break;
    }
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => {
        this.lastMutationOrderId = updated.id;
        this.setSelectedOrder(updated);
        this.cancelReason.set('');
        this.voidConfirmationVisible.set(false);
        this.pendingAction.set(null);
        this.loadOrders();
      },
      error: (error: unknown) => {
        this.actionError.set(this.errorMessage(error));
        this.pendingAction.set(null);
      },
    });
  }

  statusLabel(status: string): string {
    return status.replaceAll('_', ' ');
  }

  formatError(error: unknown): string {
    return this.errorMessage(error);
  }

  private loadOrders(): void {
    const generation = ++this.listGeneration;
    this.listLoading.set(true);
    this.listError.set(null);
    const filters = {
      page: this.pagination().page,
      pageSize: this.pagination().pageSize,
      search: this.search().trim() || undefined,
      status: this.statusFilter() || undefined,
      orderType: this.typeFilter() || undefined,
    };
    this.service.listOrders(filters)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          if (generation !== this.listGeneration) return;
          this.orders.set(result.data);
          this.pagination.set(result.pagination);
          this.listLoading.set(false);
        },
        error: (error: unknown) => {
          if (generation !== this.listGeneration) return;
          this.orders.set([]);
          this.listError.set(this.errorMessage(error));
          this.listLoading.set(false);
        },
      });
  }

  private loadDetail(): void {
    const generation = ++this.detailGeneration;
    const orderId = this.activeOrderId;
    this.voidConfirmationVisible.set(false);
    this.selectedOrder.set(null);
    this.draftItems.set([]);
    this.clearKotSetup();
    this.detailError.set(null);
    if (!orderId) {
      this.detailState.set('idle');
      return;
    }
    this.detailState.set('loading');
    this.service.getOrder(orderId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (order) => {
          if (generation !== this.detailGeneration || orderId !== this.activeOrderId) return;
          this.setSelectedOrder(order);
          this.detailState.set('ready');
        },
        error: (error: unknown) => {
          if (generation !== this.detailGeneration || orderId !== this.activeOrderId) return;
          const apiError = normalizeApiError(error);
          this.detailState.set(apiError.status === 404 ? 'not-found' : apiError.status === 403 ? 'forbidden' : 'error');
          this.detailError.set(this.errorMessage(apiError));
        },
      });
  }

  private setSelectedOrder(order: Order): void {
    this.selectedOrder.set(order);
    this.draftNotes.set(order.notes ?? '');
    this.draftItems.set((order.items ?? []).flatMap((item) => item.menuItemId ? [{
      menuItemId: item.menuItemId,
      name: item.name,
      quantity: item.quantity,
      displayOrder: item.displayOrder,
      notes: item.notes,
      modifiers: (item.modifiers ?? []).flatMap((modifier) => modifier.modifierId
        ? [{ modifierId: modifier.modifierId, quantity: modifier.quantity }]
        : []),
    }] : []));
    this.detailState.set('ready');
    this.loadKotSetup(order);
  }

  private loadKotSetup(order: Order): void {
    const generation = ++this.kotSetupGeneration;
    this.clearKotSetup(false);
    if (!this.canCreateKot() || !this.kotEligibleOrder() || !order.id) return;

    this.kotState.set('loading');
    forkJoin({
    kitchens: this.kitchenService.listActiveKitchens(),
    kots: this.kitchenService.listKotsForOrder(order.id),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
    next: ({ kitchens, kots }) => {
      if (generation !== this.kotSetupGeneration) return;
      this.kotKitchens.set(kitchens);
      this.orderKots.set(kots);
      this.kotState.set('ready');
      const defaultKitchen = kitchens.find((kitchen) => kitchen.isDefault) ?? kitchens[0];
      if (defaultKitchen) this.selectKotKitchen(defaultKitchen.id);
    },
    error: (error: unknown) => {
      if (generation !== this.kotSetupGeneration) return;
      this.kotState.set('error');
      this.kotError.set(this.errorMessage(error));
    },
    });
  }

  private clearKotSetup(incrementGeneration = true): void {
    if (incrementGeneration) this.kotSetupGeneration += 1;
    this.kotState.set('idle');
    this.kotError.set(null);
    this.kotMessage.set(null);
    this.kotKitchens.set([]);
    this.kotStations.set([]);
    this.orderKots.set([]);
    this.selectedKotKitchenId.set('');
    this.kotItemStations.set({});
    this.kotPending.set(false);
    this.kotRequestFingerprint = null;
    this.kotIdempotencyKey = null;
  }

  private subscribeToCurrentOutlet(): void {
    this.unsubscribeOrderChannel?.();
    this.unsubscribeOrderChannel = null;
    const context = this.tenant.context();
    if (!context.restaurantId) return;
    const channel = context.outletId
      ? `operations.orders.outlet.${context.outletId}`
      : 'operations.orders';
    this.unsubscribeOrderChannel = this.realtime.subscribe(channel, (event) => this.onOrderEvent(event));
  }

  private capabilityScope(): 'OUTLET' | 'RESTAURANT' {
    return this.tenant.context().outletId ? 'OUTLET' : 'RESTAURANT';
  }

  private onOrderEvent(event: RealtimeEvent): void {
    const context = this.tenant.context();
    if (event.restaurantId !== context.restaurantId) return;
    if (context.outletId && event.outletId !== context.outletId) return;
    const orderId = typeof event.payload['orderId'] === 'string' ? event.payload['orderId'] : null;
    if (orderId && orderId === this.lastMutationOrderId) {
      this.lastMutationOrderId = null;
      return;
    }
    this.loadOrders();
    if (orderId && orderId === this.activeOrderId) this.loadDetail();
  }

  private errorMessage(error: unknown): string {
    const apiError = normalizeApiError(error);
    const detail = formatValidationDetails(apiError);
    return detail ? `${apiError.userMessage} ${detail}` : apiError.userMessage;
  }
}

function formatValidationDetails(error: ApiError): string {
  if (error.status !== 400 && error.status !== 422) return '';
  if (typeof error.details !== 'object' || error.details === null) return '';
  return Object.entries(error.details)
    .flatMap(([field, messages]) => Array.isArray(messages) ? messages.map(String) : [])
    .join(' ');
}

function isOrderStatus(value: string): value is OrderStatus {
  return ['DRAFT', 'PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED'].includes(value);
}

function isOrderType(value: string): value is OrderType {
  return ['DINE_IN', 'TAKEAWAY', 'DELIVERY', 'PICKUP', 'ONLINE', 'QR_ORDER'].includes(value);
}

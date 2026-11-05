import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiError, normalizeApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { RealtimeEvent } from '../../core/realtime/realtime.types';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { ApplicationContextService } from '../../core/services/application-context.service';
import { TenantContext, TenantContextService } from '../../core/services/tenant-context.service';
import { CreatePosOrder, Order, OrdersService, PosMenuItem, PosMenuItemOptions, PosModifierGroup } from '../orders/orders.service';

interface CartLine {
  key: string;
  item: PosMenuItem;
  quantity: number;
  variantId: string | null;
  variantName: string | null;
  variantSku: string | null;
  modifierIds: string[];
}

interface PosOrderAttempt {
  context: TenantContext;
  contextKey: string;
  input: CreatePosOrder;
  idempotencyKey: string;
}

@Component({
  selector: 'app-pos',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './pos.component.html',
  styleUrl: './pos.component.scss',
})
export class PosComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly orders = inject(OrdersService);
  private readonly tenant = inject(TenantContextService);
  private readonly applicationContext = inject(ApplicationContextService);
  private readonly capabilities = inject(CapabilityService);
  private readonly realtime = inject(RealtimeService);
  private catalogGeneration = 0;
  private activeContextKey: string | null = null;
  private loadedMenuContextKey: string | null = null;
  private idempotencyKey: string | null = null;
  private activeAttempt: PosOrderAttempt | null = null;
  private submissionSubscription: Subscription | null = null;
  private unsubscribeOrderChannel: (() => void) | null = null;
  private previousRealtimeState = this.realtime.state();
  private menuSubscription: Subscription | null = null;
  private optionsSubscription: Subscription | null = null;
  private readonly optionsCache = new Map<string, PosMenuItemOptions>();

  readonly context = this.tenant.context;
  readonly orderTypes: Array<{ value: CreatePosOrder['orderType']; label: string }> = [
    { value: 'DINE_IN', label: 'Dine in' },
    { value: 'TAKEAWAY', label: 'Takeaway' },
    { value: 'DELIVERY', label: 'Delivery' },
  ];
  readonly selectedOrderType = signal<CreatePosOrder['orderType']>('DINE_IN');
  readonly query = signal('');
  readonly menuItems = signal<PosMenuItem[]>([]);
  readonly cart = signal<CartLine[]>([]);
  readonly loadingMenu = signal(false);
  readonly menuError = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly submissionWarning = signal<string | null>(null);
  readonly orderRefreshError = signal<string | null>(null);
  readonly createdOrder = signal<Order | null>(null);
  readonly pendingAttempt = signal<PosOrderAttempt | null>(null);
  readonly configuringItem = signal<PosMenuItem | null>(null);
  readonly itemOptions = signal<PosMenuItemOptions | null>(null);
  readonly optionsLoading = signal(false);
  readonly optionsError = signal<string | null>(null);
  readonly selectedVariantId = signal<string | null>(null);
  readonly selectedModifierIds = signal<Record<string, string[]>>({});
  readonly configurationError = signal<string | null>(null);
  readonly contextReady = computed(() => this.applicationContext.state() === 'ready' &&
    Boolean(this.context().organizationId && this.context().workspaceId && this.context().restaurantId));
  readonly contextMessage = computed(() => {
    if (this.applicationContext.state() === 'error') {
      return this.applicationContext.error() ?? 'The selected application context could not be authorized.';
    }
    if (!this.contextReady()) return 'Preparing the authorized restaurant and outlet context...';
    return null;
  });
  readonly canReadMenu = computed(() => this.capabilities.can({
    domain: 'menu-items',
    action: 'READ',
    scope: this.context().outletId ? 'OUTLET' : 'RESTAURANT',
  }));
  readonly canReadOrders = computed(() => this.capabilities.can({
    domain: 'orders',
    action: 'READ',
    scope: this.context().outletId ? 'OUTLET' : 'RESTAURANT',
  }));
  readonly canCreateOrders = computed(() => this.capabilities.can({
    domain: 'orders',
    action: 'CREATE',
    scope: this.context().outletId ? 'OUTLET' : 'RESTAURANT',
  }));
  readonly canRetryPendingOrder = computed(() => {
    const attempt = this.pendingAttempt();
    return this.contextReady() && !this.submitting() && this.canCreateOrders() &&
      attempt !== null && attempt.contextKey === this.contextKey();
  });
  readonly outletName = computed(() => {
    const outletId = this.context().outletId;
    return outletId
      ? this.tenant.outlets().find((outlet) => outlet.id === outletId)?.name ?? 'Selected outlet'
      : 'All restaurant outlets';
  });
  readonly visibleItems = computed(() => {
    const query = this.query().trim().toLowerCase();
    return this.menuItems().filter((item) =>
      !query || `${item.name} ${item.sku} ${item.description ?? ''}`.toLowerCase().includes(query));
  });
  readonly itemCount = computed(() => this.cart().reduce((count, line) => count + line.quantity, 0));
  readonly canSubmit = computed(() =>
    this.contextReady() && this.cart().length > 0 && this.canCreateOrders() &&
    !this.submitting() && !this.pendingAttempt());

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.cancelSubmission();
      this.menuSubscription?.unsubscribe();
      this.optionsSubscription?.unsubscribe();
      this.unsubscribeOrderChannel?.();
    });
    effect(() => {
      const contextKey = this.contextKey();
      const ready = this.applicationContext.state() === 'ready';
      const canReadMenu = this.canReadMenu();
      const canReadOrders = this.canReadOrders();
      const realtimeState = this.realtime.state();

      if (contextKey !== this.activeContextKey) this.resetForContext(contextKey);

      if (!ready) {
        this.unsubscribeOrderChannel?.();
        this.unsubscribeOrderChannel = null;
        this.cancelSubmissionForContextChange();
        this.catalogGeneration += 1;
        this.menuSubscription?.unsubscribe();
        this.menuSubscription = null;
        this.loadedMenuContextKey = null;
        this.menuItems.set([]);
        this.cart.set([]);
        this.createdOrder.set(null);
        this.loadingMenu.set(false);
        this.idempotencyKey = null;
        this.previousRealtimeState = realtimeState;
        return;
      }

      if (!this.context().restaurantId || !this.context().workspaceId ||
          !this.context().organizationId) {
        this.loadingMenu.set(false);
        this.menuItems.set([]);
        this.menuError.set('Select an authorized restaurant before opening the POS.');
        this.unsubscribeOrderChannel?.();
        this.unsubscribeOrderChannel = null;
        this.previousRealtimeState = realtimeState;
        return;
      }

      if (!canReadMenu) {
        this.loadedMenuContextKey = null;
        this.loadingMenu.set(false);
        this.menuItems.set([]);
        this.menuError.set("You don't have permission to view menu items in this context.");
      } else if (this.loadedMenuContextKey !== contextKey) {
        this.loadedMenuContextKey = contextKey;
        this.loadMenu();
      }

      this.bindOrderChannel(canReadOrders);
      if (realtimeState === 'CONNECTED' && this.previousRealtimeState !== 'CONNECTED') {
        this.refreshCreatedOrder();
      }
      this.previousRealtimeState = realtimeState;
    });
  }

  loadMenu(): void {
    if (!this.contextReady() || !this.canReadMenu()) return;
    const generation = ++this.catalogGeneration;
    this.menuSubscription?.unsubscribe();
    this.menuSubscription = null;
    this.loadingMenu.set(true);
    this.menuError.set(null);
    this.menuItems.set([]);
    this.menuSubscription = this.orders.listPosMenuItems()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => {
          if (generation !== this.catalogGeneration || !this.contextReady()) return;
          this.menuItems.set(items);
          this.loadingMenu.set(false);
          this.menuSubscription = null;
        },
        error: (error: unknown) => {
          if (generation !== this.catalogGeneration) return;
          this.menuError.set(this.errorMessage(error));
          this.loadingMenu.set(false);
          this.menuSubscription = null;
        },
      });
  }

  addItem(item: PosMenuItem): void {
    if (!this.contextReady() || !this.canReadMenu() || this.submitting() || this.pendingAttempt()) return;
    const cachedOptions = this.optionsCache.get(item.id);
    if (cachedOptions) {
      this.presentItemOptions(item, cachedOptions);
      return;
    }
    this.optionsSubscription?.unsubscribe();
    this.optionsLoading.set(true);
    this.optionsError.set(null);
    this.configurationError.set(null);
    this.optionsSubscription = this.orders.getPosItemOptions(item.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (options) => {
          this.optionsCache.set(item.id, options);
          this.optionsLoading.set(false);
          this.optionsSubscription = null;
          this.presentItemOptions(item, options);
        },
        error: (error: unknown) => {
          this.optionsLoading.set(false);
          this.optionsError.set(this.errorMessage(error));
          this.optionsSubscription = null;
        },
      });
  }

  updateQuantity(lineKey: string, delta: number): void {
    if (this.submitting() || this.pendingAttempt()) return;
    this.resetRetryState();
    this.cart.update((lines) => lines
      .map((line) => line.key === lineKey
        ? { ...line, quantity: Math.max(0, line.quantity + delta) }
        : line)
      .filter((line) => line.quantity > 0));
  }

  removeItem(lineKey: string): void {
    if (this.submitting() || this.pendingAttempt()) return;
    this.resetRetryState();
    this.cart.update((lines) => lines.filter((line) => line.key !== lineKey));
  }

  closeItemConfiguration(): void {
    this.optionsSubscription?.unsubscribe();
    this.optionsSubscription = null;
    this.optionsLoading.set(false);
    this.configuringItem.set(null);
    this.itemOptions.set(null);
    this.configurationError.set(null);
  }

  toggleModifier(group: PosModifierGroup, modifierId: string, checked: boolean): void {
    const current = this.selectedModifierIds()[group.id] ?? [];
    const next = group.selectionType === 'SINGLE'
      ? checked ? [modifierId] : current.filter((id) => id !== modifierId)
      : checked
        ? current.includes(modifierId) ? current : [...current, modifierId]
        : current.filter((id) => id !== modifierId);
    if (next.length > group.maxSelections) {
      this.configurationError.set(`Choose no more than ${group.maxSelections} option(s) for ${group.name}.`);
      return;
    }
    this.configurationError.set(null);
    this.selectedModifierIds.set({ ...this.selectedModifierIds(), [group.id]: next });
  }

  isModifierSelected(groupId: string, modifierId: string): boolean {
    return (this.selectedModifierIds()[groupId] ?? []).includes(modifierId);
  }

  onModifierInput(group: PosModifierGroup, modifierId: string, event: Event): void {
    if (event.target instanceof HTMLInputElement) this.toggleModifier(group, modifierId, event.target.checked);
  }

  getModifierNames(line: CartLine): string[] {
    const groups = this.optionsCache.get(line.item.id)?.modifierGroups ?? [];
    return line.modifierIds.map((id) =>
      groups.flatMap((group) => group.modifiers).find((modifier) => modifier.id === id)?.name ?? id,
    );
  }

  confirmItemConfiguration(): void {
    const item = this.configuringItem();
    const options = this.itemOptions();
    if (!item || !options) return;
    if (options.variants.length && !this.selectedVariantId()) {
      this.configurationError.set('Select a variant before adding this item.');
      return;
    }
    for (const group of options.modifierGroups) {
      const selectedCount = (this.selectedModifierIds()[group.id] ?? []).length;
      const minimum = group.isRequired ? Math.max(1, group.minSelections) : group.minSelections;
      if (selectedCount < minimum || selectedCount > group.maxSelections) {
        this.configurationError.set(`Choose ${minimum === group.maxSelections ? minimum : `${minimum}–${group.maxSelections}`} option(s) for ${group.name}.`);
        return;
      }
    }
    const modifierIds = options.modifierGroups.flatMap((group) => this.selectedModifierIds()[group.id] ?? []);
    const variantId = this.selectedVariantId();
    this.addConfiguredItem(item, options, variantId, modifierIds);
    this.closeItemConfiguration();
  }

  setOrderType(value: string): void {
    if (this.submitting() || this.pendingAttempt()) return;
    const orderType = this.orderTypes.find((type) => type.value === value)?.value;
    if (!orderType) return;
    this.resetRetryState();
    this.selectedOrderType.set(orderType);
  }

  submitOrder(): void {
    if (!this.canSubmit()) return;
    if (!this.idempotencyKey) this.idempotencyKey = createIdempotencyKey();
    this.sendAttempt({
      context: { ...this.context() },
      contextKey: this.contextKey(),
      input: {
        orderType: this.selectedOrderType(),
        items: this.cart().map(({ item, quantity, variantId, modifierIds }) => ({
          menuItemId: item.id,
          quantity,
          ...(variantId ? { variantId } : {}),
          ...(modifierIds.length ? { modifiers: modifierIds.map((modifierId) => ({ modifierId })) } : {}),
        })),
      },
      idempotencyKey: this.idempotencyKey,
    }, false);
  }

  retryPendingOrder(): void {
    const attempt = this.pendingAttempt();
    if (!attempt || !this.canRetryPendingOrder()) return;
    this.sendAttempt(attempt, true);
  }

  clearCart(): void {
    if (this.submitting() || this.pendingAttempt()) return;
    this.cart.set([]);
    this.resetRetryState();
  }

  dismissConfirmation(): void {
    this.createdOrder.set(null);
  }

  private sendAttempt(attempt: PosOrderAttempt, isReconciliation: boolean): void {
    if (!this.contextReady() || !this.canCreateOrders() ||
        attempt.contextKey !== this.contextKey() || !this.contextsEqual(attempt.context, this.context())) {
      this.submitError.set('The authorized context changed. Select the original outlet before retrying this order.');
      return;
    }

    this.activeAttempt = attempt;
    this.submitting.set(true);
    this.submitError.set(null);
    this.submissionWarning.set(null);
    this.createdOrder.set(null);
    this.submissionSubscription = this.orders.createPosOrder(attempt.input, attempt.idempotencyKey)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (order) => this.completeAttempt(attempt, order, isReconciliation),
        error: (error: unknown) => this.failAttempt(attempt, error, isReconciliation),
      });
  }

  private completeAttempt(attempt: PosOrderAttempt, order: Order, isReconciliation: boolean): void {
    if (attempt.contextKey !== this.contextKey()) {
      this.markAttemptUncertain(attempt);
      return;
    }
    if (!orderMatchesContext(order, attempt.context)) {
      this.activeAttempt = null;
      this.submissionSubscription = null;
      this.submitting.set(false);
      this.pendingAttempt.set(attempt);
      this.submitError.set('The server returned an order outside the submitted context. The order was not added to this POS session.');
      return;
    }
    this.createdOrder.set(order);
    this.cart.set([]);
    this.idempotencyKey = null;
    this.pendingAttempt.set(null);
    this.activeAttempt = null;
    this.submissionSubscription = null;
    this.submitting.set(false);
    this.submissionWarning.set(null);
    if (isReconciliation) this.submitError.set(null);
  }

  private failAttempt(attempt: PosOrderAttempt, error: unknown, isReconciliation: boolean): void {
    if (attempt.contextKey !== this.contextKey()) {
      this.markAttemptUncertain(attempt);
      return;
    }
    this.activeAttempt = null;
    this.submissionSubscription = null;
    this.submitting.set(false);
    this.submitError.set(this.errorMessage(error));
    if (isReconciliation) this.pendingAttempt.set(attempt);
  }

  private markAttemptUncertain(attempt: PosOrderAttempt): void {
    this.pendingAttempt.set(attempt);
    this.activeAttempt = null;
    this.submissionSubscription = null;
    this.submitting.set(false);
    this.submissionWarning.set(
      `Order submission was interrupted for outlet ${attempt.context.outletId ?? 'at restaurant scope'}. Switch back to that context and retry to safely reconcile using the same idempotency key.`,
    );
  }

  private resetForContext(contextKey: string): void {
    if (this.activeAttempt && this.activeAttempt.contextKey !== contextKey) {
      this.markAttemptUncertain(this.activeAttempt);
      this.cancelSubmission();
    }
    this.activeContextKey = contextKey;
    this.loadedMenuContextKey = null;
    this.catalogGeneration += 1;
    this.menuSubscription?.unsubscribe();
    this.menuSubscription = null;
    this.optionsSubscription?.unsubscribe();
    this.optionsSubscription = null;
    this.optionsCache.clear();
    this.closeItemConfiguration();
    this.optionsError.set(null);
    this.menuItems.set([]);
    this.cart.set([]);
    this.createdOrder.set(null);
    this.submitError.set(null);
    this.orderRefreshError.set(null);
    this.loadingMenu.set(false);
    this.idempotencyKey = null;
    this.unsubscribeOrderChannel?.();
    this.unsubscribeOrderChannel = null;
    this.boundOrderChannel = null;
  }

  private openItemConfiguration(item: PosMenuItem, options: PosMenuItemOptions): void {
    this.resetRetryState();
    this.configuringItem.set(item);
    this.itemOptions.set(options);
    this.selectedVariantId.set(options.variants.length === 1 ? options.variants[0].id : null);
    this.selectedModifierIds.set({});
    this.configurationError.set(null);
  }

  private presentItemOptions(item: PosMenuItem, options: PosMenuItemOptions): void {
    if (options.variants.length || options.modifierGroups.length) {
      this.openItemConfiguration(item, options);
      return;
    }
    this.addConfiguredItem(item, options, null, []);
  }

  private addConfiguredItem(item: PosMenuItem, options: PosMenuItemOptions, variantId: string | null, modifierIds: string[]): void {
    this.resetRetryState();
    const variantName = options.variants.find((variant) => variant.id === variantId)?.name ?? null;
    const variantSku = options.variants.find((variant) => variant.id === variantId)?.sku ?? null;
    const key = variantId || modifierIds.length
      ? `${item.id}:${variantId ?? '-'}:${[...modifierIds].sort().join(',')}`
      : item.id;
    const lines = this.cart();
    const existing = lines.find((line) => line.key === key);
    this.cart.set(existing
      ? lines.map((line) => line.key === key ? { ...line, quantity: line.quantity + 1 } : line)
      : [...lines, { key, item, quantity: 1, variantId, variantName, variantSku, modifierIds }]);
  }

  private cancelSubmissionForContextChange(): void {
    if (this.submitting() && this.activeAttempt) this.markAttemptUncertain(this.activeAttempt);
    this.cancelSubmission();
  }

  private cancelSubmission(): void {
    this.submissionSubscription?.unsubscribe();
    this.submissionSubscription = null;
    this.activeAttempt = null;
    this.submitting.set(false);
  }

  private bindOrderChannel(canReadOrders: boolean): void {
    const context = this.context();
    const channel = context.outletId
      ? `operations.orders.outlet.${context.outletId}`
      : 'operations.orders';
    if (!canReadOrders || !context.restaurantId) {
      this.unsubscribeOrderChannel?.();
      this.unsubscribeOrderChannel = null;
      return;
    }
    if (this.unsubscribeOrderChannel && this.boundOrderChannel === channel) return;
    this.unsubscribeOrderChannel?.();
    this.boundOrderChannel = channel;
    this.unsubscribeOrderChannel = this.realtime.subscribe(channel, (event) => this.onOrderEvent(event));
  }

  private boundOrderChannel: string | null = null;

  private onOrderEvent(event: RealtimeEvent): void {
    const context = this.context();
    if (!this.contextReady() || event.restaurantId !== context.restaurantId ||
        (context.outletId && event.outletId !== context.outletId) ||
        (event.eventType !== 'ORDER_PLACED' && event.eventType !== 'ORDER_STATUS_CHANGED')) return;
    const orderId = typeof event.payload['orderId'] === 'string' ? event.payload['orderId'] : null;
    if (orderId && orderId === this.createdOrder()?.id) this.refreshCreatedOrder();
  }

  private refreshCreatedOrder(): void {
    const current = this.createdOrder();
    if (!current || !this.contextReady()) return;
    const expectedContext = { ...this.context() };
    const expectedKey = this.contextKey();
    this.orders.getOrder(current.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (order) => {
          if (expectedKey !== this.contextKey() || !orderMatchesContext(order, expectedContext)) return;
          this.createdOrder.set(order);
          this.orderRefreshError.set(null);
        },
        error: (error: unknown) => {
          if (expectedKey === this.contextKey()) this.orderRefreshError.set(this.errorMessage(error));
        },
      });
  }

  private resetRetryState(): void {
    this.idempotencyKey = null;
    this.submitError.set(null);
    this.submissionWarning.set(null);
    this.createdOrder.set(null);
  }

  private contextKey(): string {
    const context = this.context();
    return `${context.organizationId}:${context.workspaceId}:${context.restaurantId}:${context.outletId}`;
  }

  private contextsEqual(left: TenantContext, right: TenantContext): boolean {
    return left.organizationId === right.organizationId &&
      left.workspaceId === right.workspaceId &&
      left.restaurantId === right.restaurantId &&
      left.outletId === right.outletId;
  }

  private errorMessage(error: unknown): string {
    const apiError = normalizeApiError(error);
    const detail = formatValidationDetails(apiError);
    return detail ? `${apiError.userMessage} ${detail}` : apiError.userMessage;
  }
}

function createIdempotencyKey(): string {
  if (!globalThis.crypto?.randomUUID) {
    throw new Error('Secure random generation is required to create an idempotency key.');
  }
  return globalThis.crypto.randomUUID();
}

function orderMatchesContext(order: Order, context: TenantContext): boolean {
  return order.organizationId === context.organizationId &&
    order.workspaceId === context.workspaceId &&
    order.restaurantId === context.restaurantId &&
    (order.outletId ?? null) === (context.outletId ?? null);
}

function formatValidationDetails(error: ApiError): string {
  if (error.status !== 400 && error.status !== 422) return '';
  if (typeof error.details !== 'object' || error.details === null) return '';
  return Object.entries(error.details)
    .flatMap(([field, messages]) => Array.isArray(messages) ? messages.map(String) : [])
    .join(' ');
}

import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, Subject, of } from 'rxjs';
import { ApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { RealtimeEvent } from '../../core/realtime/realtime.types';
import { ApplicationContextService } from '../../core/services/application-context.service';
import { TenantContext, TenantContextService } from '../../core/services/tenant-context.service';
import { CreatePosOrder, Order, OrdersService, PosMenuItem } from '../orders/orders.service';
import { PosComponent } from './pos.component';

describe('PosComponent', () => {
  const menuItems: PosMenuItem[] = [
    {
      id: 'item-1',
      categoryId: 'category-1',
      name: 'House Meal',
      sku: 'MEAL-1',
      description: null,
      itemType: 'FOOD',
      isVegetarian: false,
      isAvailable: true,
      status: 'ACTIVE',
    },
    {
      id: 'item-2',
      categoryId: 'category-1',
      name: 'Soup',
      sku: 'SOUP-1',
      description: null,
      itemType: 'FOOD',
      isVegetarian: true,
      isAvailable: true,
      status: 'ACTIVE',
    },
  ];
  const createdOrder: Order = {
    id: 'order-1',
    organizationId: 'organization-1',
    workspaceId: 'workspace-1',
    restaurantId: 'restaurant-1',
    outletId: 'outlet-1',
    orderNumber: 'POS-001',
    orderType: 'TAKEAWAY',
    status: 'DRAFT',
    customerId: null,
    tableId: null,
    source: 'POS',
    currency: 'USD',
    subtotal: '110.00',
    discountTotal: '0.00',
    taxTotal: '0.00',
    serviceChargeTotal: '0.00',
    roundingAdjustment: '0.00',
    grandTotal: '110.00',
    notes: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    placedAt: null,
    confirmedAt: null,
    completedAt: null,
    cancelledAt: null,
  };
  const contextA: TenantContext = {
    organizationId: 'organization-1',
    workspaceId: 'workspace-1',
    restaurantId: 'restaurant-1',
    outletId: 'outlet-1',
  };
  let fixture: ComponentFixture<PosComponent>;
  let component: PosComponent;
  let orders: jasmine.SpyObj<OrdersService>;
  let createResponses: Subject<Order>[];
  let context: WritableSignal<TenantContext>;
  let contextState: WritableSignal<'idle' | 'loading' | 'ready' | 'error'>;
  let capabilityCheck: jasmine.Spy;
  let orderEventHandler: ((event: RealtimeEvent) => void) | null;
  let unsubscribeOrderChannel: jasmine.Spy;
  let realtimeState: WritableSignal<'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'ERROR'>;

  beforeEach(() => {
    createResponses = [];
    context = signal({ ...contextA });
    contextState = signal<'idle' | 'loading' | 'ready' | 'error'>('ready');
    orderEventHandler = null;
    unsubscribeOrderChannel = jasmine.createSpy('unsubscribeOrderChannel');
    realtimeState = signal('CONNECTED');
    capabilityCheck = jasmine.createSpy('can').and.returnValue(true);
    orders = jasmine.createSpyObj<OrdersService>(
      'OrdersService',
      ['listPosMenuItems', 'getPosItemOptions', 'createPosOrder', 'getOrder'],
    );
    orders.listPosMenuItems.and.returnValue(of(menuItems));
    orders.getPosItemOptions.and.returnValue(of({
      variants: [],
      modifierGroups: [],
      prices: [],
      pricingMode: 'COMMON_WITH_OVERRIDES',
    }));
    orders.createPosOrder.and.callFake((_input: CreatePosOrder, _key: string): Observable<Order> => {
      const response = new Subject<Order>();
      createResponses.push(response);
      return response.asObservable();
    });
    orders.getOrder.and.returnValue(of(createdOrder));
    TestBed.configureTestingModule({
      imports: [PosComponent],
      providers: [
        { provide: OrdersService, useValue: orders },
        {
          provide: TenantContextService,
          useValue: {
            context,
            outlets: signal([]),
            contextChanged$: new Subject<TenantContext>(),
          },
        },
        {
          provide: ApplicationContextService,
          useValue: { state: contextState, error: signal<string | null>(null) },
        },
        {
          provide: CapabilityService,
          useValue: { can: capabilityCheck },
        },
        {
          provide: RealtimeService,
          useValue: {
            state: realtimeState,
            subscribe: (_channel: string, handler: (event: RealtimeEvent) => void) => {
              orderEventHandler = handler;
              return unsubscribeOrderChannel;
            },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(PosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads authorized outlet menu items and gates reads and creation by current scope capabilities', () => {
    expect(orders.listPosMenuItems).toHaveBeenCalledTimes(1);
    expect(component.menuItems()).toEqual(menuItems);
    expect(capabilityCheck).toHaveBeenCalledWith({
      domain: 'menu-items',
      action: 'READ',
      scope: 'OUTLET',
    });
    expect(component.canCreateOrders()).toBeTrue();

    capabilityCheck.and.returnValue(false);
    context.update((value) => ({ ...value, outletId: null }));
    fixture.detectChanges();

    expect(component.canCreateOrders()).toBeFalse();
    expect(component.canSubmit()).toBeFalse();
    expect(capabilityCheck).toHaveBeenCalledWith({
      domain: 'orders',
      action: 'CREATE',
      scope: 'RESTAURANT',
    });
  });

  it('supports add, increment, decrement, remove, and clear cart operations', () => {
    component.addItem(menuItems[0]);
    component.addItem(menuItems[0]);
    component.addItem(menuItems[1]);
    expect(component.itemCount()).toBe(3);
    expect(component.cart().map(({ quantity }) => quantity)).toEqual([2, 1]);

    component.updateQuantity('item-1', -1);
    component.removeItem('item-2');
    expect(component.itemCount()).toBe(1);
    expect(component.cart()[0].quantity).toBe(1);

    component.clearCart();
    expect(component.cart()).toEqual([]);
    expect(component.canSubmit()).toBeFalse();
  });

  it('requires and submits the selected variant and modifier choices', () => {
    const options = {
      variants: [
        { id: 'variant-1', menuItemId: 'item-1', name: 'Large', sku: 'MEAL-L', status: 'ACTIVE', displayOrder: 0 },
        { id: 'variant-2', menuItemId: 'item-1', name: 'Small', sku: 'MEAL-S', status: 'ACTIVE', displayOrder: 1 },
      ],
      modifierGroups: [{
        id: 'group-1',
        name: 'Extras',
        selectionType: 'SINGLE' as const,
        minSelections: 1,
        maxSelections: 1,
        isRequired: true,
        modifiers: [{ id: 'modifier-1', modifierGroupId: 'group-1', name: 'Cheese', priceAdjustment: '2.00', status: 'ACTIVE' }],
      }],
      prices: [],
      pricingMode: 'COMMON_WITH_OVERRIDES' as const,
    };
    orders.getPosItemOptions.and.returnValue(of(options));

    component.addItem(menuItems[0]);
    component.confirmItemConfiguration();
    expect(component.configurationError()).toContain('Select a variant');

    component.selectedVariantId.set('variant-1');
    component.toggleModifier(options.modifierGroups[0], 'modifier-1', true);
    component.confirmItemConfiguration();
    component.submitOrder();

    expect(orders.createPosOrder).toHaveBeenCalledWith({
      orderType: 'DINE_IN',
      items: [{
        menuItemId: 'item-1',
        quantity: 1,
        variantId: 'variant-1',
        modifiers: [{ modifierId: 'modifier-1' }],
      }],
    }, jasmine.any(String));
  });

  it('does not load or submit while the canonical application context is not ready', () => {
    contextState.set('loading');
    fixture.detectChanges();
    expect(component.contextReady()).toBeFalse();
    expect(component.canSubmit()).toBeFalse();
    expect(component.menuItems()).toEqual([]);

    component.addItem(menuItems[0]);
    component.submitOrder();
    expect(component.cart()).toEqual([]);
    expect(orders.createPosOrder).not.toHaveBeenCalled();
  });

  it('prevents duplicate submission and clears the cart only after confirmed creation', () => {
    component.addItem(menuItems[0]);
    component.addItem(menuItems[0]);
    component.setOrderType('TAKEAWAY');
    component.submitOrder();
    component.submitOrder();

    expect(orders.createPosOrder).toHaveBeenCalledTimes(1);
    expect(orders.createPosOrder).toHaveBeenCalledWith({
      orderType: 'TAKEAWAY',
      items: [{ menuItemId: 'item-1', quantity: 2 }],
    }, jasmine.any(String));
    expect(component.submitting()).toBeTrue();
    expect(component.cart().length).toBe(1);

    createResponses[0].next(createdOrder);
    createResponses[0].complete();
    expect(component.createdOrder()).toEqual(createdOrder);
    expect(component.itemCount()).toBe(0);
    expect(component.submitting()).toBeFalse();
  });

  it('retains cart and the same idempotency key after a failed create, then clears on success', () => {
    component.addItem(menuItems[0]);
    component.setOrderType('TAKEAWAY');
    component.submitOrder();
    const firstKey = orders.createPosOrder.calls.mostRecent().args[1];
    createResponses[0].error(new ApiError(503, 'DATABASE_ERROR', 'Backend unavailable'));

    expect(component.submitError()).toBeTruthy();
    expect(component.itemCount()).toBe(1);
    expect(component.submitting()).toBeFalse();

    component.submitOrder();
    expect(orders.createPosOrder.calls.mostRecent().args[1]).toBe(firstKey);
    createResponses[1].next(createdOrder);
    createResponses[1].complete();

    expect(component.createdOrder()).toEqual(createdOrder);
    expect(component.itemCount()).toBe(0);
    expect(component.submitting()).toBeFalse();
  });

  it('cancels a pending request on context change and reconciles with the same key in the original context', () => {
    component.addItem(menuItems[0]);
    component.submitOrder();
    const attempt = orders.createPosOrder.calls.mostRecent().args;

    contextState.set('loading');
    context.set({ ...contextA, outletId: 'outlet-2' });
    fixture.detectChanges();
    expect(component.cart()).toEqual([]);
    expect(component.submitting()).toBeFalse();
    expect(component.pendingAttempt()).toBeTruthy();

    createResponses[0].next(createdOrder);
    createResponses[0].complete();
    expect(component.createdOrder()).toBeNull();

    context.set({ ...contextA });
    contextState.set('ready');
    fixture.detectChanges();
    expect(component.canRetryPendingOrder()).toBeTrue();
    component.retryPendingOrder();
    expect(orders.createPosOrder.calls.mostRecent().args).toEqual(attempt);

    createResponses[1].next(createdOrder);
    createResponses[1].complete();
    expect(component.createdOrder()).toEqual(createdOrder);
    expect(component.pendingAttempt()).toBeNull();
  });

  it('rejects a success response whose persisted tenant context differs from the submitted context', () => {
    component.addItem(menuItems[0]);
    component.submitOrder();
    createResponses[0].next({ ...createdOrder, outletId: 'outlet-2' });
    createResponses[0].complete();

    expect(component.createdOrder()).toBeNull();
    expect(component.itemCount()).toBe(1);
    expect(component.pendingAttempt()).toBeTruthy();
    expect(component.submitError()).toContain('outside the submitted context');
  });

  it('refreshes the displayed order only for matching outlet-scoped realtime status events', () => {
    component.addItem(menuItems[0]);
    component.submitOrder();
    createResponses[0].next(createdOrder);
    createResponses[0].complete();
    const updatedOrder = { ...createdOrder, status: 'PREPARING' };
    orders.getOrder.and.returnValue(of(updatedOrder));

    expect(orderEventHandler).toBeTruthy();
    orderEventHandler?.({
      type: 'event',
      version: 1,
      eventId: 'event-1',
      eventType: 'ORDER_STATUS_CHANGED',
      occurredAt: '2026-01-01T00:01:00.000Z',
      correlationId: 'correlation-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-2',
      payload: { orderId: 'order-1', status: 'PREPARING' },
    });
    expect(orders.getOrder).not.toHaveBeenCalled();

    orderEventHandler?.({
      type: 'event',
      version: 1,
      eventId: 'event-2',
      eventType: 'ORDER_STATUS_CHANGED',
      occurredAt: '2026-01-01T00:01:00.000Z',
      correlationId: 'correlation-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      payload: { orderId: 'order-1', status: 'PREPARING' },
    });
    expect(orders.getOrder).toHaveBeenCalledWith('order-1');
    expect(component.createdOrder()?.status).toBe('PREPARING');
  });

  it('unsubscribes the order channel when the POS component is destroyed', () => {
    fixture.destroy();
    expect(unsubscribeOrderChannel).toHaveBeenCalled();
  });
});

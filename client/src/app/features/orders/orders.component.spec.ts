import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EMPTY, Subject, of } from 'rxjs';
import { CapabilityService } from '../../core/auth/capability.service';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { TenantContext, TenantContextService } from '../../core/services/tenant-context.service';
import { KitchenService } from '../kitchen/kitchen.service';
import { OrdersService } from './orders.service';
import { OrdersComponent } from './orders.component';

describe('OrdersComponent capability scopes', () => {
  const context = signal<TenantContext>({
    organizationId: 'organization-1',
    workspaceId: 'workspace-1',
    restaurantId: 'restaurant-1',
    outletId: 'outlet-1',
  });
  let capabilities: jasmine.SpyObj<CapabilityService>;
  let orders: jasmine.SpyObj<OrdersService>;
  let fixture: ComponentFixture<OrdersComponent>;
  let contextChanged: Subject<TenantContext>;

  beforeEach(() => {
    contextChanged = new Subject<TenantContext>();
    context.set({
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
    });
    capabilities = jasmine.createSpyObj<CapabilityService>('CapabilityService', ['can']);
    capabilities.can.and.returnValue(true);
    orders = jasmine.createSpyObj<OrdersService>('OrdersService', ['listOrders', 'cancelOrder']);
    orders.listOrders.and.returnValue(of({
      data: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
    }));
    orders.cancelOrder.and.returnValue(EMPTY);
    const realtime = jasmine.createSpyObj<RealtimeService>('RealtimeService', ['subscribe']);
    realtime.subscribe.and.returnValue(() => undefined);
    const kitchen = jasmine.createSpyObj<KitchenService>('KitchenService', [
      'listActiveKitchens',
      'listKotsForOrder',
      'listActiveStations',
      'createKot',
    ]);

    TestBed.configureTestingModule({
      imports: [OrdersComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({})) } },
        { provide: OrdersService, useValue: orders },
        { provide: KitchenService, useValue: kitchen },
        { provide: TenantContextService, useValue: { context, contextChanged$: contextChanged } },
        { provide: CapabilityService, useValue: capabilities },
        { provide: RealtimeService, useValue: realtime },
      ],
    });
    fixture = TestBed.createComponent(OrdersComponent);
    fixture.detectChanges();
  });

  it('checks order actions and updates at the selected outlet scope', () => {
    fixture.componentInstance.selectedOrder.set({
      id: 'order-1',
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      orderNumber: 'POS-001',
      orderType: 'DINE_IN',
      status: 'DRAFT',
      customerId: null,
      tableId: null,
      source: 'POS',
      currency: 'USD',
      subtotal: '12.50',
      discountTotal: '0.00',
      taxTotal: '0.00',
      serviceChargeTotal: '0.00',
      roundingAdjustment: '0.00',
      grandTotal: '12.50',
      notes: null,
      createdAt: '',
      updatedAt: '',
      placedAt: null,
      confirmedAt: null,
      completedAt: null,
      cancelledAt: null,
    });

    expect(fixture.componentInstance.visibleActions().map((action) => action.toStatus))
      .toEqual(['PLACED', 'CANCELLED']);
    expect(fixture.componentInstance.canUpdateOrder()).toBeTrue();
    expect(capabilities.can).toHaveBeenCalledWith({
      domain: 'orders',
      action: 'PLACE',
      scope: 'OUTLET',
    });
    expect(capabilities.can).toHaveBeenCalledWith({
      domain: 'orders',
      action: 'UPDATE',
      scope: 'OUTLET',
    });
  });

  it('reloads orders after the selected outlet context changes', () => {
    orders.listOrders.calls.reset();
    const updatedContext = { ...context(), outletId: 'outlet-2' };
    context.set(updatedContext);
    contextChanged.next(updatedContext);

    expect(orders.listOrders).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.orders()).toEqual([]);
  });

  it('checks order actions at restaurant scope only when no outlet is selected', () => {
    context.update((current) => ({ ...current, outletId: null }));
    fixture.componentInstance.selectedOrder.set({
      id: 'order-1',
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: null,
      orderNumber: 'POS-001',
      orderType: 'DINE_IN',
      status: 'DRAFT',
      customerId: null,
      tableId: null,
      source: 'POS',
      currency: 'USD',
      subtotal: '12.50',
      discountTotal: '0.00',
      taxTotal: '0.00',
      serviceChargeTotal: '0.00',
      roundingAdjustment: '0.00',
      grandTotal: '12.50',
      notes: null,
      createdAt: '',
      updatedAt: '',
      placedAt: null,
      confirmedAt: null,
      completedAt: null,
      cancelledAt: null,
    });

    expect(fixture.componentInstance.visibleActions().length).toBeGreaterThan(0);
    expect(capabilities.can).toHaveBeenCalledWith({
      domain: 'orders',
      action: 'PLACE',
      scope: 'RESTAURANT',
    });
  });

  it('requires explicit confirmation to void a completed order using the scoped cancel capability', () => {
    const completedOrder = {
      id: 'order-1',
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      orderNumber: 'POS-001',
      orderType: 'DINE_IN' as const,
      status: 'COMPLETED' as const,
      customerId: null,
      tableId: null,
      source: 'POS' as const,
      currency: 'USD',
      subtotal: '12.50',
      discountTotal: '0.00',
      taxTotal: '0.00',
      serviceChargeTotal: '0.00',
      roundingAdjustment: '0.00',
      grandTotal: '12.50',
      notes: null,
      createdAt: '',
      updatedAt: '',
      placedAt: null,
      confirmedAt: null,
      completedAt: '',
      cancelledAt: null,
    };
    fixture.componentInstance.selectedOrder.set(completedOrder);

    expect(fixture.componentInstance.visibleActions().map((action) => action.toStatus)).toEqual(['VOIDED']);
    expect(capabilities.can).toHaveBeenCalledWith({
      domain: 'orders',
      action: 'CANCEL',
      scope: 'OUTLET',
    });

    fixture.componentInstance.transition(fixture.componentInstance.visibleActions()[0]);
    expect(fixture.componentInstance.voidConfirmationVisible()).toBeTrue();
    expect(orders.cancelOrder).not.toHaveBeenCalled();

    orders.cancelOrder.and.returnValue(of({ ...completedOrder, status: 'VOIDED' }));
    fixture.componentInstance.confirmVoid();
    expect(orders.cancelOrder).toHaveBeenCalledWith('order-1', '');
    expect(fixture.componentInstance.voidConfirmationVisible()).toBeFalse();
    expect(fixture.componentInstance.selectedOrder()?.status).toBe('VOIDED');
  });

  it('hides the completed-order void action when orders.CANCEL is unavailable', () => {
    capabilities.can.and.callFake((request) => request.action !== 'CANCEL');
    fixture.componentInstance.selectedOrder.set({
      id: 'order-1',
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      orderNumber: 'POS-001',
      orderType: 'DINE_IN',
      status: 'COMPLETED',
      customerId: null,
      tableId: null,
      source: 'POS',
      currency: 'USD',
      subtotal: '12.50',
      discountTotal: '0.00',
      taxTotal: '0.00',
      serviceChargeTotal: '0.00',
      roundingAdjustment: '0.00',
      grandTotal: '12.50',
      notes: null,
      createdAt: '',
      updatedAt: '',
      placedAt: null,
      confirmedAt: null,
      completedAt: '',
      cancelledAt: null,
    });

    expect(fixture.componentInstance.visibleActions()).toEqual([]);
  });

  it('does not require refund creation permission when no new refund is due', () => {
    capabilities.can.and.callFake((request) => request.domain !== 'refunds');
    fixture.componentInstance.selectedOrder.set({
      id: 'order-1',
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      orderNumber: 'POS-001',
      orderType: 'DINE_IN',
      status: 'COMPLETED',
      customerId: null,
      tableId: null,
      source: 'POS',
      currency: 'USD',
      subtotal: '12.50',
      discountTotal: '0.00',
      taxTotal: '0.00',
      serviceChargeTotal: '0.00',
      roundingAdjustment: '0.00',
      grandTotal: '12.50',
      notes: null,
      createdAt: '',
      updatedAt: '',
      placedAt: null,
      confirmedAt: null,
      completedAt: '',
      cancelledAt: null,
      financialDisposition: {
        mode: 'MANUAL',
        payments: [{
          id: 'payment-1',
          paymentNumber: 'PAY-001',
          status: 'CAPTURED',
          paymentMethod: 'CARD',
          currency: 'USD',
          totalAmount: '12.50',
          refundableAmount: '0.00',
          pendingRefundAmount: '12.50',
          processedRefundAmount: '0.00',
          refunds: [],
        }],
        totals: {
          capturedAmount: '12.50',
          pendingRefundAmount: '12.50',
          processedRefundAmount: '0.00',
          refundableAmount: '0.00',
        },
      },
    });

    expect(fixture.componentInstance.visibleActions().map((action) => action.toStatus)).toEqual(['VOIDED']);
    expect(capabilities.can).not.toHaveBeenCalledWith(jasmine.objectContaining({ domain: 'refunds' }));
  });
});

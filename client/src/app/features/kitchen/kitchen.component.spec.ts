import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { ApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { ApplicationContextService } from '../../core/services/application-context.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { KitchenService, Kot, KotItem } from './kitchen.service';
import { KitchenComponent } from './kitchen.component';

describe('KitchenComponent', () => {
  let fixture: ComponentFixture<KitchenComponent>;
  let component: KitchenComponent;
  let service: jasmine.SpyObj<KitchenService>;
  let contextState: ReturnType<typeof signal<'idle' | 'loading' | 'ready' | 'error'>>;
  let outletContext: ReturnType<typeof signal<{
    organizationId: string;
    workspaceId: string;
    restaurantId: string;
    outletId: string | null;
  }>>;
  let contextChanged: Subject<void>;
  let realtimeState: ReturnType<typeof signal<'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'ERROR'>>;
  let realtimeUnsubscribe: jasmine.Spy;
  let capabilityAllowed: (domain: string, action: string) => boolean;
  let capabilityRefresh: jasmine.Spy;
  let capabilityLoading: ReturnType<typeof signal<boolean>>;

  const item: KotItem = {
    id: 'item-1',
    kotId: 'kot-1',
    orderItemId: 'order-item-1',
    stationId: 'station-1',
    itemNameSnapshot: 'Noodle bowl',
    quantity: 2,
    modifierSnapshot: [],
    specialInstructions: 'No sesame',
    status: 'QUEUED',
    priority: 'NORMAL',
  };

  const ticket: Kot = {
    id: 'kot-1',
    outletId: 'outlet-1',
    orderId: 'order-1',
    kitchenId: 'kitchen-1',
    kotNumber: 'KOT-1',
    status: 'QUEUED',
    priority: 'NORMAL',
    orderType: 'DINE_IN',
    source: 'POS',
    tableReference: 'Table 4',
    customerName: null,
    notes: 'Serve hot',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    items: [item],
  };

  beforeEach(() => {
    contextState = signal('loading');
    outletContext = signal({
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
    });
    contextChanged = new Subject<void>();
    realtimeState = signal('DISCONNECTED');
    realtimeUnsubscribe = jasmine.createSpy('realtime unsubscribe');
    capabilityAllowed = () => true;
    capabilityRefresh = jasmine.createSpy('loadForCurrentContext').and.returnValue(of(true));
    capabilityLoading = signal(false);

    service = jasmine.createSpyObj<KitchenService>('KitchenService', [
      'listKots',
      'getKot',
      'listActiveKitchens',
      'listActiveStations',
      'transitionItem',
      'transitionKot',
      'voidKot',
    ]);
    service.listKots.and.returnValue(of([ticket]));
    service.getKot.and.returnValue(of(ticket));
    service.listActiveKitchens.and.returnValue(of([{
      id: 'kitchen-1',
      outletId: 'outlet-1',
      name: 'Main kitchen',
      status: 'ACTIVE',
      isDefault: true,
    }]));
    service.listActiveStations.and.returnValue(of([{
      id: 'station-1',
      kitchenId: 'kitchen-1',
      name: 'Hot line',
      stationType: 'HOT',
      status: 'ACTIVE',
      displayOrder: 0,
    }]));
    service.transitionItem.and.returnValue(of({ ...item, status: 'IN_PROGRESS' }));
    service.voidKot.and.returnValue(of({ ...ticket, status: 'VOIDED' }));

    TestBed.configureTestingModule({
      imports: [KitchenComponent],
      providers: [
        { provide: KitchenService, useValue: service },
        {
          provide: TenantContextService,
          useValue: { context: outletContext, contextChanged$: contextChanged },
        },
        {
          provide: ApplicationContextService,
          useValue: { state: contextState, error: signal(null) },
        },
        {
          provide: CapabilityService,
          useValue: {
            loading: capabilityLoading,
            hasError: signal(false),
            loadForCurrentContext: capabilityRefresh,
            can: jasmine.createSpy('can').and.callFake(({ domain, action }: { domain: string; action: string }) =>
              capabilityAllowed(domain, action),
            ),
          },
        },
        {
          provide: RealtimeService,
          useValue: {
            state: realtimeState,
            subscribe: jasmine.createSpy('subscribe').and.returnValue(realtimeUnsubscribe),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(KitchenComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('waits for authorized context before loading and renders known and unknown backend statuses safely', () => {
    expect(component.queueState()).toBe('idle');
    expect(service.listKots).not.toHaveBeenCalled();

    contextState.set('ready');
    fixture.detectChanges();

    expect(service.listKots).toHaveBeenCalledOnceWith(undefined);
    expect(component.groupFor('QUEUED').length).toBe(1);
    expect(component.statusLabel('FUTURE_KITCHEN_STATE')).toBe('FUTURE KITCHEN STATE');
    expect(component.columns()).toContain('QUEUED');
    expect(component.summary().queued).toBe(1);
  });

  it('fails closed for read-only authorization and does not load tickets', () => {
    capabilityAllowed = (domain, action) => !(domain === 'kot' && action === 'READ');
    contextState.set('ready');
    fixture.detectChanges();

    expect(component.queueState()).toBe('forbidden');
    expect(component.tickets()).toEqual([]);
    expect(service.listKots).not.toHaveBeenCalled();
  });

  it('refreshes expired capabilities before denying a queue refresh', () => {
    contextState.set('ready');
    fixture.detectChanges();
    capabilityAllowed = () => false;
    capabilityRefresh.and.callFake(() => {
      capabilityAllowed = () => true;
      capabilityLoading.set(true);
      return of(true);
    });

    component.changeStationFilter('station-1');
    fixture.detectChanges();

    expect(capabilityRefresh).toHaveBeenCalled();
    expect(component.stationFilter()).toBe('station-1');
    capabilityLoading.set(false);
    fixture.detectChanges();
    expect(service.listKots).toHaveBeenCalledWith('station-1');
  });

  it('renders an empty state and supports a manual queue refresh', () => {
    service.listKots.and.returnValue(of([]));
    contextState.set('ready');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No KOTs are available in this outlet.');

    const callsBeforeRefresh = service.listKots.calls.count();
    component.refresh();
    expect(service.listKots.calls.count()).toBe(callsBeforeRefresh + 1);
  });

  it('displays queue read errors and clears stale tickets', () => {
    contextState.set('ready');
    fixture.detectChanges();
    service.listKots.and.returnValue(throwError(() => new ApiError(503, 'SERVICE_UNAVAILABLE', 'Kitchen queue unavailable')));

    component.refresh();
    fixture.detectChanges();

    expect(component.queueState()).toBe('error');
    expect(component.tickets()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('Something went wrong. Please try again.');
  });

  it('updates the ticket from the authoritative response after a supported item transition', () => {
    contextState.set('ready');
    fixture.detectChanges();
    service.getKot.and.returnValue(of({
      ...ticket,
      status: 'IN_PROGRESS',
      items: [{ ...item, status: 'IN_PROGRESS' }],
    }));

    component.transitionItem(item, 'IN_PROGRESS');

    expect(service.transitionItem).toHaveBeenCalledOnceWith('item-1', 'IN_PROGRESS');
    expect(component.tickets()[0].status).toBe('IN_PROGRESS');
    expect(component.tickets()[0].items?.[0].status).toBe('IN_PROGRESS');
    expect(component.pendingItemId()).toBeNull();
  });

  it('reloads authoritative KOT state and reports a conflict without retrying the transition', () => {
    contextState.set('ready');
    fixture.detectChanges();
    service.transitionItem.and.returnValue(throwError(() => new ApiError(409, 'RESOURCE_CONFLICT', 'Conflicting transition')));
    const authoritative = { ...ticket, status: 'IN_PROGRESS', items: [{ ...item, status: 'IN_PROGRESS' }] };
    service.listKots.and.returnValue(of([authoritative]));
    service.getKot.and.returnValue(of(authoritative));
    const callsBeforeAction = service.listKots.calls.count();

    component.transitionItem(item, 'IN_PROGRESS');

    expect(service.transitionItem).toHaveBeenCalledTimes(1);
    expect(service.listKots.calls.count()).toBe(callsBeforeAction + 1);
    expect(component.tickets()[0].items?.[0].status).toBe('IN_PROGRESS');
    expect(component.actionError()).toContain('changed in another session');
  });

  it('clears outlet data and pending actions immediately when context changes', () => {
    contextState.set('ready');
    fixture.detectChanges();
    component.transitionItem(item, 'CANCELLED');
    expect(component.confirmingItemAction()).not.toBeNull();

    outletContext.set({ ...outletContext(), outletId: 'outlet-2' });
    contextChanged.next();

    expect(component.tickets()).toEqual([]);
    expect(component.stations()).toEqual([]);
    expect(component.confirmingItemAction()).toBeNull();
    expect(component.pendingItemId()).toBeNull();
    expect(realtimeUnsubscribe).toHaveBeenCalled();
  });

  it('uses the existing server-side station filter and filters displayed items to that station', () => {
    contextState.set('ready');
    fixture.detectChanges();
    service.listKots.calls.reset();

    component.changeStationFilter('station-1');

    expect(service.listKots).toHaveBeenCalledOnceWith('station-1');
    expect(component.visibleItems(ticket).map((current) => current.stationId)).toEqual(['station-1']);
  });

  it('requires confirmation for item cancellation and uses the backend-supported item transition', () => {
    contextState.set('ready');
    fixture.detectChanges();

    component.transitionItem(item, 'CANCELLED');
    expect(service.transitionItem).not.toHaveBeenCalled();
    expect(component.confirmingItemAction()).toEqual({ itemId: item.id, status: 'CANCELLED' });

    component.confirmItemTransition(item);
    expect(service.transitionItem).toHaveBeenCalledOnceWith(item.id, 'CANCELLED');
  });

  it('hides unsupported item transitions and fails closed without transition capability', () => {
    capabilityAllowed = (domain, action) => !(domain === 'kot-items' && action === 'TRANSITION');
    contextState.set('ready');
    fixture.detectChanges();

    expect(component.itemActions('FUTURE_STATE')).toEqual([]);
    component.transitionItem(item, 'IN_PROGRESS');

    expect(component.canTransition()).toBeFalse();
    expect(service.transitionItem).not.toHaveBeenCalled();
  });

  it('cancels a whole KOT using the existing transition contract when authorized', () => {
    contextState.set('ready');
    fixture.detectChanges();
    service.transitionKot.and.returnValue(of({ ...ticket, status: 'CANCELLED' }));
    service.getKot.and.returnValue(of({ ...ticket, status: 'CANCELLED' }));

    component.beginCancelKot(ticket);
    expect(component.cancellingKotId()).toBe(ticket.id);
    component.cancelKot(ticket);

    expect(service.transitionKot).toHaveBeenCalledOnceWith('kot-1', 'CANCELLED', jasmine.any(String));
    expect(component.tickets()[0].status).toBe('CANCELLED');
    expect(component.cancellingKotId()).toBeNull();
  });

  it('does not offer whole-KOT cancellation without its outlet transition capability', () => {
    capabilityAllowed = (domain, action) => !(domain === 'kot' && action === 'TRANSITION');
    contextState.set('ready');
    fixture.detectChanges();

    expect(component.canCancelKot(ticket)).toBeFalse();
    component.beginCancelKot(ticket);
    expect(component.cancellingKotId()).toBeNull();
    expect(service.transitionKot).not.toHaveBeenCalled();
  });

  it('requires a reason and uses the existing KOT void endpoint when authorized', () => {
    contextState.set('ready');
    fixture.detectChanges();
    service.getKot.and.returnValue(of({ ...ticket, status: 'VOIDED', updatedAt: '2026-01-01T10:05:00.000Z' }));
    component.beginVoidKot(ticket);
    component.voidKot(ticket);
    expect(service.voidKot).not.toHaveBeenCalled();

    component.voidReason.set('Duplicate ticket');
    component.voidKot(ticket);

    expect(service.voidKot).toHaveBeenCalledOnceWith('kot-1', 'Duplicate ticket', jasmine.any(String));
    expect(component.tickets()[0].status).toBe('VOIDED');
  });

  it('refreshes the authoritative queue after a realtime reconnect', () => {
    contextState.set('ready');
    fixture.detectChanges();
    const callsBeforeReconnect = service.listKots.calls.count();

    realtimeState.set('CONNECTED');
    fixture.detectChanges();
    realtimeState.set('RECONNECTING');
    fixture.detectChanges();
    realtimeState.set('CONNECTED');
    fixture.detectChanges();

    expect(service.listKots.calls.count()).toBe(callsBeforeReconnect + 1);
  });

  it('clears outlet data when the application context returns to idle', () => {
    contextState.set('ready');
    fixture.detectChanges();
    expect(component.tickets()).toHaveSize(1);

    contextState.set('idle');
    fixture.detectChanges();

    expect(component.tickets()).toEqual([]);
    expect(component.stations()).toEqual([]);
    expect(component.queueState()).toBe('context');
  });
});

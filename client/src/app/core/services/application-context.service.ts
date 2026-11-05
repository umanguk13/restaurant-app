import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, switchMap, tap } from 'rxjs';
import { CapabilityService } from '../auth/capability.service';
import { RealtimeService } from '../realtime/realtime.service';
import { AuthService } from './auth.service';
import { TenantContextOptionsService } from './tenant-context-options.service';
import { TenantContextService } from './tenant-context.service';

export type ApplicationContextState = 'idle' | 'loading' | 'ready' | 'error';
export type ApplicationContextFailure = 'options' | 'capabilities' | 'authorization' | null;

@Injectable({ providedIn: 'root' })
export class ApplicationContextService {
  private readonly auth = inject(AuthService);
  private readonly tenant = inject(TenantContextService);
  private readonly options = inject(TenantContextOptionsService);
  private readonly capabilities = inject(CapabilityService);
  private readonly realtime = inject(RealtimeService);
  private readonly stateSignal = signal<ApplicationContextState>('idle');
  private readonly errorSignal = signal<string | null>(null);
  private readonly failureKindSignal = signal<ApplicationContextFailure>(null);
  private initialization$: Observable<boolean> | null = null;
  private sessionGeneration = 0;
  private transitionGeneration = 0;
  readonly state = this.stateSignal.asReadonly();
  readonly error = this.errorSignal.asReadonly();
  readonly failureKind = this.failureKindSignal.asReadonly();

  constructor() {
    this.auth.sessionChanges$.subscribe(() => {
      this.sessionGeneration += 1;
      this.transitionGeneration += 1;
      this.initialization$ = null;
      this.stateSignal.set('idle');
      this.errorSignal.set(null);
      this.failureKindSignal.set(null);
      this.realtime.disconnect();
    });
  }

  initialize(): Observable<boolean> {
    if (this.stateSignal() === 'ready') return of(true);
    if (this.initialization$) return this.initialization$;
    const generation = this.sessionGeneration;
    const transition = ++this.transitionGeneration;
    this.realtime.disconnect();
    this.stateSignal.set('loading');
    this.errorSignal.set(null);
    this.failureKindSignal.set(null);
    this.initialization$ = this.options.loadAvailable(true).pipe(
      switchMap((loaded) => {
        if (!loaded) {
          this.failureKindSignal.set(this.options.authorizationDenied() ? 'authorization' : 'options');
          return of(false);
        }
        return this.capabilities.loadForCurrentContext().pipe(
          tap((ready) => {
            if (!ready) this.failureKindSignal.set(
              this.capabilities.authorizationDenied() ? 'authorization' : 'capabilities',
            );
          }),
        );
      }),
      map((ready) => this.completeTransition(ready, generation, transition)),
      catchError((error: unknown) => {
        this.failTransition(error, generation, transition);
        return of(false);
      }),
      finalize(() => {
        if (generation === this.sessionGeneration) this.initialization$ = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.initialization$;
  }

  selectWorkspace(workspaceId: string | null): Observable<boolean> {
    return this.changeContext(() => this.tenant.selectWorkspace(workspaceId));
  }

  selectRestaurant(restaurantId: string | null): Observable<boolean> {
    return this.changeContext(() => this.tenant.selectRestaurant(restaurantId));
  }

  selectOutlet(outletId: string | null): Observable<boolean> {
    return this.changeContext(() => this.tenant.selectOutlet(outletId));
  }

  private changeContext(update: () => void): Observable<boolean> {
    const generation = this.sessionGeneration;
    const transition = ++this.transitionGeneration;
    this.realtime.disconnect();
    this.stateSignal.set('loading');
    this.errorSignal.set(null);
    this.failureKindSignal.set(null);
    try {
      update();
    } catch (error) {
      this.failTransition(error, generation, transition);
      return of(false);
    }
    return this.options.loadAvailable().pipe(
      switchMap((loaded) => {
        if (!loaded) {
          this.failureKindSignal.set(this.options.authorizationDenied() ? 'authorization' : 'options');
          return of(false);
        }
        return this.capabilities.refresh().pipe(
          tap((ready) => {
            if (!ready) this.failureKindSignal.set(
              this.capabilities.authorizationDenied() ? 'authorization' : 'capabilities',
            );
          }),
        );
      }),
      map((ready) => this.completeTransition(ready, generation, transition)),
      catchError((error: unknown) => {
        this.failTransition(error, generation, transition);
        return of(false);
      }),
    );
  }

  private completeTransition(ready: boolean, generation: number, transition: number): boolean {
    if (generation !== this.sessionGeneration || transition !== this.transitionGeneration) return false;
    if (!ready) {
      this.stateSignal.set('error');
      this.errorSignal.set(this.tenant.optionsError() ?? 'Unable to authorize the selected application context.');
      this.realtime.disconnect();
      return false;
    }
    this.stateSignal.set('ready');
    this.errorSignal.set(null);
    this.failureKindSignal.set(null);
    const context = this.tenant.context();
    if (this.auth.status() === 'authenticated' && context.restaurantId &&
        this.capabilities.capabilities().length > 0) {
      this.realtime.connect({
        restaurantId: context.restaurantId,
        outletId: context.outletId,
      });
    } else {
      this.realtime.disconnect();
    }
    return true;
  }

  private failTransition(error: unknown, generation: number, transition: number): void {
    if (generation !== this.sessionGeneration || transition !== this.transitionGeneration) return;
    this.realtime.disconnect();
    this.failureKindSignal.set('options');
    this.stateSignal.set('error');
    this.errorSignal.set(error instanceof Error ? error.message : 'Unable to initialize application context.');
  }
}

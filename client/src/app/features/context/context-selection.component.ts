import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApplicationContextService } from '../../core/services/application-context.service';
import { TenantContextService } from '../../core/services/tenant-context.service';

@Component({
  selector: 'app-context-selection',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="context-selection">
      <p class="eyebrow">Workspace</p>
      <h1>Select an authorized location</h1>
      <p>Choose a workspace, restaurant, and outlet from the selectors above, or open Restaurants from the main menu, to load the features available in that context.</p>
      <p class="context-status" role="status" *ngIf="applicationContext.state() === 'loading'">Loading authorized context…</p>
      <p class="context-status error" role="alert" *ngIf="applicationContext.state() === 'error'">{{ applicationContext.error() }}</p>
      <p class="context-status" *ngIf="contextReady()">Current context: {{ contextLabel() }}</p>
      <a class="primary-link" *ngIf="context().outletId && applicationContext.state() === 'ready'" routerLink="/pos">Open Point of Sale</a>
    </section>
  `,
  styles: [`
    .context-selection { max-width: 760px; margin: 0 auto; padding: 32px; border: 1px solid #e2e8f0; border-radius: 16px; background: #fff; }
    .eyebrow { margin: 0 0 8px; color: #64748b; font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
    h1 { margin: 0 0 12px; color: #0f172a; font-size: clamp(24px, 4vw, 34px); }
    p { color: #475569; line-height: 1.6; }
    .context-status { margin-top: 20px; }
    .error { color: #b91c1c; }
    .primary-link { display: inline-block; margin-top: 12px; padding: 10px 16px; border-radius: 8px; background: #ea580c; color: #fff; font-weight: 700; text-decoration: none; }
  `],
})
export class ContextSelectionComponent {
  readonly applicationContext = inject(ApplicationContextService);
  private readonly tenant = inject(TenantContextService);
  readonly context = this.tenant.context;
  readonly contextReady = computed(() => {
    const context = this.context();
    return this.applicationContext.state() === 'ready' &&
      !!context.workspaceId && !!context.restaurantId && !!context.outletId;
  });
  readonly contextLabel = computed(() => {
    const context = this.context();
    return [
      this.tenant.workspaces().find((item) => item.id === context.workspaceId)?.name,
      this.tenant.restaurants().find((item) => item.id === context.restaurantId)?.name,
      this.tenant.outlets().find((item) => item.id === context.outletId)?.name,
    ].filter(Boolean).join(' / ');
  });
}

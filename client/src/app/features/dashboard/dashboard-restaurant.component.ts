import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TenantContextService } from '../../core/services/tenant-context.service';

interface MetricCard {
  label: string;
  value: string;
  delta: string;
  tone: 'positive' | 'neutral' | 'warning';
}

@Component({
  selector: 'app-restaurant-dashboard',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="dashboard-shell">
      <header class="page-header">
        <div>
          <p class="eyebrow">Overview</p>
          <h1>Restaurant dashboard</h1>
        </div>
        <button type="button" class="action-button">Export</button>
      </header>

      <div class="context-strip" aria-label="Current authorized context">
        <ng-container *ngFor="let label of contextLabels(); let last = last">
          <span>{{ label }}</span>
          <span class="separator" *ngIf="!last">/</span>
        </ng-container>
      </div>

      <div class="stats-grid">
        <article class="stat-card" *ngFor="let card of metrics()">
          <div class="stat-header">
            <span class="stat-label">{{ card.label }}</span>
            <span class="delta" [ngClass]="card.tone">{{ card.delta }}</span>
          </div>
          <strong>{{ card.value }}</strong>
        </article>
      </div>

      <div class="panel-grid">
        <section class="panel large">
          <div class="panel-header">
            <h2>Sales overview</h2>
            <span>Today</span>
          </div>
          <div class="chart-bars">
            <span style="height: 48%"></span>
            <span style="height: 62%"></span>
            <span style="height: 57%"></span>
            <span style="height: 83%"></span>
            <span style="height: 75%"></span>
            <span style="height: 96%"></span>
            <span style="height: 77%"></span>
          </div>
        </section>

        <section class="panel">
          <div class="panel-header">
            <h2>Order status</h2>
            <span>Live</span>
          </div>
          <ul class="list">
            <li><span>Ready</span><strong>18</strong></li>
            <li><span>Preparing</span><strong>12</strong></li>
            <li><span>Pending</span><strong>6</strong></li>
          </ul>
        </section>

        <section class="panel">
          <div class="panel-header">
            <h2>Top selling items</h2>
            <span>Today</span>
          </div>
          <ul class="list simple">
            <li><span>Butter Chicken</span><strong>42</strong></li>
            <li><span>Paneer Tikka</span><strong>35</strong></li>
            <li><span>Veg Biryani</span><strong>20</strong></li>
          </ul>
        </section>

        <section class="panel">
          <div class="panel-header">
            <h2>Outlet performance</h2>
            <span>Last 7 days</span>
          </div>
          <ul class="list simple">
            <li><span>Lunch</span><strong>₹18.4k</strong></li>
            <li><span>Dinner</span><strong>₹24.1k</strong></li>
            <li><span>Takeaway</span><strong>₹9.7k</strong></li>
          </ul>
        </section>
      </div>
    </section>
  `,
  styles: [
    `
      :host { display: block; }
      .dashboard-shell { display: grid; gap: 20px; }
      .page-header { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
      .eyebrow { margin: 0 0 6px; color: #6b7280; text-transform: uppercase; letter-spacing: .12em; font-size: 11px; font-weight: 700; }
      h1 { margin: 0; font-size: clamp(2rem, 3vw, 2.6rem); color: #111827; }
      .action-button { border: 0; border-radius: 10px; background: #0f172a; color: #fff; padding: 10px 14px; font-weight: 600; }
      .context-strip { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 12px 14px; border-radius: 12px; background: #f8fafc; border: 1px solid #e5e7eb; color: #334155; }
      .separator { color: #94a3b8; }
      .stats-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
      .stat-card { background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%); border: 1px solid #e2e8f0; border-radius: 16px; padding: 16px; }
      .stat-header { display: flex; justify-content: space-between; gap: 8px; align-items: center; }
      .stat-label { color: #64748b; font-size: 12px; font-weight: 600; }
      .delta { font-size: 11px; font-weight: 700; padding: 5px 8px; border-radius: 999px; }
      .delta.positive { background: #dcfce7; color: #166534; }
      .delta.neutral { background: #e2e8f0; color: #334155; }
      .delta.warning { background: #fef3c7; color: #92400e; }
      .stat-card strong { display: block; margin-top: 16px; font-size: clamp(1.6rem, 2.5vw, 2.4rem); color: #0f172a; }
      .panel-grid { display: grid; grid-template-columns: 1.2fr 0.8fr; gap: 16px; }
      .panel { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px; }
      .panel.large { min-height: 260px; }
      .panel-header { display: flex; justify-content: space-between; gap: 8px; align-items: center; margin-bottom: 16px; }
      .panel-header h2 { margin: 0; font-size: 1rem; color: #0f172a; }
      .panel-header span { color: #64748b; font-size: 12px; }
      .chart-bars { height: 170px; display: flex; align-items: flex-end; gap: 12px; }
      .chart-bars span { flex: 1; border-radius: 10px 10px 0 0; background: linear-gradient(180deg, #0ea5e9 0%, #2563eb 100%); }
      .list { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; }
      .list li { display: flex; justify-content: space-between; gap: 12px; color: #334155; }
      .list strong { color: #0f172a; }
      @media (max-width: 900px) { .stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .panel-grid { grid-template-columns: 1fr; } }
      @media (max-width: 560px) { .stats-grid { grid-template-columns: 1fr; } .page-header { align-items: flex-start; flex-direction: column; } }
    `,
  ],
})
export class RestaurantDashboardComponent {
  private readonly contextService = inject(TenantContextService);
  readonly context = this.contextService.context;
  readonly contextLabels = computed(() => {
    const context = this.context();
    return [
      this.contextService.organization()?.name,
      this.contextService.workspaces().find((item) => item.id === context.workspaceId)?.name,
      this.contextService.restaurants().find((item) => item.id === context.restaurantId)?.name,
      context.outletId
        ? this.contextService.outlets().find((item) => item.id === context.outletId)?.name
        : context.restaurantId ? 'Restaurant-wide' : null,
    ].filter((label): label is string => !!label);
  });
  readonly metrics = signal<MetricCard[]>([
    { label: 'Today’s sales', value: '₹28,450', delta: '+12.4%', tone: 'positive' },
    { label: 'Orders', value: '184', delta: '+8.2%', tone: 'positive' },
    { label: 'Avg. order value', value: '₹1,420', delta: '+3.1%', tone: 'neutral' },
    { label: 'Pending KOT', value: '06', delta: '-2.1%', tone: 'warning' },
  ]);
}

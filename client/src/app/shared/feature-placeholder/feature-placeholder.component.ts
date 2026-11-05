import { Component, Input, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-feature-placeholder',
  standalone: true,
  template: `
    <section class="feature-page">
      <header class="feature-header">
        <div>
          <p class="eyebrow">Feature area</p>
          <h1>{{ title }}</h1>
        </div>
        <span class="status-badge">Coming soon</span>
      </header>

      <div class="feature-body">
        <div class="feature-card">
          <div class="feature-icon">{{ icon }}</div>
          <h2>{{ title }}</h2>
          <p>{{ description }}</p>
          <div class="meta-row">
            <span>Ownership</span>
            <strong>{{ ownership }}</strong>
          </div>
        </div>
      </div>
    </section>
  `,
  styles: [
    `
      :host { display: block; }
      .feature-page { display: grid; gap: 20px; }
      .feature-header { display: flex; justify-content: space-between; gap: 16px; align-items: center; }
      .eyebrow { margin: 0 0 8px; font-size: 11px; letter-spacing: .12em; text-transform: uppercase; color: #64748b; font-weight: 700; }
      h1 { margin: 0; font-size: clamp(1.8rem, 2.5vw, 2.6rem); color: #0f172a; }
      .status-badge { padding: 8px 12px; border-radius: 999px; background: #fff7ed; color: #c2410c; font-weight: 700; font-size: 12px; }
      .feature-body { padding: 16px 0 0; }
      .feature-card { max-width: 720px; padding: 32px; border: 1px solid #e2e8f0; border-radius: 20px; background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%); }
      .feature-icon { width: 64px; height: 64px; display: grid; place-items: center; border-radius: 18px; background: linear-gradient(135deg, #fdba74, #f97316); color: #fff; font-size: 28px; margin-bottom: 18px; }
      h2 { margin: 0 0 12px; color: #0f172a; }
      p { margin: 0; color: #475569; line-height: 1.7; }
      .meta-row { margin-top: 20px; display: flex; align-items: center; justify-content: space-between; padding-top: 16px; border-top: 1px solid #e2e8f0; color: #64748b; font-size: 12px; text-transform: uppercase; letter-spacing: .08em; }
      .meta-row strong { color: #0f172a; font-size: 12px; letter-spacing: normal; text-transform: none; }
      @media (max-width: 640px) {
        .feature-header { align-items: flex-start; flex-direction: column; }
        .feature-card { padding: 20px; }
      }
    `,
  ],
})
export class FeaturePlaceholderComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);

  @Input() title = 'Feature';
  @Input() description = 'This area is reserved for the next Restaurant Platform module.';
  @Input() icon = '🍽️';
  @Input() ownership = 'Future MFE';

  ngOnInit(): void {
    const routeData = this.route.snapshot.data ?? {};
    this.title = routeData['title'] ?? this.title;
    this.description = routeData['description'] ?? this.description;
    this.icon = routeData['icon'] ?? this.icon;
    this.ownership = routeData['ownership'] ?? this.ownership;
  }
}

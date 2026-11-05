import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="not-found" role="status">
      <p class="eyebrow">Page unavailable</p>
      <h1>We could not find that page</h1>
      <p>Check the address or return to the dashboard. Your authorized context has not been changed.</p>
      <a routerLink="/dashboard">Return to dashboard</a>
    </section>
  `,
  styles: [`
    .not-found { max-width: 640px; margin: 32px auto; padding: 32px; border: 1px solid #e2e8f0; border-radius: 16px; background: #fff; color: #0f172a; }
    .eyebrow { margin: 0 0 8px; color: #64748b; font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
    h1 { margin: 0 0 12px; font-size: clamp(24px, 4vw, 34px); }
    p { color: #475569; line-height: 1.6; }
    a { display: inline-block; margin-top: 12px; padding: 10px 16px; border-radius: 8px; background: #ea580c; color: #fff; font-weight: 700; text-decoration: none; }
  `],
})
export class NotFoundComponent {}

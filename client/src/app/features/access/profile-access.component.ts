import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { AccessService } from './access.service';

@Component({
  selector: 'app-profile-access',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="profile-access-panel">
      <div class="panel-header">
        <h2>Access summary</h2>
      </div>
      <div class="scope-list">
        <div class="scope-row">
          <label>Current role</label>
          <strong>Restaurant Manager</strong>
        </div>
        <div class="scope-row">
          <label>Restaurant</label>
          <strong>Royal Spice Restaurant</strong>
        </div>
        <div class="scope-row">
          <label>Outlets</label>
          <strong>Main Outlet, Satellite Outlet</strong>
        </div>
        <div class="scope-row">
          <label>Effective permissions</label>
          <strong>Orders, Payments, Users View</strong>
        </div>
      </div>
    </section>
  `,
  styles: [
    ":host { display: block; }",
    ".profile-access-panel { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 16px; padding: 16px; }",
    ".panel-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }",
    ".scope-list { display: grid; gap: 12px; }",
    ".scope-row { display: grid; gap: 4px; background: #f8fafc; border: 1px solid var(--color-border); border-radius: 12px; padding: 10px 12px; }",
    "label { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--color-text-muted); }",
    "h2 { margin: 0; }"
  ],
})
export class ProfileAccessComponent {
  readonly noAccess = new AccessService().getNoAccessState();
}

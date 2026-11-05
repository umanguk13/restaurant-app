import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApplicationContextService } from '../../core/services/application-context.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-context-error',
  standalone: true,
  imports: [CommonModule],
  template: `
    <main class="context-error" role="alert">
      <h1>Unable to initialize your workspace</h1>
      <p>{{ context.error() || 'Authorized tenant context could not be loaded.' }}</p>
      <button type="button" (click)="retry()" [disabled]="context.state() === 'loading'">
        {{ context.state() === 'loading' ? 'Retrying…' : 'Retry' }}
      </button>
      <button type="button" class="secondary" (click)="logout()">Sign out</button>
    </main>
  `,
  styles: [`
    :host { display: grid; min-height: 100vh; place-items: center; padding: 24px; background: #f8fafc; }
    .context-error { max-width: 520px; padding: 32px; border: 1px solid #fecaca; border-radius: 16px; background: #fff; color: #7f1d1d; }
    button { margin: 12px 12px 0 0; padding: 10px 16px; border: 0; border-radius: 8px; background: #b91c1c; color: #fff; cursor: pointer; }
    button.secondary { background: #475569; }
    button:disabled { opacity: .6; cursor: wait; }
  `],
})
export class ContextErrorComponent {
  readonly context = inject(ApplicationContextService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  retry(): void {
    this.context.initialize().subscribe((ready) => {
      if (ready) void this.router.navigateByUrl('/dashboard');
    });
  }

  logout(): void {
    this.auth.logout().subscribe(() => void this.router.navigateByUrl('/login'));
  }
}

import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-access-denied',
  standalone: true,
  imports: [RouterLink],
  template: `
    <main class="access-denied">
      <h1>Permission required</h1>
      <p>Your account cannot access this page. Contact an administrator if you believe this is incorrect.</p>
      <a routerLink="/dashboard">Return to dashboard</a>
    </main>
  `,
  styles: [`
    .access-denied { max-width: 38rem; margin: 4rem auto; padding: 2rem; }
    h1 { margin: 0 0 1rem; }
  `],
})
export class AccessDeniedComponent {}

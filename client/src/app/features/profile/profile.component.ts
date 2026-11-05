import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthUser } from '../../core/auth/auth.models';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly profile = signal<AuthUser | null>(null);
  readonly message = signal('');
  readonly loading = signal(false);

  ngOnInit(): void {
    this.loadProfile();
  }

  loadProfile(): void {
    this.loading.set(true);
    this.message.set('');
    this.auth.fetchCurrentUser().subscribe({
      next: (user) => {
        this.profile.set(user);
        this.loading.set(false);
      },
      error: (error: { userMessage?: string }) => {
        this.loading.set(false);
        this.message.set(error.userMessage ?? 'Unable to load your account.');
      },
    });
  }

  logoutFromApi(): void {
    this.auth.logout().subscribe(() => void this.router.navigateByUrl('/login'));
  }
}

import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);

  public readonly loading = signal(false);
  public readonly errorMessage = signal('');

  public readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  constructor(
    public readonly authService: AuthService,
    private readonly router: Router
  ) {}

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set('');
    const payload = this.form.getRawValue();

    this.authService.login({
      email: payload.email ?? '',
      password: payload.password ?? '',
    }).subscribe({
      next: () => {
        this.loading.set(false);
        void this.router.navigateByUrl(this.returnUrl());
      },
      error: (err) => {
        this.errorMessage.set(err?.userMessage ?? 'Sign-in failed. Check your credentials and try again.');
        this.loading.set(false);
      },
    });
  }

  private returnUrl(): string {
    const value = this.router.parseUrl(this.router.url).queryParams['returnUrl'];
    return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')
      ? value
      : '/context';
  }
}

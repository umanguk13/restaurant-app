import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ProfileUpdatePayload } from '../../core/models/api.models';

type ProfileView = {
  user_id?: number;
  full_name?: string;
  username?: string;
  email?: string;
  company_id?: number;
  company_name?: string;
  role_id?: number;
  role_name?: string;
  status?: string;
};

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  profile = signal<ProfileView | null>(null);
  message = signal('');
  loading = signal(false);
  editing = signal(false);

  form = this.fb.group({
    full_name: ['', [Validators.required, Validators.minLength(2)]],
    username: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.email]],
  });

  constructor(
    private readonly api: ApiService,
    private readonly authService: AuthService,
  ) {}

  ngOnInit(): void {
    this.loadProfile();
  }

  loadProfile(): void {
    this.loading.set(true);
    this.message.set('');
    this.api.getMe().subscribe({
      next: (res) => {
        const response = res as { user?: ProfileView; data?: ProfileView };
        const profile = response.user || response.data || null;
        this.profile.set(profile);
        this.form.patchValue({
          full_name: profile?.full_name || '',
          username: profile?.username || '',
          email: profile?.email || '',
        });
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.message.set(err?.error?.message || 'Unable to load profile.');
      },
    });
  }

  startEditing(): void {
    this.message.set('');
    this.editing.set(true);
  }

  cancelEditing(): void {
    const user = this.profile();
    this.form.reset({
      full_name: user?.full_name || '',
      username: user?.username || '',
      email: user?.email || '',
    });
    this.editing.set(false);
    this.message.set('');
  }

  saveProfile(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.message.set('Please enter a valid name, username, and email.');
      return;
    }

    const payload = this.form.getRawValue() as ProfileUpdatePayload;
    this.loading.set(true);
    this.api.updateMe(payload).subscribe({
      next: (res) => {
        const updated = res.data as ProfileView;
        this.profile.set(updated);
        this.authService.updateUser({
          user_id: updated.user_id || 0,
          company_id: updated.company_id || 0,
          role_id: updated.role_id || 0,
          role_name: updated.role_name || '',
          username: updated.username || payload.username,
          full_name: updated.full_name || payload.full_name,
        });
        this.loading.set(false);
        this.editing.set(false);
        this.message.set('Profile updated successfully.');
      },
      error: (err) => {
        this.loading.set(false);
        this.message.set(err?.error?.message || 'Unable to update profile.');
      },
    });
  }

  logoutFromApi(): void {
    this.api.logout().subscribe({
      next: () => this.message.set('Logged out from API session.'),
      error: (err) => this.message.set(err?.error?.message || 'Unable to call logout endpoint.'),
    });
  }
}

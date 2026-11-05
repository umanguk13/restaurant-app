import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

type CompanyRow = { company_id?: number; company_name?: string };

@Component({
  selector: 'app-company-admin-user-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './company-admin-user-form.component.html',
  styleUrl: './company-admin-user-form.component.scss',
})
export class CompanyAdminUserFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);

  message = signal('');
  submitting = signal(false);
  editing = signal(false);
  isSuperAdmin = false;
  companies = signal<CompanyRow[]>([]);
  private userId?: number;

  form = this.fb.group({
    company_id: [0],
    username: ['', [Validators.required]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    full_name: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    role_name: ['ADMIN', [Validators.required]],
  });

  ngOnInit(): void {
    this.submitting.set(false);
    this.isSuperAdmin = this.authService.user()?.role_name === 'SUPER_ADMIN';
    const companyId = Number(this.route.snapshot.queryParamMap.get('company_id'));
    if (this.isSuperAdmin) {
      this.form.controls.company_id.addValidators([Validators.required, Validators.min(1)]);
      if (Number.isInteger(companyId) && companyId > 0) {
        this.form.controls.company_id.setValue(companyId);
      }
      this.api.getCompanies().subscribe({
        next: (res) => this.companies.set((res.data as CompanyRow[]) || []),
        error: (err) => this.message.set(err?.error?.message || 'Unable to load companies.'),
      });
    }
    this.form.controls.company_id.updateValueAndValidity();
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return;
    }

    this.userId = id;
    this.editing.set(true);
    this.form.controls.password.clearValidators();
    this.form.controls.password.addValidators(Validators.minLength(6));
    this.form.controls.password.updateValueAndValidity();
    this.api.getUser(id).subscribe({
      next: (res) => {
        const user = res.data as { company_id?: number; username?: string; full_name?: string; email?: string; role_name?: string };
        this.form.patchValue({
          company_id: user.company_id || 0,
          username: user.username || '',
          full_name: user.full_name || '',
          email: user.email || '',
          role_name: user.role_name as 'ADMIN' | 'MANAGER' | 'ACCOUNTS' | 'AGENT' || 'ADMIN',
        });
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to load user.'),
    });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.message.set('Please complete all fields with valid values before creating the user.');
      return;
    }

    this.submitting.set(true);
    const payload = this.form.getRawValue() as any;
    const request = this.userId ? this.api.updateUser(this.userId, payload) : this.api.createUser(payload);
    request.subscribe({
      next: () => {
        this.message.set(this.userId ? 'User updated successfully.' : 'User created successfully.');
        this.submitting.set(false);
        void this.router.navigateByUrl('/company-admin/users');
      },
      error: (err) => {
        this.message.set(err?.error?.message || 'Unable to create user.');
        this.submitting.set(false);
      },
    });
  }

  goBack(): void {
    this.router.navigateByUrl('/company-admin/users');
  }

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly authService: AuthService,
  ) {}
}
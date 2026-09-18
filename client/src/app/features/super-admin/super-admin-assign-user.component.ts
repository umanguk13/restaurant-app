import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

type CompanyRow = {
  company_id?: number;
  company_name?: string;
};

@Component({
  selector: 'app-super-admin-assign-user',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './super-admin-assign-user.component.html',
  styleUrl: './super-admin-assign-user.component.scss',
})
export class SuperAdminAssignUserComponent implements OnInit {
  private readonly fb = inject(FormBuilder);

  companies = signal<CompanyRow[]>([]);
  message = signal('');

  form = this.fb.group({
    company_id: [0, [Validators.required, Validators.min(1)]],
    username: ['', [Validators.required]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    full_name: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    role_name: ['ADMIN', [Validators.required]],
  });

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.api.getCompanies().subscribe((res) => this.companies.set((res.data as CompanyRow[]) || []));
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.api.createUser(this.form.getRawValue() as any).subscribe({
      next: () => {
        this.message.set('User assigned to company successfully.');
        this.form.reset({ company_id: 0, username: '', password: '', full_name: '', email: '', role_name: 'ADMIN' });
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to assign user to company.'),
    });
  }

  goBack(): void {
    this.router.navigateByUrl('/super-admin');
  }
}
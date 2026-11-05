import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

type CompanyFormValue = {
  company_name?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
};

@Component({
  selector: 'app-super-admin-company-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './super-admin-company-form.component.html',
  styleUrl: './super-admin-company-form.component.scss',
})
export class SuperAdminCompanyFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);

  companyId = signal<number | null>(null);
  loading = signal(false);
  message = signal('');

  form = this.fb.group({
    company_name: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required]],
    address: [''],
    city: [''],
    state: [''],
    pincode: [''],
  });

  constructor(
    private readonly api: ApiService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id) {
      this.companyId.set(id);
      this.loading.set(true);
      this.api.getCompany(id).subscribe({
        next: (res) => {
          const row = (res.data as CompanyFormValue) || {};
          this.form.patchValue({
            company_name: row.company_name || '',
            email: row.email || '',
            phone: row.phone || '',
            address: row.address || '',
            city: row.city || '',
            state: row.state || '',
            pincode: row.pincode || '',
          });
          this.loading.set(false);
        },
        error: (err) => {
          this.message.set(err?.error?.message || 'Unable to load company.');
          this.loading.set(false);
        },
      });
    }
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const id = this.companyId();
    const payload = this.form.getRawValue() as CompanyFormValue;
    const request = id ? this.api.updateCompany(id, payload) : this.api.createCompany(payload as any);

    request.subscribe({
      next: () => this.router.navigateByUrl('/super-admin'),
      error: (err) => this.message.set(err?.error?.message || 'Unable to save company.'),
    });
  }

  goBack(): void {
    this.router.navigateByUrl('/super-admin');
  }
}
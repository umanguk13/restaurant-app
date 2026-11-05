import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

type CustomerFormValue = {
  full_name?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  aadhar_number?: string;
  pan_number?: string;
};

@Component({
  selector: 'app-customer-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './customer-form.component.html',
  styleUrl: './customer-form.component.scss',
})
export class CustomerFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);

  customerId = signal<number | null>(null);
  loading = signal(false);
  message = signal('');

  form = this.fb.group({
    full_name: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required]],
    address: [''],
    city: [''],
    state: [''],
    pincode: [''],
    aadhar_number: [''],
    pan_number: [''],
  });

  constructor(
    private readonly api: ApiService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id) {
      this.customerId.set(id);
      this.loading.set(true);
      this.api.getCustomer(id).subscribe({
        next: (res) => {
          const row = (res.data as CustomerFormValue) || {};
          this.form.patchValue({
            full_name: row.full_name || '',
            email: row.email || '',
            phone: row.phone || '',
            address: row.address || '',
            city: row.city || '',
            state: row.state || '',
            pincode: row.pincode || '',
            aadhar_number: row.aadhar_number || '',
            pan_number: row.pan_number || '',
          });
          this.loading.set(false);
        },
        error: (err) => {
          this.message.set(err?.error?.message || 'Unable to load customer.');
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

    const id = this.customerId();
    const payload = this.form.getRawValue() as CustomerFormValue;
    const request = id ? this.api.updateCustomer(id, payload) : this.api.createCustomer(payload as any);

    request.subscribe({
      next: () => this.router.navigateByUrl('/customers'),
      error: (err) => this.message.set(err?.error?.message || 'Unable to save customer.'),
    });
  }

  goBack(): void {
    this.router.navigateByUrl('/customers');
  }
}

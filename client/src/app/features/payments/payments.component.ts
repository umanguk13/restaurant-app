import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-payments',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './payments.component.html',
  styleUrl: './payments.component.scss',
})
export class PaymentsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);

  payments = signal<unknown[]>([]);
  commissions = signal<unknown[]>([]);
  documents = signal<unknown[]>([]);
  message = signal('');

  form = this.fb.group({
    sale_id: [0, [Validators.required, Validators.min(1)]],
    amount: [0, [Validators.required, Validators.min(1)]],
    payment_date: ['', [Validators.required]],
    payment_method: ['WIRE_TRANSFER', [Validators.required]],
    transaction_ref: [''],
  });

  verifyForm = this.fb.group({
    payment_id: [0, [Validators.required, Validators.min(1)]],
    verified_amount: [0, [Validators.required, Validators.min(1)]],
    verified_date: ['', [Validators.required]],
    notes: [''],
  });

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.api.getPayments().subscribe((res) => this.payments.set((res.data as unknown[]) || []));
    this.api.getCommissions().subscribe((res) => this.commissions.set((res.data as unknown[]) || []));
    this.api.getDocuments().subscribe((res) => this.documents.set((res.data as unknown[]) || []));
  }

  createPayment(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const payload = {
      sale_id: Number(value.sale_id),
      amount: Number(value.amount),
      payment_date: value.payment_date || '',
      payment_method: (value.payment_method || 'WIRE_TRANSFER') as any,
      transaction_ref: value.transaction_ref || undefined,
    };

    this.api.createPayment(payload).subscribe({
      next: () => {
        this.message.set('Payment created successfully.');
        this.form.reset({
          sale_id: 0,
          amount: 0,
          payment_date: '',
          payment_method: 'WIRE_TRANSFER',
          transaction_ref: '',
        });
        this.reload();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to create payment.'),
    });
  }

  verifyPayment(): void {
    if (this.verifyForm.invalid) {
      this.verifyForm.markAllAsTouched();
      return;
    }

    const value = this.verifyForm.getRawValue();
    this.api
      .verifyPayment(Number(value.payment_id), {
        verified_amount: Number(value.verified_amount),
        verified_date: value.verified_date || '',
        notes: value.notes || undefined,
      })
      .subscribe({
        next: () => {
          this.message.set('Payment verified successfully.');
          this.verifyForm.reset({ payment_id: 0, verified_amount: 0, verified_date: '', notes: '' });
          this.reload();
        },
        error: (err) => this.message.set(err?.error?.message || 'Unable to verify payment.'),
      });
  }

  goBack(): void {
    this.router.navigateByUrl('/payments');
  }
}

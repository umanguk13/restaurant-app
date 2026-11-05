import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';

type CommissionRow = { commission_id?: number; sale_id?: number; agent_id?: number; commission_amount?: number; payout_status?: string };

@Component({
  selector: 'app-commissions',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './commissions.component.html',
  styleUrl: './commissions.component.scss',
})
export class CommissionsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);

  commissions = signal<CommissionRow[]>([]);
  message = signal('');

  payForm = this.fb.group({
    commission_id: [0, [Validators.required, Validators.min(1)]],
    paid_date: ['', [Validators.required]],
    payment_method: [''],
    transaction_ref: [''],
    notes: [''],
  });

  constructor(private readonly api: ApiService) {}

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.api.getCommissions().subscribe((res) => this.commissions.set((res.data as CommissionRow[]) || []));
  }

  pay(): void {
    if (this.payForm.invalid) {
      this.payForm.markAllAsTouched();
      return;
    }

    const value = this.payForm.getRawValue();
    const payload = {
      paid_date: value.paid_date || '',
      payment_method: value.payment_method || undefined,
      transaction_ref: value.transaction_ref || undefined,
      notes: value.notes || undefined,
    };

    this.api.payCommission(Number(value.commission_id), payload).subscribe({
      next: () => {
        this.message.set('Commission paid successfully.');
        this.payForm.reset({ commission_id: 0, paid_date: '', payment_method: '', transaction_ref: '', notes: '' });
        this.reload();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to pay commission.'),
    });
  }
}

import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-sales',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './sales.component.html',
  styleUrl: './sales.component.scss',
})
export class SalesComponent implements OnInit {
  private readonly fb = inject(FormBuilder);

  sales = signal<unknown[]>([]);
  message = signal('');

  form = this.fb.group({
    customer_id: [0, [Validators.required, Validators.min(1)]],
    unit_id: [0, [Validators.required, Validators.min(1)]],
    sale_price: [0, [Validators.required, Validators.min(1)]],
    sale_date: ['', [Validators.required]],
    agent_id: [0],
  });

  fromInquiryForm = this.fb.group({
    inquiry_id: [0, [Validators.required, Validators.min(1)]],
    sale_price: [0, [Validators.required, Validators.min(1)]],
    sale_date: ['', [Validators.required]],
  });

  statusForm = this.fb.group({
    sale_id: [0, [Validators.required, Validators.min(1)]],
    status: ['BOOKED', [Validators.required]],
  });

  milestoneForm = this.fb.group({
    sale_id: [0, [Validators.required, Validators.min(1)]],
    milestone_type: ['BOOKING', [Validators.required]],
    scheduled_date: ['', [Validators.required]],
    notes: [''],
  });

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.getSales().subscribe((res) => this.sales.set((res.data as unknown[]) || []));
  }

  createSale(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const payload = {
      customer_id: Number(value.customer_id),
      unit_id: Number(value.unit_id),
      sale_price: Number(value.sale_price),
      sale_date: value.sale_date || '',
      agent_id: value.agent_id ? Number(value.agent_id) : undefined,
    };

    this.api.createSale(payload).subscribe({
      next: () => {
        this.message.set('Sale created successfully.');
        this.form.reset({ customer_id: 0, unit_id: 0, sale_price: 0, sale_date: '', agent_id: 0 });
        this.load();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to create sale.'),
    });
  }

  createFromInquiry(): void {
    if (this.fromInquiryForm.invalid) {
      this.fromInquiryForm.markAllAsTouched();
      return;
    }

    const value = this.fromInquiryForm.getRawValue();
    this.api
      .createSaleFromInquiry({
        inquiry_id: Number(value.inquiry_id),
        sale_price: Number(value.sale_price),
        sale_date: value.sale_date || '',
      })
      .subscribe({
        next: () => {
          this.message.set('Sale created from inquiry successfully.');
          this.fromInquiryForm.reset({ inquiry_id: 0, sale_price: 0, sale_date: '' });
          this.load();
        },
        error: (err) => this.message.set(err?.error?.message || 'Unable to create sale from inquiry.'),
      });
  }

  updateStatus(): void {
    if (this.statusForm.invalid) {
      this.statusForm.markAllAsTouched();
      return;
    }

    const value = this.statusForm.getRawValue();
    this.api.updateSaleStatus(Number(value.sale_id), { status: (value.status || 'BOOKED') as any }).subscribe({
      next: () => {
        this.message.set('Sale status updated successfully.');
        this.load();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to update sale status.'),
    });
  }

  addMilestone(): void {
    if (this.milestoneForm.invalid) {
      this.milestoneForm.markAllAsTouched();
      return;
    }

    const value = this.milestoneForm.getRawValue();
    this.api
      .addSaleMilestone(Number(value.sale_id), {
        milestone_type: (value.milestone_type || 'BOOKING') as 'BOOKING' | 'REGISTRATION' | 'POSSESSION',
        scheduled_date: value.scheduled_date || '',
        notes: value.notes || undefined,
      })
      .subscribe({
        next: () => {
          this.message.set('Milestone added successfully.');
          this.milestoneForm.reset({ sale_id: 0, milestone_type: 'BOOKING', scheduled_date: '', notes: '' });
          this.load();
        },
        error: (err) => this.message.set(err?.error?.message || 'Unable to add milestone.'),
      });
  }

  goBack(): void {
    this.router.navigateByUrl('/sales');
  }
}

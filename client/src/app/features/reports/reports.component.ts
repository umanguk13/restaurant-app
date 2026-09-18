import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';

type SalesReportRow = { sale_id?: number; customer_id?: number; agent_id?: number; unit_id?: number; sale_price?: number; sale_status?: string; booking_date?: string };
type PaymentsReportRow = { payment_id?: number; sale_id?: number; amount?: number; payment_mode?: string; payment_status?: string; payment_date?: string };
type AgentReportRow = { agent_id?: number; agent_name?: string; sales_count?: number; total_sales?: number };

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './reports.component.html',
  styleUrl: './reports.component.scss',
})
export class ReportsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);

  salesReport = signal<SalesReportRow[]>([]);
  paymentsReport = signal<PaymentsReportRow[]>([]);
  agentsReport = signal<AgentReportRow[]>([]);
  message = signal('');

  salesForm = this.fb.group({
    from_date: [''],
    to_date: [''],
    project_id: [0],
  });

  paymentsForm = this.fb.group({
    from_date: [''],
    to_date: [''],
    payment_method: [''],
  });

  agentsForm = this.fb.group({
    from_date: [''],
    to_date: [''],
    agent_id: [0],
  });

  constructor(private readonly api: ApiService) {}

  ngOnInit(): void {
    this.loadSales();
    this.loadPayments();
    this.loadAgents();
  }

  loadSales(): void {
    const v = this.salesForm.getRawValue();
    this.api
      .getSalesReport({ from_date: v.from_date || undefined, to_date: v.to_date || undefined, project_id: v.project_id ? Number(v.project_id) : undefined })
      .subscribe({
        next: (res) => {
          this.salesReport.set((res.data as SalesReportRow[]) || []);
          this.message.set('Sales report loaded.');
        },
        error: (err) => this.message.set(err?.error?.message || 'Unable to load sales report.'),
      });
  }

  loadPayments(): void {
    const v = this.paymentsForm.getRawValue();
    this.api
      .getPaymentsReport({ from_date: v.from_date || undefined, to_date: v.to_date || undefined, payment_method: v.payment_method || undefined })
      .subscribe({
        next: (res) => {
          this.paymentsReport.set((res.data as PaymentsReportRow[]) || []);
          this.message.set('Payments report loaded.');
        },
        error: (err) => this.message.set(err?.error?.message || 'Unable to load payments report.'),
      });
  }

  loadAgents(): void {
    const v = this.agentsForm.getRawValue();
    this.api
      .getAgentsReport({ from_date: v.from_date || undefined, to_date: v.to_date || undefined, agent_id: v.agent_id ? Number(v.agent_id) : undefined })
      .subscribe({
        next: (res) => {
          this.agentsReport.set((res.data as AgentReportRow[]) || []);
          this.message.set('Agent report loaded.');
        },
        error: (err) => this.message.set(err?.error?.message || 'Unable to load agent report.'),
      });
  }
}

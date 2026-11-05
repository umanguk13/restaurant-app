import { Component, OnInit, signal } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { DashboardStats } from '../../core/models/api.models';

type CustomerRow = { customer_id?: number; full_name?: string; phone?: string; email?: string };
type AgentRow = { agent_id?: number; agent_name?: string };
type UnitRow = { unit_id?: number; unit_number?: string; unit_type?: string; status?: string; project_id?: number; project_name?: string };
type InquiryRow = {
  inquiry_id?: number;
  customer_id?: number;
  customer_name?: string;
  agent_id?: number;
  project_id?: number;
  unit_id?: number;
  unit_number?: string;
  project_name?: string;
  unit_type?: string;
  inquiry_status?: string;
  next_followup_date?: string;
};

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, DecimalPipe],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  stats = signal<DashboardStats | null>(null);
  loading = signal(true);

  customers = signal<CustomerRow[]>([]);
  agents = signal<AgentRow[]>([]);
  units = signal<UnitRow[]>([]);
  inquiries = signal<InquiryRow[]>([]);

  constructor(private readonly api: ApiService) {}

  ngOnInit(): void {
    this.api.getDashboard().subscribe({
      next: (res) => {
        this.stats.set((res.data as DashboardStats) || null);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });

    this.api.getCustomers().subscribe((res) => this.customers.set((res.data as CustomerRow[]) || []));
    this.api.getAgents().subscribe((res) => this.agents.set((res.data as AgentRow[]) || []));
    this.api.getUnits().subscribe((res) => this.units.set((res.data as UnitRow[]) || []));
    this.api.getInquiries().subscribe((res) => this.inquiries.set((res.data as InquiryRow[]) || []));
  }

  inquiryCount(agentId?: number): number {
    return agentId ? this.inquiries().filter((inquiry) => inquiry.agent_id === agentId).length : 0;
  }

  agentName(agentId?: number): string {
    return this.agents().find((agent) => agent.agent_id === agentId)?.agent_name || (agentId ? `Agent #${agentId}` : '-');
  }
}

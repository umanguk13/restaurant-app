import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

type InquiryRow = {
  inquiry_id?: number;
  customer_id?: number;
  customer_name?: string;
  agent_id?: number;
  project_id?: number;
  project_name?: string;
  unit_id?: number;
  unit_number?: string;
  unit_type?: string;
  discussion_notes?: string;
  next_followup_date?: string;
  inquiry_status?: string;
  followup_status?: string;
  inquiry_date?: string;
};
type CompanyRow = { company_id?: number; company_name?: string };

@Component({
  selector: 'app-crm-list',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './crm-list.component.html',
  styleUrl: './crm-list.component.scss',
})
export class CrmListComponent implements OnInit {
  inquiries = signal<InquiryRow[]>([]);
  companies = signal<CompanyRow[]>([]);
  selectedCompanyId = signal<number | undefined>(undefined);
  isSuperAdmin = signal(false);
  message = signal('');

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
    private readonly authService: AuthService,
  ) {}

  ngOnInit(): void {
    const superAdmin = this.authService.user()?.role_name === 'SUPER_ADMIN';
    this.isSuperAdmin.set(superAdmin);
    if (superAdmin) {
      this.selectedCompanyId.set(0);
      this.api.getCompanies().subscribe({
        next: (res) => this.companies.set((res.data as CompanyRow[]) || []),
        error: (err) => this.message.set(err?.error?.message || 'Unable to load companies.'),
      });
    }
    this.reload();
  }

  reload(): void {
    const companyId = this.selectedCompanyId();
    this.api.getInquiries(companyId).subscribe({
      next: (res) => this.inquiries.set((res.data as InquiryRow[]) || []),
      error: (err) => this.message.set(err?.error?.message || 'Unable to load inquiries.'),
    });
  }

  selectCompany(companyId: string): void {
    const id = Number(companyId);
    this.selectedCompanyId.set(Number.isInteger(id) && id >= 0 ? id : undefined);
    this.reload();
  }

  openManage(): void {
    this.router.navigateByUrl('/crm/manage');
  }
}
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

type CompanyRow = {
  company_id?: number;
  company_name?: string;
  email?: string;
  phone?: string;
  city?: string;
  state?: string;
  status?: string;
  created_at?: string;
};

@Component({
  selector: 'app-super-admin',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './super-admin.component.html',
  styleUrl: './super-admin.component.scss',
})
export class SuperAdminComponent implements OnInit {
  companies = signal<CompanyRow[]>([]);
  message = signal('');

  constructor(
    private readonly api: ApiService,
    private readonly authService: AuthService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.loadCompanies();
  }

  loadCompanies(): void {
    this.api.getCompanies().subscribe((res) => this.companies.set((res.data as CompanyRow[]) || []));
  }

  createCompany(): void {
    this.router.navigateByUrl('/super-admin/company/new');
  }

  editCompany(company: CompanyRow): void {
    if (!company.company_id) {
      return;
    }

    this.router.navigateByUrl(`/super-admin/company/${company.company_id}/edit`);
  }

  enterCompanyPortal(company: CompanyRow): void {
    if (!company.company_id || !company.company_name) {
      return;
    }

    this.authService.setActiveCompany({
      company_id: company.company_id,
      company_name: company.company_name,
    });
    this.router.navigateByUrl('/dashboard');
  }

  updateStatus(company: CompanyRow, status: string): void {
    if (!company.company_id) {
      return;
    }

    this.api.updateCompanyStatus(Number(company.company_id), status || 'ACTIVE').subscribe({
      next: () => {
        this.message.set('Company status updated successfully.');
        this.loadCompanies();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to update company status.'),
    });
  }

  manageAccess(company: CompanyRow): void {
    if (company.company_id) {
      this.router.navigateByUrl(`/super-admin/company/${company.company_id}/access`);
    }
  }
}

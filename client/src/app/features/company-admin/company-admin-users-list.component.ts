import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

type CompanyUserRow = {
  user_id?: number;
  full_name?: string;
  username?: string;
  role_name?: string;
  role_id?: number;
  status?: string;
  created_at?: string;
};

type CompanyRow = { company_id?: number; company_name?: string };

@Component({
  selector: 'app-company-admin-users-list',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './company-admin-users-list.component.html',
  styleUrl: './company-admin-users-list.component.scss',
})
export class CompanyAdminUsersListComponent implements OnInit {
  users = signal<CompanyUserRow[]>([]);
  companies = signal<CompanyRow[]>([]);
  selectedCompanyId = signal<number | undefined>(undefined);
  message = signal('');

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
    private readonly authService: AuthService,
  ) {}

  ngOnInit(): void {
    if (this.authService.user()?.role_name === 'SUPER_ADMIN') {
      this.selectedCompanyId.set(0);
      this.api.getCompanies().subscribe({
        next: (res) => this.companies.set((res.data as CompanyRow[]) || []),
        error: (err) => this.message.set(err?.error?.message || 'Unable to load companies.'),
      });
      this.reload();
      return;
    }

    this.reload();
  }

  reload(): void {
    this.api.getUsers(this.selectedCompanyId()).subscribe({
      next: (res) => this.users.set((res.data as CompanyUserRow[]) || []),
      error: (err) => this.message.set(err?.error?.message || 'Unable to load users.'),
    });
  }

  openCreate(): void {
    const companyId = this.selectedCompanyId();
    void this.router.navigate(['/company-admin/users/manage'], {
      queryParams: companyId ? { company_id: companyId } : undefined,
    });
  }

  selectCompany(companyId: string): void {
    const id = Number(companyId);
    this.selectedCompanyId.set(Number.isInteger(id) && id >= 0 ? id : undefined);
    this.reload();
  }

  openEdit(user: CompanyUserRow): void {
    if (!user.user_id) {
      return;
    }
    void this.router.navigateByUrl(`/company-admin/users/manage/${user.user_id}/edit`);
  }

  remove(user: CompanyUserRow): void {
    if (!user.user_id) {
      return;
    }

    this.api.deleteUser(user.user_id).subscribe({
      next: () => {
        this.message.set('User deleted successfully.');
        this.reload();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to delete user.'),
    });
  }
}
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-company-admin-list',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './company-admin-list.component.html',
  styleUrl: './company-admin-list.component.scss',
})
export class CompanyAdminListComponent implements OnInit {
  agents = signal<unknown[]>([]);
  units = signal<unknown[]>([]);

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.api.getAgents().subscribe((res) => this.agents.set((res.data as unknown[]) || []));
    this.api.getUnits().subscribe((res) => this.units.set((res.data as unknown[]) || []));
  }

  openManage(): void {
    this.router.navigateByUrl('/company-admin/manage');
  }

  openUsers(): void {
    this.router.navigateByUrl('/company-admin/users');
  }

  openCreateUser(): void {
    this.router.navigateByUrl('/company-admin/users/manage');
  }
}
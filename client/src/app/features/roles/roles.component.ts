import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

type RoleRow = { role_id?: number; role_name?: string; description?: string };

@Component({
  selector: 'app-roles',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './roles.component.html',
  styleUrl: './roles.component.scss',
})
export class RolesComponent implements OnInit {
  roles = signal<RoleRow[]>([]);
  message = signal('');

  constructor(private readonly api: ApiService, private readonly router: Router) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    this.api.getRoles().subscribe({
      next: (res) => this.roles.set((res.data as RoleRow[]) || []),
      error: (err) => this.message.set(err?.error?.message || 'Unable to load roles.'),
    });
  }

  openCreate(): void { this.router.navigateByUrl('/roles/new'); }

  openEdit(role: RoleRow): void {
    if (role.role_id) { this.router.navigateByUrl(`/roles/${role.role_id}/edit`); }
  }

  remove(role: RoleRow): void {
    if (!role.role_id) { return; }
    this.api.deleteRole(role.role_id).subscribe({
      next: () => { this.message.set('Role deleted successfully.'); this.load(); },
      error: (err) => this.message.set(err?.error?.message || 'Unable to delete role.'),
    });
  }
}
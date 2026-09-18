import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { RolePayload } from '../../core/models/api.models';

type RoleFormValue = RolePayload & { role_id?: number };
type Permission = { permission_id: number; permission_key: string; permission_name: string; description?: string };
type PermissionRow = { key: string; name: string; permissions: Permission[] };

@Component({
  selector: 'app-role-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './role-form.component.html',
  styleUrl: './role-form.component.scss',
})
export class RoleFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  roleId = signal<number | null>(null);
  loading = signal(false);
  message = signal('');
  permissionRows = signal<PermissionRow[]>([]);
  selectedPermissionIds = signal<number[]>([]);

  form = this.fb.group({
    role_name: ['', [Validators.required, Validators.minLength(2)]],
    description: [''],
  });

  constructor(private readonly api: ApiService, private readonly route: ActivatedRoute, private readonly router: Router) {}

  ngOnInit(): void {
    this.api.getPermissions().subscribe({
      next: (res) => this.permissionRows.set(this.groupPermissions((res.data as Permission[]) || [])),
      error: (err) => this.message.set(err?.error?.message || 'Unable to load permissions.'),
    });
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) { return; }
    this.roleId.set(id);
    this.loading.set(true);
    this.api.getRole(id).subscribe({
      next: (res) => {
        const role = (res.data as RoleFormValue) || {};
        this.form.patchValue({ role_name: role.role_name || '', description: role.description || '' });
        this.selectedPermissionIds.set((role.permission_ids || []).map(Number));
        this.loading.set(false);
      },
      error: (err) => { this.message.set(err?.error?.message || 'Unable to load role.'); this.loading.set(false); },
    });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.message.set('Please fill in all required fields accurately.');
      return;
    }
    const id = this.roleId();
    const value = this.form.getRawValue() as RolePayload;
    value.permission_ids = this.selectedPermissionIds();
    const request = id ? this.api.updateRole(id, value) : this.api.createRole(value);
    this.loading.set(true);
    request.subscribe({
      next: () => this.router.navigateByUrl('/roles'),
      error: (err) => { this.loading.set(false); this.message.set(err?.error?.message || 'Unable to save role.'); },
    });
  }

  goBack(): void { this.router.navigateByUrl('/roles'); }

  private groupPermissions(permissions: Permission[]): PermissionRow[] {
    const groups = new Map<string, PermissionRow>();
    for (const permission of permissions) {
      const key = permission.permission_key.split('.')[0] || permission.permission_key;
      const row = groups.get(key) || { key, name: this.featureName(key), permissions: [] };
      row.permissions.push(permission);
      groups.set(key, row);
    }
    return Array.from(groups.values());
  }

  private featureName(key: string): string {
    return key.split(/[-_]/).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
  }

  permissionFor(row: PermissionRow, action: string): Permission | undefined {
    return row.permissions.find((permission) => permission.permission_key.endsWith(`.${action}`));
  }

  hasPermission(permission?: Permission): boolean {
    return !!permission && this.selectedPermissionIds().includes(permission.permission_id);
  }

  hasAllPermissions(row: PermissionRow): boolean {
    return row.permissions.length > 0 && row.permissions.every((permission) => this.hasPermission(permission));
  }

  togglePermission(permission: Permission | undefined): void {
    if (!permission) { return; }
    const selected = new Set(this.selectedPermissionIds());
    if (selected.has(permission.permission_id)) {
      selected.delete(permission.permission_id);
    } else {
      selected.add(permission.permission_id);
    }
    this.selectedPermissionIds.set(Array.from(selected));
  }

  toggleAll(row: PermissionRow): void {
    const selected = new Set(this.selectedPermissionIds());
    const enable = !this.hasAllPermissions(row);
    for (const permission of row.permissions) {
      if (enable) { selected.add(permission.permission_id); }
      else { selected.delete(permission.permission_id); }
    }
    this.selectedPermissionIds.set(Array.from(selected));
  }
}
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

type Permission = { permission_id: number; permission_key: string; permission_name: string };
type FeatureRow = { key: string; name: string; permissions: Permission[] };

@Component({
  selector: 'app-super-admin-company-access',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './super-admin-company-access.component.html',
  styleUrl: './super-admin-company-access.component.scss',
})
export class SuperAdminCompanyAccessComponent implements OnInit {
  companyId = 0;
  companyName = signal('Company');
  features = signal<FeatureRow[]>([]);
  selectedIds = signal<number[]>([]);
  loading = signal(true);
  saving = signal(false);
  message = signal('');

  constructor(
    private readonly api: ApiService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.companyId = Number(this.route.snapshot.paramMap.get('id'));
    if (!this.companyId) {
      this.goBack();
      return;
    }

    this.api.getCompany(this.companyId).subscribe({
      next: (res) => this.companyName.set((res.data as { company_name?: string })?.company_name || 'Company'),
      error: () => this.message.set('Unable to load company details.'),
    });
    this.api.getPermissions().subscribe({
      next: (res) => {
        this.features.set(this.groupPermissions((res.data as Permission[]) || []));
        this.loading.set(false);
      },
      error: (err) => { this.message.set(err?.error?.message || 'Unable to load features.'); this.loading.set(false); },
    });
    this.api.getCompanyAccess(this.companyId).subscribe({
      next: (res) => this.selectedIds.set((res.data || []).map(Number)),
      error: (err) => this.message.set(err?.error?.message || 'Unable to load company access.'),
    });
  }

  hasAll(feature: FeatureRow): boolean {
    return feature.permissions.length > 0 && feature.permissions.every((permission) => this.selectedIds().includes(permission.permission_id));
  }

  toggle(feature: FeatureRow): void {
    const selected = new Set(this.selectedIds());
    const enable = !this.hasAll(feature);
    feature.permissions.forEach((permission) => enable ? selected.add(permission.permission_id) : selected.delete(permission.permission_id));
    this.selectedIds.set(Array.from(selected));
  }

  save(): void {
    this.saving.set(true);
    this.api.replaceCompanyAccess(this.companyId, this.selectedIds()).subscribe({
      next: () => { this.saving.set(false); this.message.set('Company access saved successfully.'); },
      error: (err) => { this.saving.set(false); this.message.set(err?.error?.message || 'Unable to save company access.'); },
    });
  }

  goBack(): void { this.router.navigateByUrl('/super-admin'); }

  private groupPermissions(permissions: Permission[]): FeatureRow[] {
    const groups = new Map<string, FeatureRow>();
    permissions.forEach((permission) => {
      const key = permission.permission_key.split('.')[0] || permission.permission_key;
      const row = groups.get(key) || { key, name: this.featureName(key), permissions: [] };
      row.permissions.push(permission);
      groups.set(key, row);
    });
    return Array.from(groups.values());
  }

  private featureName(key: string): string {
    return key.split(/[-_]/).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
  }
}
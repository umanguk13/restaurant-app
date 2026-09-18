import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { PortalPayload } from '../../core/models/api.models';

type PortalFormValue = PortalPayload & { company_id: number };
type CompanyOption = { company_id?: number; company_name?: string };
type PortalUser = { user_id?: number; full_name?: string; username?: string; role_name?: string };
type UserOption = { user_id?: number; full_name?: string; username?: string };

@Component({
  selector: 'app-portal-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './portal-form.component.html',
  styleUrl: './portal-form.component.scss',
})
export class PortalFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  portalId = signal<number | null>(null);
  companies = signal<CompanyOption[]>([]);
  loading = signal(false);
  message = signal('');
  settingsText = signal('{}');
  portalUsers = signal<PortalUser[]>([]);
  users = signal<UserOption[]>([]);
  selectedUserId = signal(0);
  isSuperAdmin = computed(() => this.authService.user()?.role_name === 'SUPER_ADMIN');

  form = this.fb.group({
    company_id: [0, [Validators.required, Validators.min(1)]],
    portal_name: ['', [Validators.required, Validators.minLength(2)]],
    portal_slug: ['', [Validators.required, Validators.minLength(2)]],
    status: ['ACTIVE' as 'ACTIVE' | 'INACTIVE', [Validators.required]],
  });

  constructor(
    private readonly api: ApiService,
    private readonly authService: AuthService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    if (this.isSuperAdmin()) {
      this.api.getCompanies().subscribe({ next: (res) => this.companies.set((res.data as CompanyOption[]) || []) });
    }

    const companyId = this.authService.activeCompany()?.company_id || this.authService.user()?.company_id || 0;
    this.form.patchValue({ company_id: companyId });
    if (!this.isSuperAdmin()) {
      this.form.controls.company_id.disable({ emitEvent: false });
    }

    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) {
      return;
    }

    this.portalId.set(id);
    this.loading.set(true);
    this.api.getPortal(id).subscribe({
      next: (res) => {
        const row = (res.data as Partial<PortalFormValue>) || {};
        this.form.patchValue({
          company_id: row.company_id || companyId,
          portal_name: row.portal_name || '',
          portal_slug: row.portal_slug || '',
          status: row.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
        });
        this.loadPortalAccess(id);
        this.loading.set(false);
      },
      error: (err) => {
        this.message.set(err?.error?.message || 'Unable to load portal.');
        this.loading.set(false);
      },
    });
  }

  private loadPortalAccess(id: number): void {
    this.api.getPortalSettings(id).subscribe({
      next: (res) => {
        const settings = (res.data as { settings_json?: Record<string, unknown> })?.settings_json || res.data || {};
        this.settingsText.set(JSON.stringify(settings, null, 2));
      },
      error: () => this.settingsText.set('{}'),
    });
    this.api.getPortalUsers(id).subscribe({
      next: (res) => this.portalUsers.set((res.data as PortalUser[]) || []),
      error: () => this.portalUsers.set([]),
    });
    this.api.getUsers().subscribe({
      next: (res) => this.users.set((res.data as UserOption[]) || []),
      error: () => this.users.set([]),
    });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.message.set('Please fill in all required fields accurately.');
      return;
    }

    const value = this.form.getRawValue() as PortalFormValue;
    const id = this.portalId();
    const request = id
      ? this.api.updatePortal(id, { portal_name: value.portal_name, portal_slug: value.portal_slug, status: value.status })
      : this.api.createPortal(value);

    this.loading.set(true);
    request.subscribe({
      next: () => this.router.navigateByUrl('/portals'),
      error: (err) => {
        this.loading.set(false);
        this.message.set(err?.error?.message || 'Unable to save portal.');
      },
    });
  }

  saveSettings(): void {
    const id = this.portalId();
    if (!id) {
      return;
    }

    try {
      const settings = JSON.parse(this.settingsText()) as Record<string, unknown>;
      this.api.updatePortalSettings(id, settings).subscribe({
        next: () => this.message.set('Portal settings saved successfully.'),
        error: (err) => this.message.set(err?.error?.message || 'Unable to save portal settings.'),
      });
    } catch {
      this.message.set('Portal settings must contain valid JSON.');
    }
  }

  assignUser(): void {
    const id = this.portalId();
    const userId = this.selectedUserId();
    if (!id || !userId) {
      this.message.set('Select a user before assigning portal access.');
      return;
    }

    this.api.assignPortalUser(id, userId).subscribe({
      next: () => {
        this.message.set('User assigned to portal successfully.');
        this.selectedUserId.set(0);
        this.loadPortalAccess(id);
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to assign user to portal.'),
    });
  }

  removeUser(user: PortalUser): void {
    const id = this.portalId();
    if (!id || !user.user_id) {
      return;
    }

    this.api.removePortalUser(id, user.user_id).subscribe({
      next: () => {
        this.message.set('Portal access removed successfully.');
        this.loadPortalAccess(id);
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to remove portal access.'),
    });
  }

  updateSettingsText(value: string): void {
    this.settingsText.set(value);
  }

  updateSelectedUser(value: string): void {
    this.selectedUserId.set(Number(value));
  }

  goBack(): void {
    this.router.navigateByUrl('/portals');
  }
}
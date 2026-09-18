import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { switchMap } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

type AgentRow = { agent_id?: number; agent_name?: string; status?: string };
type CompanyRow = { company_id?: number; company_name?: string };
type ProjectRow = { project_id?: number; project_name?: string };
type UnitRow = {
  unit_id?: number;
  project_id?: number;
  unit_number?: string;
  unit_type?: 'PLOT' | 'FLAT' | 'BUNGALOW';
  size_sqft?: number;
  area_sqft?: number;
  base_price?: number;
  sale_price?: number;
  status?: string;
};

@Component({
  selector: 'app-crm',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './crm.component.html',
  styleUrl: './crm.component.scss',
})
export class CrmComponent implements OnInit {
  private readonly fb = inject(FormBuilder);

  inquiries = signal<unknown[]>([]);
  companies = signal<CompanyRow[]>([]);
  selectedCompanyId = signal<number | undefined>(undefined);
  isSuperAdmin = signal(false);
  agents = signal<AgentRow[]>([]);
  projects = signal<ProjectRow[]>([]);
  units = signal<UnitRow[]>([]);
  message = signal('');

  form = this.fb.group({
    full_name: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required]],
    agent_id: [0, [Validators.required, Validators.min(1)]],
    unit_id: [0, [Validators.required, Validators.min(1)]],
    notes: ['', [Validators.maxLength(1000)]],
    next_followup_date: [''],
  });

  followupForm = this.fb.group({
    inquiry_id: [0, [Validators.required, Validators.min(1)]],
    followup_date: ['', [Validators.required]],
    followup_type: ['CALL', [Validators.required]],
    notes: [''],
    next_followup_date: [''],
  });

  convertForm = this.fb.group({
    inquiry_id: [0, [Validators.required, Validators.min(1)]],
    sale_price: [0, [Validators.required, Validators.min(1)]],
    sale_date: ['', [Validators.required]],
    notes: [''],
  });

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
    private readonly authService: AuthService,
  ) {}

  ngOnInit(): void {
    const superAdmin = this.authService.user()?.role_name === 'SUPER_ADMIN';
    this.isSuperAdmin.set(superAdmin);
    if (superAdmin) {
      this.api.getCompanies().subscribe({
        next: (res) => this.companies.set((res.data as CompanyRow[]) || []),
        error: (err) => this.message.set(err?.error?.message || 'Unable to load companies.'),
      });
      return;
    }
    this.load();
  }

  load(): void {
    const companyId = this.selectedCompanyId();
    if (this.isSuperAdmin() && !companyId) {
      this.inquiries.set([]);
      this.agents.set([]);
      this.projects.set([]);
      this.units.set([]);
      return;
    }
    this.api.getInquiries(companyId).subscribe((res) => this.inquiries.set((res.data as unknown[]) || []));
    this.api.getAgents(companyId).subscribe((res) => this.agents.set((res.data as AgentRow[]) || []));
    this.api.getProjects(companyId).subscribe((res) => this.projects.set((res.data as ProjectRow[]) || []));
    this.api.getUnits(companyId).subscribe((res) => this.units.set((res.data as UnitRow[]) || []));
  }

  selectCompany(companyId: string): void {
    const id = Number(companyId);
    this.selectedCompanyId.set(Number.isInteger(id) && id > 0 ? id : undefined);
    this.form.patchValue({ agent_id: 0, unit_id: 0 });
    this.load();
  }

  projectName(projectId?: number): string {
    return this.projects().find((project) => project.project_id === projectId)?.project_name || 'Project';
  }

  selectedUnit(): UnitRow | undefined {
    const unitId = Number(this.form.controls.unit_id.value);
    return this.units().find((unit) => unit.unit_id === unitId);
  }

  create(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const unit = this.selectedUnit();
    const companyId = this.selectedCompanyId();
    if ((this.isSuperAdmin() && !companyId) || !unit?.unit_id || !unit.project_id || !unit.unit_type || !value.agent_id) {
      this.message.set(this.isSuperAdmin() && !companyId ? 'Select a company first.' : 'Select an agent and unit before creating the inquiry.');
      return;
    }

    const customer = {
      full_name: value.full_name || '',
      email: value.email || '',
      phone: value.phone || '',
      company_id: companyId,
    };

    this.api.createCustomer(customer, companyId).pipe(
      switchMap((customerResponse) => {
        const customerId = Number((customerResponse.data as { customer_id?: number })?.customer_id);
        if (!Number.isInteger(customerId) || customerId < 1) {
          throw new Error('Customer was created without a valid customer ID.');
        }

        return this.api.createInquiry({
          customer_id: customerId,
          unit_id: unit.unit_id || 0,
          project_id: unit.project_id || 0,
          unit_type: unit.unit_type || 'FLAT',
          agent_id: Number(value.agent_id),
          discussion_notes: value.notes || undefined,
          next_followup_date: value.next_followup_date || undefined,
        }, companyId);
      }),
    ).subscribe({
      next: () => {
        this.message.set('Inquiry created successfully.');
        this.form.reset({ full_name: '', email: '', phone: '', agent_id: 0, unit_id: 0, notes: '', next_followup_date: '' });
        this.load();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to create inquiry.'),
    });
  }

  addFollowup(): void {
    if (this.followupForm.invalid) {
      this.followupForm.markAllAsTouched();
      return;
    }

    const value = this.followupForm.getRawValue();
    const inquiryId = Number(value.inquiry_id);
    const payload = {
      followup_date: value.followup_date || '',
      followup_type: (value.followup_type || 'CALL') as 'CALL' | 'VISIT' | 'EMAIL' | 'SMS',
      notes: value.notes || undefined,
      next_followup_date: value.next_followup_date || undefined,
    };

    this.api.addInquiryFollowup(inquiryId, payload).subscribe({
      next: () => {
        this.message.set('Followup added successfully.');
        this.followupForm.reset({ inquiry_id: 0, followup_date: '', followup_type: 'CALL', notes: '', next_followup_date: '' });
        this.load();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to add followup.'),
    });
  }

  convertInquiry(): void {
    if (this.convertForm.invalid) {
      this.convertForm.markAllAsTouched();
      return;
    }

    const value = this.convertForm.getRawValue();
    const inquiryId = Number(value.inquiry_id);
    const payload = {
      sale_price: Number(value.sale_price),
      sale_date: value.sale_date || '',
      notes: value.notes || undefined,
    };

    this.api.convertInquiry(inquiryId, payload).subscribe({
      next: () => {
        this.message.set('Inquiry converted successfully.');
        this.convertForm.reset({ inquiry_id: 0, sale_price: 0, sale_date: '', notes: '' });
        this.load();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to convert inquiry.'),
    });
  }

  goBack(): void {
    this.router.navigateByUrl('/crm');
  }
}

import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

type CompanyOption = {
  company_id?: number;
  company_name?: string;
};

type ProjectFormValue = {
  company_id?: number | null;
  project_name?: string | null;
  project_type?: 'FLAT' | 'PLOT' | null;
  location?: string | null;
  description?: string | null;
  total_units?: number | null;
  start_date?: string | null;
  expected_completion?: string | null;
};

@Component({
  selector: 'app-project-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './project-form.component.html',
  styleUrl: './project-form.component.scss',
})
export class ProjectFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);

  projectId = signal<number | null>(null);
  companies = signal<CompanyOption[]>([]);
  loading = signal(false);
  message = signal('');
  isSuperAdmin = computed(() => this.authService.user()?.role_name === 'SUPER_ADMIN');

  form = this.fb.group({
    company_id: [0, [Validators.required, Validators.min(1)]],
    project_name: ['', [Validators.required]],
    project_type: ['FLAT' as 'FLAT' | 'PLOT', [Validators.required]],
    location: ['', [Validators.required]],
    description: [''],
    total_units: [1, [Validators.required, Validators.min(1)]],
    start_date: ['', [Validators.required]],
    expected_completion: ['', [Validators.required]],
  });

  constructor(
    private readonly api: ApiService,
    private readonly authService: AuthService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.loadCompanies();
    this.applyCompanyContext();

    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id) {
      this.projectId.set(id);
      this.loading.set(true);
      this.api.getProject(id).subscribe({
        next: (res) => {
          const row = (res.data as ProjectFormValue) || {};
          this.form.patchValue({
            company_id: row.company_id || this.form.getRawValue().company_id || 0,
            project_name: row.project_name || '',
            project_type: row.project_type === 'PLOT' ? 'PLOT' : 'FLAT',
            location: row.location || '',
            description: row.description || '',
            total_units: row.total_units || 1,
            start_date: this.toDateInputValue(row.start_date),
            expected_completion: this.toDateInputValue(row.expected_completion),
          });
          this.loading.set(false);
        },
        error: (err) => {
          this.message.set(err?.error?.message || 'Unable to load project.');
          this.loading.set(false);
        },
      });
    }
  }

  private loadCompanies(): void {
    if (!this.isSuperAdmin()) {
      return;
    }

    this.api.getCompanies().subscribe({
      next: (res) => this.companies.set((res.data as CompanyOption[]) || []),
      error: () => this.companies.set([]),
    });
  }

  private applyCompanyContext(): void {
    const activeCompany = this.authService.activeCompany();
    const user = this.authService.user();
    const companyId = activeCompany?.company_id || user?.company_id || 0;

    this.form.patchValue({ company_id: companyId });

    if (!this.isSuperAdmin()) {
      this.form.controls.company_id.disable({ emitEvent: false });
    }
  }

  private toDateInputValue(value: string | null | undefined): string {
    return value ? value.slice(0, 10) : '';
  }

  companyName(companyId: number | null | undefined): string {
    if (!companyId) {
      return '';
    }

    return this.companies().find((company) => company.company_id === companyId)?.company_name || '';
  }

  save(): void {
    this.message.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.message.set('Please fill in all required fields accurately.');
      return;
    }

    const id = this.projectId();
    const raw = this.form.getRawValue();
    const activeCompanyId = this.authService.activeCompany()?.company_id;
    const userCompanyId = this.authService.user()?.company_id;
    const resolvedCompanyId = raw.company_id || activeCompanyId || userCompanyId || undefined;

    const payload: ProjectFormValue = {
      ...raw,
      company_id: resolvedCompanyId,
    };

    const request = id
      ? this.api.updateProject(id, payload as any, resolvedCompanyId)
      : this.api.createProject(payload as any, resolvedCompanyId);

    this.loading.set(true);
    request.subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigateByUrl('/projects');
      },
      error: (err) => {
        this.loading.set(false);
        const errMsg = err?.error?.message || err?.message || 'Unable to save project.';
        this.message.set(typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg));
      },
    });
  }

  goBack(): void {
    this.router.navigateByUrl('/projects');
  }
}

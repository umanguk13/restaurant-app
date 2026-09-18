import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-company-admin',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './company-admin.component.html',
  styleUrl: './company-admin.component.scss',
})
export class CompanyAdminComponent implements OnInit {
  private readonly fb = inject(FormBuilder);

  units = signal<unknown[]>([]);
  message = signal('');

  unitForm = this.fb.group({
    unit_number: ['', [Validators.required]],
    unit_type: ['FLAT', [Validators.required]],
    project_id: [0, [Validators.required, Validators.min(1)]],
    size_sqft: [0, [Validators.required, Validators.min(1)]],
    base_price: [0, [Validators.required, Validators.min(1)]],
  });

  unitDetailsForm = this.fb.group({
    unit_id: [0, [Validators.required, Validators.min(1)]],
    bhk: [0],
    bathrooms: [0],
    parking_spaces: [0],
    floor_number: [0],
    amenities: [''],
  });

  unitStatusForm = this.fb.group({
    unit_id: [0, [Validators.required, Validators.min(1)]],
    status: ['AVAILABLE', [Validators.required]],
  });

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.api.getUnits().subscribe((res) => this.units.set((res.data as unknown[]) || []));
  }

  createUnit(): void {
    if (this.unitForm.invalid) {
      this.unitForm.markAllAsTouched();
      return;
    }

    const value = this.unitForm.getRawValue();
    const payload = {
      unit_number: value.unit_number || '',
      unit_type: (value.unit_type || 'FLAT') as 'FLAT' | 'PLOT',
      project_id: Number(value.project_id),
      size_sqft: Number(value.size_sqft),
      base_price: Number(value.base_price),
    };

    this.api.createUnit(payload).subscribe({
      next: () => {
        this.message.set('Unit created successfully.');
        this.unitForm.reset({ unit_number: '', unit_type: 'FLAT', project_id: 0, size_sqft: 0, base_price: 0 });
        this.reload();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to create unit.'),
    });
  }

  addUnitDetails(): void {
    if (this.unitDetailsForm.invalid) {
      this.unitDetailsForm.markAllAsTouched();
      return;
    }

    const value = this.unitDetailsForm.getRawValue();
    const payload = {
      bhk: Number(value.bhk) || undefined,
      bathrooms: Number(value.bathrooms) || undefined,
      parking_spaces: Number(value.parking_spaces) || undefined,
      floor_number: Number(value.floor_number) || undefined,
      amenities: value.amenities || undefined,
    };

    this.api.addUnitDetails(Number(value.unit_id), payload).subscribe({
      next: () => {
        this.message.set('Unit details added successfully.');
        this.unitDetailsForm.reset({ unit_id: 0, bhk: 0, bathrooms: 0, parking_spaces: 0, floor_number: 0, amenities: '' });
        this.reload();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to add unit details.'),
    });
  }

  updateUnitStatus(): void {
    if (this.unitStatusForm.invalid) {
      this.unitStatusForm.markAllAsTouched();
      return;
    }

    const value = this.unitStatusForm.getRawValue();
    this.api.updateUnitStatus(Number(value.unit_id), value.status || 'AVAILABLE').subscribe({
      next: () => {
        this.message.set('Unit status updated successfully.');
        this.reload();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to update unit status.'),
    });
  }

  goBack(): void {
    this.router.navigateByUrl('/company-admin');
  }
}

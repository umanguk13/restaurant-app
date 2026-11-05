import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { ApiService } from '../../core/services/api.service';

type ProjectRow = { project_id?: number; project_name?: string };
type UnitRow = {
  unit_id?: number;
  project_id?: number;
  unit_number?: string;
  unit_type?: string;
  area_sqft?: number;
  size_sqft?: number;
  base_price?: number;
  sale_price?: number;
  status?: string;
  bhk?: number;
  bathrooms?: number;
  parking_spaces?: number;
  floor_number?: number;
  amenities?: string;
};

@Component({
  selector: 'app-project-units',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './project-units.component.html',
  styleUrl: './project-units.component.scss',
})
export class ProjectUnitsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  project = signal<ProjectRow | null>(null);
  units = signal<UnitRow[]>([]);
  selectedUnit = signal<UnitRow | null>(null);
  message = signal('');
  unitDetailsForm = this.fb.group({
    unit_number: ['', [Validators.required]], area_sqft: [1, [Validators.required, Validators.min(1)]],
    size_sqft: [1, [Validators.required, Validators.min(1)]], base_price: [0, [Validators.required, Validators.min(0)]],
    sale_price: [0, [Validators.required, Validators.min(0)]], bhk: [0], bathrooms: [0], parking_spaces: [0], floor_number: [0], amenities: [''],
  });

  ngOnInit(): void {
    const projectId = Number(this.route.snapshot.paramMap.get('id'));
    this.api.getProject(projectId).subscribe((res) => this.project.set((res.data as ProjectRow) || null));
    this.api.getUnits().subscribe((res) => this.units.set(((res.data as UnitRow[]) || []).filter((unit) => unit.project_id === projectId)));
  }

  backToProjects(): void { this.router.navigateByUrl('/projects'); }

  editUnit(unit: UnitRow): void {
    this.selectedUnit.set(unit);
    this.unitDetailsForm.patchValue({ unit_number: unit.unit_number || '', area_sqft: unit.area_sqft || 1, size_sqft: unit.size_sqft || 1, base_price: unit.base_price || 0, sale_price: unit.sale_price || 0, bhk: unit.bhk || 0, bathrooms: unit.bathrooms || 0, parking_spaces: unit.parking_spaces || 0, floor_number: unit.floor_number || 0, amenities: unit.amenities || '' });
  }

  saveUnitDetails(): void {
    const unit = this.selectedUnit();
    if (!unit?.unit_id || this.unitDetailsForm.invalid) { this.unitDetailsForm.markAllAsTouched(); return; }
    const value = this.unitDetailsForm.getRawValue();
    const requests = [this.api.updateUnitDetails(unit.unit_id, { unit_number: value.unit_number || '', area_sqft: unit.unit_type === 'PLOT' ? undefined : Number(value.area_sqft), size_sqft: Number(value.size_sqft), base_price: Number(value.base_price), sale_price: Number(value.sale_price) })];
    if (unit.unit_type !== 'PLOT') requests.push(this.api.addUnitDetails(unit.unit_id, { bhk: Number(value.bhk) || undefined, bathrooms: Number(value.bathrooms) || undefined, parking_spaces: Number(value.parking_spaces) || undefined, floor_number: Number(value.floor_number) || undefined, amenities: value.amenities || undefined }));
    forkJoin(requests).subscribe({ next: () => { this.message.set('Unit details updated successfully.'); this.selectedUnit.set(null); this.ngOnInit(); }, error: (err) => this.message.set(err?.error?.message || 'Unable to update unit details.') });
  }
}
import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ProcurementService, Supplier } from '../procurement/procurement.service';

@Component({
  selector: 'app-suppliers',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './suppliers.component.html',
  styleUrl: './suppliers.component.scss',
})
export class SuppliersComponent {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly procurementService = new ProcurementService();

  readonly suppliers = this.procurementService.suppliers;
  readonly searchTerm = signal('');
  readonly supplierId = signal<string | null>(this.route.snapshot.paramMap.get('id'));
  readonly selectedSupplier = computed(() => this.supplierId() ? this.procurementService.getSupplierById(this.supplierId()!) ?? null : null);
  readonly filteredSuppliers = computed(() => {
    const query = this.searchTerm().trim().toLowerCase();
    return this.suppliers().filter((supplier) => !query || [supplier.name, supplier.contactPerson, supplier.email, supplier.phone, supplier.gstNumber].join(' ').toLowerCase().includes(query));
  });
  readonly isCreate = this.route.snapshot.routeConfig?.path?.includes('new') ?? false;
  readonly isEdit = this.route.snapshot.routeConfig?.path?.includes('edit') ?? false;
  readonly title = computed(() => this.isCreate ? 'Create Supplier' : this.isEdit ? 'Edit Supplier' : 'Supplier Details');
  readonly description = computed(() => this.isCreate ? 'Create a supplier record in frontend state.' : this.isEdit ? 'Update the selected supplier record.' : 'Review supplier contact and tax details.');

  form = this.fb.group({
    name: ['', [Validators.required]],
    contactPerson: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required]],
    address: ['', [Validators.required]],
    gstNumber: [''],
    status: ['ACTIVE' as const, [Validators.required]],
    category: ['', [Validators.required]],
  });

  constructor() {
    const supplier = this.selectedSupplier();
    if (supplier) {
      this.form.patchValue({
        name: supplier.name,
        contactPerson: supplier.contactPerson,
        email: supplier.email,
        phone: supplier.phone,
        address: supplier.address,
        gstNumber: supplier.gstNumber,
        status: supplier.status,
        category: supplier.category,
      } as any);
    }
  }

  openCreate(): void { this.router.navigateByUrl('/suppliers/new'); }
  openDetail(supplier: Supplier): void { this.router.navigateByUrl(`/suppliers/${supplier.id}`); }
  openEdit(supplier: Supplier): void { this.router.navigateByUrl(`/suppliers/${supplier.id}/edit`); }
  back(): void { this.router.navigateByUrl('/suppliers'); }

  remove(supplier: Supplier): void {
    this.procurementService.deleteSupplier(supplier.id);
    if (this.supplierId() === supplier.id) {
      this.back();
    }
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const existing = this.selectedSupplier();
    const payload: Supplier = {
      id: existing?.id ?? `supplier-${Date.now()}`,
      name: value.name ?? '',
      contactPerson: value.contactPerson ?? '',
      email: value.email ?? '',
      phone: value.phone ?? '',
      address: value.address ?? '',
      gstNumber: value.gstNumber ?? '',
      status: value.status ?? 'ACTIVE',
      active: (value.status ?? 'ACTIVE') === 'ACTIVE',
      category: value.category ?? '',
      suppliedCategories: [value.category ?? ''],
      openPoCount: existing?.openPoCount ?? 0,
      lastOrderDate: existing?.lastOrderDate ?? new Date().toISOString().slice(0, 10),
    };

    if (existing) {
      this.procurementService.updateSupplier(existing.id, payload);
    } else {
      this.procurementService.createSupplier(payload);
    }

    this.back();
  }
}

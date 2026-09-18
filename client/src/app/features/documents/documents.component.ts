import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-documents',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './documents.component.html',
  styleUrl: './documents.component.scss',
})
export class DocumentsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);

  documents = signal<unknown[]>([]);
  message = signal('');

  form = this.fb.group({
    document_name: ['', [Validators.required]],
    document_type: ['AGREEMENT', [Validators.required]],
    sale_id: [0],
    file_url: ['', [Validators.required]],
    notes: [''],
  });

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.api.getDocuments().subscribe((res) => this.documents.set((res.data as unknown[]) || []));
  }

  create(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const payload = {
      document_name: value.document_name || '',
      document_type: (value.document_type || 'AGREEMENT') as any,
      sale_id: value.sale_id ? Number(value.sale_id) : undefined,
      file_url: value.file_url || '',
      notes: value.notes || undefined,
    };

    this.api.createDocument(payload).subscribe({
      next: () => {
        this.message.set('Document uploaded successfully.');
        this.form.reset({ document_name: '', document_type: 'AGREEMENT', sale_id: 0, file_url: '', notes: '' });
        this.reload();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to upload document.'),
    });
  }

  goBack(): void {
    this.router.navigateByUrl('/documents');
  }
}

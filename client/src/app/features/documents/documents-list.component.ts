import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

type DocumentRow = { document_id?: number; sale_id?: number; document_name?: string; document_type?: string; document_url?: string; notes?: string; created_at?: string };

@Component({
  selector: 'app-documents-list',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './documents-list.component.html',
  styleUrl: './documents-list.component.scss',
})
export class DocumentsListComponent implements OnInit {
  documents = signal<DocumentRow[]>([]);

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.api.getDocuments().subscribe((res) => this.documents.set((res.data as DocumentRow[]) || []));
  }

  openManage(): void {
    this.router.navigateByUrl('/documents/manage');
  }
}
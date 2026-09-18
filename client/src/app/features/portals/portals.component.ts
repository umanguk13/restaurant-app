import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

type PortalRow = {
  portal_id?: number;
  company_name?: string;
  portal_name?: string;
  portal_slug?: string;
  status?: string;
};

@Component({
  selector: 'app-portals',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './portals.component.html',
  styleUrl: './portals.component.scss',
})
export class PortalsComponent implements OnInit {
  portals = signal<PortalRow[]>([]);
  message = signal('');

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.getPortals().subscribe({
      next: (res) => this.portals.set((res.data as PortalRow[]) || []),
      error: (err) => this.message.set(err?.error?.message || 'Unable to load portals.'),
    });
  }

  openCreate(): void {
    this.router.navigateByUrl('/portals/new');
  }

  openEdit(portal: PortalRow): void {
    if (portal.portal_id) {
      this.router.navigateByUrl(`/portals/${portal.portal_id}/edit`);
    }
  }

  updateStatus(portal: PortalRow, status: 'ACTIVE' | 'INACTIVE'): void {
    if (!portal.portal_id) {
      return;
    }

    this.api.updatePortalStatus(portal.portal_id, status).subscribe({
      next: () => {
        this.message.set('Portal status updated successfully.');
        this.load();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to update portal status.'),
    });
  }

  remove(portal: PortalRow): void {
    if (!portal.portal_id) {
      return;
    }

    this.api.deletePortal(portal.portal_id).subscribe({
      next: () => {
        this.message.set('Portal deleted successfully.');
        this.load();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to delete portal.'),
    });
  }
}
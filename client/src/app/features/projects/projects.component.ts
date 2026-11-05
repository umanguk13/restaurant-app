import { Component, OnInit, computed, effect, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

type ProjectRow = {
  project_id?: number;
  company_id?: number;
  company_name?: string;
  project_name?: string;
  project_type?: string;
  location?: string;
  description?: string;
  total_units?: number;
  start_date?: string;
  expected_completion?: string;
};

@Component({
  selector: 'app-projects',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './projects.component.html',
  styleUrl: './projects.component.scss',
})
export class ProjectsComponent implements OnInit {
  private readonly pageSize = 10;

  projects = signal<ProjectRow[]>([]);
  message = signal('');
  searchTerm = signal('');
  currentPage = signal(1);

  filteredProjects = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const rows = this.projects();
    if (!term) {
      return rows;
    }

    return rows.filter((row) =>
      [
        row.project_id,
        row.company_name,
        row.project_name,
        row.location,
        row.description,
        row.total_units,
      ]
        .join(' ')
        .toLowerCase()
        .includes(term)
    );
  });

  totalPages = computed(() => Math.max(1, Math.ceil(this.filteredProjects().length / this.pageSize)));

  paginatedProjects = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.filteredProjects().slice(start, start + this.pageSize);
  });

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
  ) {}

  private readonly keepPageInRange = effect(() => {
    const pages = this.totalPages();
    const page = this.currentPage();
    if (page > pages) {
      this.currentPage.set(pages);
    }
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.getProjects().subscribe((res) => this.projects.set((res.data as ProjectRow[]) || []));
  }

  onSearch(term: string): void {
    this.searchTerm.set(term);
    this.currentPage.set(1);
  }

  previousPage(): void {
    this.currentPage.update((value) => Math.max(1, value - 1));
  }

  nextPage(): void {
    this.currentPage.update((value) => Math.min(this.totalPages(), value + 1));
  }

  pageNumbers(): number[] {
    const pages = this.totalPages();
    if (pages <= 7) {
      return Array.from({ length: pages }, (_, index) => index + 1);
    }

    const current = this.currentPage();
    const start = Math.max(1, current - 2);
    const end = Math.min(pages, start + 4);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  }

  goToPage(page: number): void {
    this.currentPage.set(page);
  }

  openCreate(): void {
    this.router.navigateByUrl('/projects/new');
  }

  openEdit(row: ProjectRow): void {
    if (!row.project_id) {
      return;
    }
    this.router.navigateByUrl(`/projects/${row.project_id}/edit`);
  }

  selectProject(row: ProjectRow): void {
    if (row.project_id) {
      this.router.navigateByUrl(`/projects/${row.project_id}/units`);
    }
  }

  remove(row: ProjectRow): void {
    if (!row.project_id) {
      return;
    }

    this.api.deleteProject(row.project_id).subscribe({
      next: () => {
        this.message.set('Project deleted successfully.');
        this.load();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to delete project.'),
    });
  }
}

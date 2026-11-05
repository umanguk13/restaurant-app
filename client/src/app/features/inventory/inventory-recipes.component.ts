import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { normalizeApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { InventoryRecipesService, Recipe, RecipeInput, RecipePreview, RecipeUnit } from './inventory-recipes.service';

interface ComponentDraft {
  inventoryItemId: string;
  quantity: string;
  unitId: string;
  wastePercent: string;
  notes: string;
}

@Component({
  selector: 'app-inventory-recipes',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './inventory-recipes.component.html',
  styleUrl: './inventory-recipes.component.scss',
})
export class InventoryRecipesComponent {
  private readonly tenant = inject(TenantContextService);
  private readonly capabilities = inject(CapabilityService);
  private readonly api = inject(InventoryRecipesService);
  private contextGeneration = 0;
  private listGeneration = 0;
  private detailGeneration = 0;
  private actionGeneration = 0;

  readonly recipes = signal<Recipe[]>([]);
  readonly selectedDetail = signal<Recipe | null>(null);
  readonly selectedRecipe = computed(() => this.selectedDetail() ??
    this.recipes().find((recipe) => recipe.id === this.selectedId()) ?? null);
  readonly units = signal<RecipeUnit[]>([]);
  readonly selectedId = signal('');
  readonly page = signal(1);
  readonly total = signal(0);
  readonly totalPages = signal(1);
  readonly search = signal('');
  readonly statusFilter = signal<'ALL' | Recipe['status']>('ALL');
  readonly listLoading = signal(false);
  readonly menuItemId = signal('');
  readonly name = signal('');
  readonly description = signal('');
  readonly yieldQuantity = signal('1');
  readonly yieldUnitId = signal('');
  readonly components = signal<ComponentDraft[]>([this.newComponent()]);
  readonly previewQuantity = signal('1');
  readonly previewResult = signal<RecipePreview | null>(null);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly authorizationLoading = this.capabilities.loading;
  readonly canRead = () => this.capabilities.can({ domain: 'inventory-recipes', action: 'READ', scope: 'OUTLET' });
  readonly canManage = () => this.capabilities.can({ domain: 'inventory-recipes', action: 'MANAGE', scope: 'OUTLET' });
  readonly canPreview = () => this.capabilities.can({ domain: 'inventory-recipes', action: 'PREVIEW', scope: 'OUTLET' });

  constructor() {
    effect(() => {
      this.tenant.context();
      this.contextGeneration += 1;
      this.listGeneration += 1;
      this.detailGeneration += 1;
      this.actionGeneration += 1;
      this.busy.set(false);
      this.listLoading.set(false);
      this.selectedId.set('');
      this.selectedDetail.set(null);
      this.menuItemId.set('');
      this.name.set('');
      this.description.set('');
      this.yieldQuantity.set('1');
      this.yieldUnitId.set('');
      this.components.set([this.newComponent()]);
      this.previewResult.set(null);
      this.error.set(null);
      this.notice.set(null);
    });
    effect(() => {
      this.tenant.context();
      this.capabilities.capabilities();
      if (this.capabilities.loading()) return;
      if (!this.canRead()) {
        this.recipes.set([]);
        this.units.set([]);
        this.listLoading.set(false);
        this.busy.set(false);
        this.selectedId.set('');
        this.selectedDetail.set(null);
        this.menuItemId.set('');
        this.name.set('');
        this.description.set('');
        this.yieldQuantity.set('1');
        this.yieldUnitId.set('');
        this.components.set([this.newComponent()]);
        this.previewResult.set(null);
        this.error.set(null);
        this.notice.set(null);
        return;
      }
      if (!this.canPreview()) this.previewResult.set(null);
      const contextGeneration = this.contextGeneration;
      untracked(() => {
        this.load();
        this.api.units().subscribe({
          next: (result) => {
            if (contextGeneration !== this.contextGeneration) return;
            this.units.set(result.data);
            if (!this.yieldUnitId() && result.data[0]) this.yieldUnitId.set(result.data[0].id);
          },
          error: (error: unknown) => {
            if (contextGeneration === this.contextGeneration) this.error.set(normalizeApiError(error).userMessage);
          },
        });
      });
    });
  }

  private newComponent(): ComponentDraft {
    return { inventoryItemId: '', quantity: '', unitId: '', wastePercent: '0', notes: '' };
  }

  load(page = 1): void {
    if (!this.canRead()) {
      this.recipes.set([]);
      this.units.set([]);
      this.selectedDetail.set(null);
      this.total.set(0);
      this.totalPages.set(1);
      return;
    }
    const contextGeneration = this.contextGeneration;
    const generation = ++this.listGeneration;
    const selectedStatus = this.statusFilter();
    this.page.set(page);
    this.listLoading.set(true);
    this.api.list({
      page,
      pageSize: 20,
      ...(this.search().trim() ? { search: this.search().trim() } : {}),
      ...(selectedStatus !== 'ALL' ? { status: selectedStatus } : {}),
    }).subscribe({
      next: (result) => {
        if (generation !== this.listGeneration || contextGeneration !== this.contextGeneration) return;
        this.recipes.set(result.data);
        this.page.set(result.pagination.page);
        this.total.set(result.pagination.total);
        this.totalPages.set(Math.max(result.pagination.totalPages, 1));
        this.listLoading.set(false);
      },
      error: (error: unknown) => {
        if (generation !== this.listGeneration || contextGeneration !== this.contextGeneration) return;
        this.error.set(normalizeApiError(error).userMessage);
        this.listLoading.set(false);
      },
    });
  }

  select(recipe: Recipe): void {
    const contextGeneration = this.contextGeneration;
    const generation = ++this.detailGeneration;
    this.actionGeneration += 1;
    this.busy.set(true);
    this.previewResult.set(null);
    this.error.set(null);
    this.api.get(recipe.id).subscribe({
      next: (response) => {
        if (generation !== this.detailGeneration || contextGeneration !== this.contextGeneration) return;
        const value = response.data;
        this.selectedDetail.set(value);
        this.selectedId.set(value.id);
        this.menuItemId.set(value.menuItemId);
        this.name.set(value.name);
        this.description.set(value.description ?? '');
        this.yieldQuantity.set(value.yieldQuantity);
        this.yieldUnitId.set(value.yieldUnit.id);
        this.components.set((value.components ?? []).map((component) => ({
          inventoryItemId: component.inventoryItemId,
          quantity: component.quantity,
          unitId: component.unit.id,
          wastePercent: component.wastePercent,
          notes: component.notes ?? '',
        })));
        this.previewResult.set(null);
        this.busy.set(false);
      },
      error: (error: unknown) => {
        if (generation !== this.detailGeneration || contextGeneration !== this.contextGeneration) return;
        this.error.set(normalizeApiError(error).userMessage);
        this.busy.set(false);
      },
    });
  }

  addComponent(): void {
    if (this.components().length < 100) this.components.update((items) => [...items, this.newComponent()]);
  }

  removeComponent(index: number): void {
    this.components.update((items) => items.filter((_item, current) => current !== index));
  }

  updateComponent(index: number, key: keyof ComponentDraft, value: string | number): void {
    this.components.update((items) => items.map((item, current) => current === index
      ? { ...item, [key]: String(value) }
      : item));
  }

  setYieldQuantity(value: string | number): void {
    this.yieldQuantity.set(String(value));
  }

  setPreviewQuantity(value: string | number): void {
    this.previewQuantity.set(String(value));
  }

  clear(): void {
    this.detailGeneration += 1;
    this.actionGeneration += 1;
    this.busy.set(false);
    this.selectedId.set('');
    this.selectedDetail.set(null);
    this.menuItemId.set('');
    this.name.set('');
    this.description.set('');
    this.yieldQuantity.set('1');
    this.yieldUnitId.set(this.units()[0]?.id ?? '');
    this.components.set([this.newComponent()]);
    this.previewResult.set(null);
    this.error.set(null);
    this.notice.set(null);
  }

  applyFilters(): void {
    this.detailGeneration += 1;
    this.actionGeneration += 1;
    this.busy.set(false);
    this.selectedId.set('');
    this.selectedDetail.set(null);
    this.previewResult.set(null);
    this.load(1);
  }

  save(): void {
    if (!this.canManage() || this.busy()) return;
    const input: RecipeInput = {
      menuItemId: this.menuItemId().trim(),
      name: this.name().trim(),
      description: this.description().trim() || null,
      yieldQuantity: this.yieldQuantity(),
      yieldUnitId: this.yieldUnitId(),
      components: this.components().map((component) => ({
        ...component,
        inventoryItemId: component.inventoryItemId.trim(),
        notes: component.notes.trim() || null,
      })),
    };
    this.submit((id) => id ? this.api.update(id, input) : this.api.create(input), 'Draft saved.');
  }

  activate(recipe: Recipe): void {
    if (!this.canManage() || this.busy()) return;
    this.submit(() => this.api.activate(recipe.id), 'Recipe activated.');
  }

  archive(recipe: Recipe): void {
    if (!this.canManage() || this.busy()) return;
    this.submit(() => this.api.archive(recipe.id), 'Recipe archived.');
  }

  preview(recipe: Recipe): void {
    if (!this.canPreview() || this.busy()) return;
    const contextGeneration = this.contextGeneration;
    const generation = ++this.actionGeneration;
    this.busy.set(true);
    this.error.set(null);
    this.api.preview(recipe.id, this.previewQuantity()).subscribe({
      next: (response) => {
        if (generation !== this.actionGeneration || contextGeneration !== this.contextGeneration) return;
        this.previewResult.set(response.data);
        this.busy.set(false);
      },
      error: (error: unknown) => {
        if (generation !== this.actionGeneration || contextGeneration !== this.contextGeneration) return;
        this.error.set(normalizeApiError(error).userMessage);
        this.busy.set(false);
      },
    });
  }

  private submit(
    request: (id: string) => ReturnType<InventoryRecipesService['create']>,
    message: string,
  ): void {
    const contextGeneration = this.contextGeneration;
    const generation = ++this.actionGeneration;
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    request(this.selectedId()).subscribe({
      next: (response) => {
        if (generation !== this.actionGeneration || contextGeneration !== this.contextGeneration) return;
        this.selectedDetail.set(response.data);
        this.selectedId.set(response.data.id);
        this.notice.set(message);
        this.busy.set(false);
        this.load(this.page());
      },
      error: (error: unknown) => {
        if (generation !== this.actionGeneration || contextGeneration !== this.contextGeneration) return;
        this.error.set(normalizeApiError(error).userMessage);
        this.busy.set(false);
      },
    });
  }
}

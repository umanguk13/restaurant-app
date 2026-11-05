import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { SettingsScope, SettingsService, ResolvedSetting } from './settings.service';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent {
  private readonly settingsService = inject(SettingsService);
  private readonly context = inject(TenantContextService);
  private readonly destroyRef = inject(DestroyRef);

  readonly scope = computed<SettingsScope | null>(() => {
    const current = this.context.context();
    if (current.outletId) return { scopeType: 'OUTLET', scopeId: current.outletId };
    if (current.restaurantId) return { scopeType: 'RESTAURANT', scopeId: current.restaurantId };
    if (current.workspaceId) return { scopeType: 'WORKSPACE', scopeId: current.workspaceId };
    if (current.organizationId) return { scopeType: 'ORGANIZATION', scopeId: current.organizationId };
    return null;
  });
  readonly settings = signal<ResolvedSetting[]>([]);
  readonly loading = signal(false);
  readonly loadFailed = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly savingKey = signal<string | null>(null);
  private loadRequest: Subscription | null = null;

  constructor() {
    this.context.contextChanged$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.load());
    this.load();
  }

  load(preserveError = false): void {
    this.loadRequest?.unsubscribe();
    const scope = this.scope();
    this.settings.set([]);
    this.loadFailed.set(false);
    if (!preserveError) this.error.set(null);
    this.notice.set(null);
    if (!scope) {
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.loadRequest = this.settingsService.list(scope)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.settings.set(response.data);
          this.loading.set(false);
          this.loadFailed.set(false);
        },
        error: (error: unknown) => {
          this.error.set(this.errorMessage(error));
          this.loading.set(false);
          this.loadFailed.set(true);
        },
      });
  }

  saveSetting(setting: ResolvedSetting, event: Event): void {
    const scope = this.scope();
    if (!scope || this.savingKey()) return;
    const enabled = (event.target as HTMLInputElement).checked;
    if (!window.confirm(`${enabled ? 'Allow' : 'Disable'} ${setting.definition.label.toLowerCase()} at this scope?`)) {
      this.load();
      return;
    }

    this.persist(scope, setting.definition.key, () => this.settingsService.update(scope, setting.definition.key, enabled), `${setting.definition.label} updated.`);
  }

  resetSetting(setting: ResolvedSetting): void {
    const scope = this.scope();
    if (!scope || this.savingKey() || !setting.isOverridden) return;
    if (!window.confirm(`Remove the ${setting.definition.label.toLowerCase()} override and use the inherited value?`)) return;
    this.persist(scope, setting.definition.key, () => this.settingsService.reset(scope, setting.definition.key), `${setting.definition.label} override removed.`);
  }

  statusLabel(setting: ResolvedSetting): string {
    if (setting.isRestrictedByAncestor) return 'Restricted by parent scope';
    if (setting.isOverridden) return 'Configured here';
    if (setting.sourceScope) return `Inherited from ${setting.sourceScope.scopeType.toLowerCase()}`;
    return 'No additional restriction';
  }

  private persist(
    scope: SettingsScope,
    key: string,
    request: () => ReturnType<SettingsService['update']>,
    successMessage: string,
  ): void {
    this.savingKey.set(key);
    this.error.set(null);
    this.notice.set(null);
    request()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (this.scopeKey(this.scope()) === this.scopeKey(scope)) {
            this.settings.set(response.data);
            this.notice.set(successMessage);
          }
          this.savingKey.set(null);
        },
        error: (error: unknown) => {
          const currentScope = this.scopeKey(this.scope()) === this.scopeKey(scope);
          if (currentScope) this.error.set(this.errorMessage(error));
          this.savingKey.set(null);
          if (currentScope) this.load(true);
        },
      });
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'Settings could not be loaded or saved.';
  }

  private scopeKey(scope: SettingsScope | null): string | null {
    return scope ? `${scope.scopeType}:${scope.scopeId}` : null;
  }
}

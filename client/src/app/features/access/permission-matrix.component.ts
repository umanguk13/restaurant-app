import { CommonModule } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { AccessScope } from './access-api.service';

export interface PermissionMatrixEntry {
  id: string;
  domain: string;
  action: string;
  scope: AccessScope;
  checked: boolean;
  disabled: boolean;
}

export interface PermissionMatrixChange {
  ids: string[];
  checked: boolean;
}

const scopes: AccessScope[] = ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'];

@Component({
  selector: 'app-permission-matrix',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './permission-matrix.component.html',
  styleUrl: './permission-matrix.component.scss',
})
export class PermissionMatrixComponent {
  readonly entries = input.required<PermissionMatrixEntry[]>();
  readonly readOnly = input(true);
  readonly permissionChange = output<PermissionMatrixChange>();
  readonly columns = [
    { action: 'READ', label: 'View' },
    { action: 'UPDATE', label: 'Edit' },
    { action: 'CREATE', label: 'Create' },
    { action: 'DELETE', label: 'Delete' },
  ];
  readonly rows = computed(() => {
    const groups = new Map<string, PermissionMatrixEntry[]>();
    for (const entry of this.entries()) {
      const key = `${entry.domain}:${entry.scope}`;
      const group = groups.get(key) ?? [];
      group.push(entry);
      groups.set(key, group);
    }
    return [...groups.entries()].map(([key, entries]) => ({
      key,
      domain: entries[0].domain,
      label: this.label(entries[0].domain),
      scope: entries[0].scope,
      entries,
      cells: this.columns.map((column) => entries.find((entry) => entry.action.toUpperCase() === column.action)),
      other: entries.filter((entry) => !this.columns.some((column) => column.action === entry.action.toUpperCase()))
        .sort((left, right) => left.action.localeCompare(right.action)),
      allChecked: entries.every((entry) => entry.checked),
      allDisabled: entries.some((entry) => entry.disabled),
    })).sort((left, right) =>
      left.label.localeCompare(right.label) || scopes.indexOf(left.scope) - scopes.indexOf(right.scope));
  });
  readonly hasOtherActions = computed(() => this.rows().some((row) => row.other.length > 0));

  label(value: string): string {
    return value.toLowerCase().replace(/[-_]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  toggle(entries: PermissionMatrixEntry[], checked: boolean): void {
    if (this.readOnly() || entries.some((entry) => entry.disabled)) return;
    this.permissionChange.emit({ ids: entries.map((entry) => entry.id), checked });
  }
}

import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-inventory-crud',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './inventory-crud.component.html',
  styleUrl: './inventory-crud.component.scss',
})
export class InventoryCrudComponent {
  private readonly router = inject(Router);

  constructor() {
    void this.router.navigateByUrl('/inventory', { replaceUrl: true });
  }
}

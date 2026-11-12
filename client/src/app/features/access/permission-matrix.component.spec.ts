import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PermissionMatrixComponent, PermissionMatrixEntry } from './permission-matrix.component';

describe('PermissionMatrixComponent', () => {
  let fixture: ComponentFixture<PermissionMatrixComponent>;
  const entries: PermissionMatrixEntry[] = [
    { id: 'read', domain: 'orders', action: 'READ', scope: 'RESTAURANT', checked: true, disabled: false },
    { id: 'edit', domain: 'orders', action: 'UPDATE', scope: 'RESTAURANT', checked: false, disabled: false },
    { id: 'place', domain: 'orders', action: 'PLACE', scope: 'RESTAURANT', checked: false, disabled: false },
    { id: 'outlet', domain: 'orders', action: 'READ', scope: 'OUTLET', checked: false, disabled: false },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [PermissionMatrixComponent] });
    fixture = TestBed.createComponent(PermissionMatrixComponent);
    fixture.componentRef.setInput('entries', entries);
    fixture.detectChanges();
  });

  function button(label: string): HTMLButtonElement {
    const element = fixture.nativeElement.querySelector(`button[aria-label="${label}"]`);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`Missing switch: ${label}`);
    return element;
  }

  it('groups by feature and scope, maps CRUD labels, and preserves non-CRUD actions', () => {
    expect(fixture.componentInstance.rows().length).toBe(2);
    expect(button('Orders - Restaurant - View').getAttribute('aria-checked')).toBe('true');
    expect(button('Orders - Restaurant - Edit').getAttribute('aria-checked')).toBe('false');
    expect(button('Orders - Restaurant - Place')).toBeTruthy();
    expect(button('Orders - Outlet - View').getAttribute('aria-checked')).toBe('false');
    expect(fixture.nativeElement.querySelectorAll('[aria-label="Not available"]').length).toBeGreaterThan(0);
    expect(fixture.nativeElement.querySelector('input[type="checkbox"]')).toBeNull();
  });

  it('renders all switches disabled in read-only mode and never emits edits', () => {
    const changed = jasmine.createSpy('changed');
    fixture.componentInstance.permissionChange.subscribe(changed);
    const switches: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll('[role="switch"]');
    expect([...switches].every((item) => item.disabled)).toBeTrue();
    button('Orders - Restaurant - View').click();
    fixture.componentInstance.toggle(entries, false);
    expect(changed).not.toHaveBeenCalled();
  });

  it('emits an individual toggle without changing the input data', () => {
    fixture.componentRef.setInput('readOnly', false);
    fixture.detectChanges();
    const changed = jasmine.createSpy('changed');
    fixture.componentInstance.permissionChange.subscribe(changed);
    button('Orders - Restaurant - Edit').click();
    expect(changed).toHaveBeenCalledOnceWith({ ids: ['edit'], checked: true });
    expect(entries[1].checked).toBeFalse();
  });

  it('limits All access to the feature/scope and includes special actions', () => {
    fixture.componentRef.setInput('readOnly', false);
    fixture.detectChanges();
    const changed = jasmine.createSpy('changed');
    fixture.componentInstance.permissionChange.subscribe(changed);
    button('Orders - Restaurant - All access').click();
    expect(changed).toHaveBeenCalledOnceWith({ ids: ['read', 'edit', 'place'], checked: true });
    expect(button('Orders - Restaurant - All access').getAttribute('aria-checked')).toBe('false');
  });

  it('disables unauthorized cells and bulk editing rather than partially changing a row', () => {
    fixture.componentRef.setInput('readOnly', false);
    fixture.componentRef.setInput('entries', entries.map((entry) => ({ ...entry, disabled: entry.id === 'edit' })));
    fixture.detectChanges();
    const changed = jasmine.createSpy('changed');
    fixture.componentInstance.permissionChange.subscribe(changed);
    expect(button('Orders - Restaurant - Edit').disabled).toBeTrue();
    expect(button('Orders - Restaurant - All access').disabled).toBeTrue();
    expect(button('Orders - Restaurant - View').disabled).toBeFalse();
    button('Orders - Restaurant - All access').click();
    fixture.componentInstance.toggle(fixture.componentInstance.entries(), true);
    expect(changed).not.toHaveBeenCalled();
  });

  it('shows All access on only when every available action is checked', () => {
    fixture.componentRef.setInput('entries', entries.map((entry) => ({ ...entry, checked: true })));
    fixture.componentRef.setInput('readOnly', false);
    fixture.detectChanges();
    const changed = jasmine.createSpy('changed');
    fixture.componentInstance.permissionChange.subscribe(changed);
    expect(button('Orders - Restaurant - All access').getAttribute('aria-checked')).toBe('true');
    button('Orders - Restaurant - All access').click();
    expect(changed).toHaveBeenCalledOnceWith({ ids: ['read', 'edit', 'place'], checked: false });
  });
});

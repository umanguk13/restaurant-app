import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Subject, of } from 'rxjs';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { ResolvedSetting, SettingsService } from './settings.service';
import { SettingsComponent } from './settings.component';

describe('SettingsComponent', () => {
  let fixture: ComponentFixture<SettingsComponent>;
  let api: jasmine.SpyObj<SettingsService>;
  const scopeContext = signal({
    organizationId: 'organization-1',
    workspaceId: 'workspace-1',
    restaurantId: 'restaurant-1',
    outletId: null,
  });
  const setting: ResolvedSetting = {
    definition: {
      key: 'features.onlineOrderingEnabled',
      label: 'Online ordering',
      description: 'Additional availability control.',
      category: 'Feature availability',
      allowedScopes: ['RESTAURANT', 'OUTLET'],
      inheritable: true,
    },
    value: null,
    sourceScope: null,
    isOverridden: false,
    isRestrictedByAncestor: false,
  };

  beforeEach(async () => {
    scopeContext.set({
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: null,
    });
    api = jasmine.createSpyObj<SettingsService>('SettingsService', ['list', 'update', 'reset']);
    api.list.and.returnValue(of({ data: [setting] }));
    api.update.and.returnValue(of({ data: [{ ...setting, value: false, isOverridden: true }] }));
    api.reset.and.returnValue(of({ data: [setting] }));

    await TestBed.configureTestingModule({
      imports: [SettingsComponent],
      providers: [
        { provide: SettingsService, useValue: api },
        { provide: TenantContextService, useValue: { context: scopeContext, contextChanged$: new Subject() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(SettingsComponent);
    fixture.detectChanges();
  });

  it('loads the selected restaurant scope and reports a saved state from the API', () => {
    expect(api.list).toHaveBeenCalledWith({ scopeType: 'RESTAURANT', scopeId: 'restaurant-1' });
    expect(fixture.componentInstance.settings()).toEqual([setting]);
    expect(fixture.nativeElement.textContent).toContain('Online ordering');
  });

  it('confirms changes and persists the server response instead of local-only state', () => {
    spyOn(window, 'confirm').and.returnValue(true);
    const checkbox = fixture.nativeElement.querySelector('input[type="checkbox"]') as HTMLInputElement;
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(api.update).toHaveBeenCalledWith({ scopeType: 'RESTAURANT', scopeId: 'restaurant-1' }, setting.definition.key, false);
    expect(fixture.componentInstance.settings()[0].value).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('updated.');
  });
});

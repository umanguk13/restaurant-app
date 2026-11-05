import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { routes } from '../../app.routes';
import { NotFoundComponent } from './not-found.component';

describe('NotFoundComponent', () => {
  let fixture: ComponentFixture<NotFoundComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [NotFoundComponent],
      providers: [provideRouter([])],
    });
    fixture = TestBed.createComponent(NotFoundComponent);
    fixture.detectChanges();
  });

  it('explains the unknown route and provides a dashboard recovery path', () => {
    expect(fixture.nativeElement.textContent).toContain('We could not find that page');
    expect(fixture.nativeElement.querySelector('a[href="/dashboard"]')).not.toBeNull();
  });

  it('is configured as the authenticated application child fallback', () => {
    const shell = routes.find((route) => route.path === '');
    expect(shell?.children?.find((route) => route.path === '**')?.component).toBe(NotFoundComponent);
  });
});

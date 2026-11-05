import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateChildFn, Router } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { CapabilityService } from '../auth/capability.service';
import { evaluateCapabilityRequirement } from './capability.guard';
import { ApplicationContextService } from '../services/application-context.service';
import { NavigationService } from '../services/navigation.service';
import { TenantContextService } from '../services/tenant-context.service';

export const applicationContextGuard: CanActivateChildFn = (route: ActivatedRouteSnapshot) => {
  const applicationContext = inject(ApplicationContextService);
  const router = inject(Router);
  const navigation = inject(NavigationService);
  const tenant = inject(TenantContextService);
  const capabilities = inject(CapabilityService);
  return applicationContext.initialize().pipe(
    switchMap((ready) => ready
      ? evaluateCapabilityRequirement(route, router, navigation, tenant, capabilities)
      : of(router.createUrlTree([
        applicationContext.failureKind() === 'authorization' ? '/forbidden' : '/context-error',
      ]))),
    catchError(() => of(router.createUrlTree(['/context-error']))),
  );
};

import { Router } from 'express';
import { portalsController } from '../controllers/portals.controller';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';
import {
  assignPortalUserSchema,
  createPortalSchema,
  updatePortalSchema,
  updatePortalSettingsSchema,
} from '../validators/portal.validator';

export const portalsRouter = Router();

portalsRouter.use(authenticate, authorizeRoles('SUPER_ADMIN', 'ADMIN'));

portalsRouter.get('/portals', portalsController.getPortals);
portalsRouter.post('/portals', validate(createPortalSchema), portalsController.createPortal);
portalsRouter.get('/portals/:id', portalsController.getPortal);
portalsRouter.patch('/portals/:id', validate(updatePortalSchema), portalsController.updatePortal);
portalsRouter.delete('/portals/:id', portalsController.deletePortal);
portalsRouter.post('/portals/:id/activate', portalsController.activatePortal);
portalsRouter.post('/portals/:id/deactivate', portalsController.deactivatePortal);

portalsRouter.get('/portals/:id/settings', portalsController.getPortalSettings);
portalsRouter.patch('/portals/:id/settings', validate(updatePortalSettingsSchema), portalsController.updatePortalSettings);

portalsRouter.get('/portals/:id/users', portalsController.getPortalUsers);
portalsRouter.post('/portals/:id/users', validate(assignPortalUserSchema), portalsController.assignPortalUser);
portalsRouter.delete('/portals/:id/users/:userId', portalsController.removePortalUser);

portalsRouter.get('/companies/:id/portals', portalsController.getCompanyPortals);

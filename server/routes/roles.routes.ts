import { Router } from 'express';
import { rolesController } from '../controllers/roles.controller';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';
import { createRoleSchema, replaceUserRolesSchema, updateRoleSchema } from '../validators/role.validator';

export const rolesRouter = Router();

rolesRouter.use(authenticate, authorizeRoles('SUPER_ADMIN', 'ADMIN'));

rolesRouter.get('/roles', rolesController.getRoles);
rolesRouter.post('/roles', validate(createRoleSchema), rolesController.createRole);
rolesRouter.get('/roles/:id', rolesController.getRole);
rolesRouter.patch('/roles/:id', validate(updateRoleSchema), rolesController.updateRole);
rolesRouter.delete('/roles/:id', rolesController.deleteRole);

rolesRouter.get('/permissions', rolesController.getPermissions);

rolesRouter.get('/users/:id/roles', rolesController.getUserRoles);
rolesRouter.put('/users/:id/roles', validate(replaceUserRolesSchema), rolesController.replaceUserRoles);

import { Router } from 'express';
import { healthController } from '../controllers/health.controller';
import { authRouter } from './auth.routes';
import { superAdminRouter } from './super-admin.routes';
import { companyAdminRouter } from './company-admin.routes';
import { crmRouter } from './crm.routes';
import { salesRouter } from './sales.routes';
import { accountsRouter } from './accounts.routes';
import { documentsRouter } from './documents.routes';
import { commissionsRouter } from './commissions.routes';
import { reportsRouter } from './reports.routes';
import { rolesRouter } from './roles.routes';
import { portalsRouter } from './portals.routes';

const router = Router();

// Health check route
router.get('/health', healthController.check);

router.use('/auth', authRouter);
router.use('/super-admin', superAdminRouter);
router.use('/', companyAdminRouter);
router.use('/', crmRouter);
router.use('/sales', salesRouter);
router.use('/payments', accountsRouter);
router.use('/documents', documentsRouter);
router.use('/commissions', commissionsRouter);
router.use('/reports', reportsRouter);
router.use('/', rolesRouter);
router.use('/', portalsRouter);

export { router };

import { Router } from 'express';
import { commissionsController } from '../controllers/commissions.controller';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';
import { markCommissionPaidSchema } from '../validators/commission.validator';

export const commissionsRouter = Router();

commissionsRouter.use(authenticate, authorizeRoles('ADMIN', 'MANAGER', 'SUPER_ADMIN'));

/**
 * @swagger
 * /commissions:
 *   get:
 *     tags:
 *       - Commissions
 *     summary: Get all commissions
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Commissions retrieved successfully
 */
commissionsRouter.get('/', commissionsController.getCommissions);

/**
 * @swagger
 * /commissions/{id}/pay:
 *   patch:
 *     tags:
 *       - Commissions
 *     summary: Mark commission as paid
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - paid_date
 *             properties:
 *               paid_date:
 *                 type: string
 *                 format: date
 *               payment_method:
 *                 type: string
 *               transaction_ref:
 *                 type: string
 *     responses:
 *       200:
 *         description: Commission marked as paid successfully
 */
commissionsRouter.patch('/:id/pay', validate(markCommissionPaidSchema), commissionsController.payCommission);
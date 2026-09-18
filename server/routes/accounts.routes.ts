import { Router } from 'express';
import { accountsController } from '../controllers/accounts.controller';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';
import {
  createPaymentSchema,
  verifyPaymentSchema,
} from '../validators/payment.validator';

export const accountsRouter = Router();

accountsRouter.use(authenticate, authorizeRoles('ADMIN', 'ACCOUNTS', 'MANAGER', 'SUPER_ADMIN'));

/**
 * @swagger
 * /payments:
 *   post:
 *     tags:
 *       - Accounts
 *     summary: Add a new payment
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - sale_id
 *               - amount
 *               - payment_date
 *               - payment_method
 *             properties:
 *               sale_id:
 *                 type: integer
 *               amount:
 *                 type: number
 *               payment_date:
 *                 type: string
 *                 format: date
 *               payment_method:
 *                 type: string
 *                 enum: [CASH, CHEQUE, WIRE_TRANSFER, UPI, CREDIT_CARD]
 *               transaction_ref:
 *                 type: string
 *     responses:
 *       201:
 *         description: Payment added successfully
 */
accountsRouter.post('/', validate(createPaymentSchema), accountsController.addPayment);

/**
 * @swagger
 * /payments:
 *   get:
 *     tags:
 *       - Accounts
 *     summary: Get all payments
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Payments retrieved successfully
 */
accountsRouter.get('/', accountsController.getPayments);

/**
 * @swagger
 * /payments/{id}/verify:
 *   patch:
 *     tags:
 *       - Accounts
 *     summary: Verify payment
 *     description: Verify payment (Accounts role only)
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
 *               - verified_amount
 *               - verified_date
 *             properties:
 *               verified_amount:
 *                 type: number
 *               verified_date:
 *                 type: string
 *                 format: date
 *     responses:
 *       200:
 *         description: Payment verified successfully
 */
accountsRouter.patch('/:id/verify', authorizeRoles('ACCOUNTS'), validate(verifyPaymentSchema), accountsController.verifyPayment);
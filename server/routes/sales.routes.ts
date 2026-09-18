import { Router } from 'express';
import { salesController } from '../controllers/sales.controller';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';
import {
  createSaleSchema,
  updateSaleStatusSchema,
  createMilestoneSchema,
} from '../validators/sales.validator';

export const salesRouter = Router();

salesRouter.use(authenticate, authorizeRoles('ADMIN', 'MANAGER', 'AGENT', 'SUPER_ADMIN'));

/**
 * @swagger
 * /sales:
 *   post:
 *     tags:
 *       - Sales
 *     summary: Create a new sale
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - customer_id
 *               - unit_id
 *               - sale_price
 *               - sale_date
 *             properties:
 *               customer_id:
 *                 type: integer
 *               unit_id:
 *                 type: integer
 *               sale_price:
 *                 type: number
 *               sale_date:
 *                 type: string
 *                 format: date
 *               agent_id:
 *                 type: integer
 *     responses:
 *       201:
 *         description: Sale created successfully
 */
salesRouter.post('/', validate(createSaleSchema), salesController.createSale);

/**
 * @swagger
 * /sales/from-inquiry:
 *   post:
 *     tags:
 *       - Sales
 *     summary: Create sale from inquiry
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - inquiry_id
 *               - sale_price
 *               - sale_date
 *             properties:
 *               inquiry_id:
 *                 type: integer
 *               sale_price:
 *                 type: number
 *               sale_date:
 *                 type: string
 *     responses:
 *       201:
 *         description: Sale created from inquiry successfully
 */
salesRouter.post('/from-inquiry', validate(createSaleSchema), salesController.createSaleFromInquiry);

/**
 * @swagger
 * /sales:
 *   get:
 *     tags:
 *       - Sales
 *     summary: Get all sales
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Sales retrieved successfully
 */
salesRouter.get('/', salesController.getSales);

/**
 * @swagger
 * /sales/{id}/status:
 *   patch:
 *     tags:
 *       - Sales
 *     summary: Update sale status
 *     description: Update sale status (Admin/Manager only)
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
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [BOOKED, REGISTERED, POSSESSION, CANCELLED]
 *     responses:
 *       200:
 *         description: Sale status updated successfully
 */
salesRouter.patch('/:id/status', authorizeRoles('ADMIN', 'MANAGER'), validate(updateSaleStatusSchema), salesController.updateSaleStatus);

/**
 * @swagger
 * /sales/{id}/milestones:
 *   post:
 *     tags:
 *       - Sales
 *     summary: Add milestone to sale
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
 *               - milestone_type
 *               - scheduled_date
 *             properties:
 *               milestone_type:
 *                 type: string
 *                 enum: [BOOKING, REGISTRATION, POSSESSION]
 *               scheduled_date:
 *                 type: string
 *                 format: date
 *     responses:
 *       201:
 *         description: Milestone added successfully
 */
salesRouter.post('/:id/milestones', validate(createMilestoneSchema), salesController.addMilestone);
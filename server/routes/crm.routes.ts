import { Router } from 'express';
import { crmController } from '../controllers/crm.controller';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';
import {
  createInquirySchema,
  createFollowupSchema,
  convertInquirySchema,
} from '../validators/inquiry.validator';

export const crmRouter = Router();

crmRouter.use(authenticate, authorizeRoles('ADMIN', 'MANAGER', 'AGENT', 'SUPER_ADMIN'));

/**
 * @swagger
 * /inquiries:
 *   post:
 *     tags:
 *       - CRM
 *     summary: Create a new inquiry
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
 *             properties:
 *               customer_id:
 *                 type: integer
 *               unit_id:
 *                 type: integer
 *               agent_id:
 *                 type: integer
 *               notes:
 *                 type: string
 *     responses:
 *       201:
 *         description: Inquiry created successfully
 */
crmRouter.post('/inquiries', validate(createInquirySchema), crmController.createInquiry);

/**
 * @swagger
 * /inquiries:
 *   get:
 *     tags:
 *       - CRM
 *     summary: Get all inquiries
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Inquiries retrieved successfully
 */
crmRouter.get('/inquiries', crmController.getInquiries);

/**
 * @swagger
 * /inquiries/{id}/followups:
 *   post:
 *     tags:
 *       - CRM
 *     summary: Add followup to inquiry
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
 *               - followup_date
 *               - followup_type
 *             properties:
 *               followup_date:
 *                 type: string
 *                 format: date
 *               followup_type:
 *                 type: string
 *                 enum: [CALL, VISIT, EMAIL, SMS]
 *               notes:
 *                 type: string
 *     responses:
 *       201:
 *         description: Followup added successfully
 */
crmRouter.post('/inquiries/:id/followups', validate(createFollowupSchema), crmController.addFollowup);

/**
 * @swagger
 * /inquiries/{id}/convert:
 *   post:
 *     tags:
 *       - CRM
 *     summary: Convert inquiry to sale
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
 *               - sale_price
 *               - sale_date
 *             properties:
 *               sale_price:
 *                 type: number
 *               sale_date:
 *                 type: string
 *                 format: date
 *     responses:
 *       201:
 *         description: Inquiry converted to sale successfully
 */
crmRouter.post('/inquiries/:id/convert', validate(convertInquirySchema), crmController.convertInquiry);
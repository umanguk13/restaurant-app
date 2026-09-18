import { Router } from 'express';
import { reportsController } from '../controllers/reports.controller';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';

export const reportsRouter = Router();

reportsRouter.use(authenticate, authorizeRoles('ADMIN', 'ACCOUNTS', 'MANAGER', 'SUPER_ADMIN'));

/**
 * @swagger
 * /reports/dashboard:
 *   get:
 *     tags:
 *       - Reports
 *     summary: Get dashboard summary
 *     description: Retrieve dashboard statistics including sales, payments, inquiries, customers, projects, and units
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dashboard summary retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     sales_count:
 *                       type: integer
 *                     total_sales_revenue:
 *                       type: number
 *                     payments_count:
 *                       type: integer
 *                     total_payments:
 *                       type: number
 *                     inquiries_count:
 *                       type: integer
 *                     customers_count:
 *                       type: integer
 *                     projects_count:
 *                       type: integer
 *                     units_count:
 *                       type: integer
 */
reportsRouter.get('/dashboard', reportsController.dashboard);

/**
 * @swagger
 * /reports/sales:
 *   get:
 *     tags:
 *       - Reports
 *     summary: Get sales report
 *     description: Retrieve detailed sales report for the company
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Sales report retrieved successfully
 */
reportsRouter.get('/sales', reportsController.salesReport);

/**
 * @swagger
 * /reports/payments:
 *   get:
 *     tags:
 *       - Reports
 *     summary: Get payments report
 *     description: Retrieve detailed payments report for the company
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Payments report retrieved successfully
 */
reportsRouter.get('/payments', reportsController.paymentsReport);

/**
 * @swagger
 * /reports/agents:
 *   get:
 *     tags:
 *       - Reports
 *     summary: Get agent performance report
 *     description: Retrieve agent performance metrics including sales count and total revenue
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Agent performance report retrieved successfully
 */
reportsRouter.get('/agents', reportsController.agentPerformance);
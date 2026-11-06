import { Router } from 'express';
import { superAdminController } from '../controllers/super-admin.controller';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';
import {
  createCompanySchema,
  updateCompanySchema,
  changeCompanyStatusSchema,
  companyAdminSchema,
} from '../validators/company.validator';
import { replaceCompanyAccessSchema } from '../validators/company-access.validator';

export const superAdminRouter = Router();

superAdminRouter.use(authenticate, authorizeRoles('SUPER_ADMIN'));

/**
 * @swagger
 * /super-admin/companies:
 *   post:
 *     tags:
 *       - Super Admin
 *     summary: Create a new company
 *     description: Create a new company in the system (Super Admin only)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - company_name
 *               - email
 *               - phone
 *             properties:
 *               company_name:
 *                 type: string
 *                 minLength: 2
 *                 maxLength: 100
 *               email:
 *                 type: string
 *                 format: email
 *               phone:
 *                 type: string
 *               address:
 *                 type: string
 *               city:
 *                 type: string
 *               state:
 *                 type: string
 *               pincode:
 *                 type: string
 *     responses:
 *       201:
 *         description: Company created successfully
 *       400:
 *         description: Validation error
 *       403:
 *         description: Forbidden - Insufficient permissions
 */
superAdminRouter.post('/companies', validate(createCompanySchema), superAdminController.createCompany);

/**
 * @swagger
 * /super-admin/companies:
 *   get:
 *     tags:
 *       - Super Admin
 *     summary: Get all companies
 *     description: Retrieve list of all companies (Super Admin only)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Companies retrieved successfully
 */
superAdminRouter.get('/companies', superAdminController.getCompanies);

superAdminRouter.get('/companies/:id/access', superAdminController.getCompanyAccess);
superAdminRouter.put('/companies/:id/access', validate(replaceCompanyAccessSchema), superAdminController.replaceCompanyAccess);

/**
 * @swagger
 * /super-admin/companies/{id}:
 *   get:
 *     tags:
 *       - Super Admin
 *     summary: Get company details
 *     description: Retrieve a single company by id (Super Admin only)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Company retrieved successfully
 *       404:
 *         description: Company not found
 */
superAdminRouter.get('/companies/:id', superAdminController.getCompany);

/**
 * @swagger
 * /super-admin/companies/{id}:
 *   put:
 *     tags:
 *       - Super Admin
 *     summary: Update company details
 *     description: Update company information (Super Admin only)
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
 *             properties:
 *               company_name:
 *                 type: string
 *               email:
 *                 type: string
 *                 format: email
 *               phone:
 *                 type: string
 *     responses:
 *       200:
 *         description: Company updated successfully
 *       404:
 *         description: Company not found
 */
superAdminRouter.put('/companies/:id', validate(updateCompanySchema), superAdminController.updateCompany);

/**
 * @swagger
 * /super-admin/companies/{id}/status:
 *   patch:
 *     tags:
 *       - Super Admin
 *     summary: Update company status
 *     description: Change company status to ACTIVE or INACTIVE (Super Admin only)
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
 *                 enum: [ACTIVE, INACTIVE]
 *     responses:
 *       200:
 *         description: Company status updated successfully
 */
superAdminRouter.patch('/companies/:id/status', validate(changeCompanyStatusSchema), superAdminController.updateCompanyStatus);

/**
 * @swagger
 * /super-admin/company-admin:
 *   post:
 *     tags:
 *       - Super Admin
 *     summary: Create company and admin user
 *     description: Create a new company along with its admin user (Super Admin only)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - company_name
 *               - username
 *               - password
 *               - full_name
 *               - email
 *             properties:
 *               company_name:
 *                 type: string
 *               username:
 *                 type: string
 *               password:
 *                 type: string
 *               full_name:
 *                 type: string
 *               email:
 *                 type: string
 *                 format: email
 *     responses:
 *       201:
 *         description: Company and admin user created successfully
 */
superAdminRouter.post('/company-admin', validate(companyAdminSchema), superAdminController.createCompanyAdmin);

/**
 * @swagger
 * /super-admin/company/{id}/users:
 *   get:
 *     tags:
 *       - Super Admin
 *     summary: Get company users
 *     description: Retrieve all users for a specific company (Super Admin only)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Company users retrieved successfully
 */
superAdminRouter.get('/company/:id/users', superAdminController.getCompanyUsers);
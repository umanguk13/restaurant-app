import { Router } from 'express';
import { companyAdminController } from '../controllers/company-admin.controller';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';
import {
  createUserSchema,
  updateUserSchema,
} from '../validators/user.validator';
import {
  createAgentSchema,
  updateAgentSchema,
} from '../validators/agent.validator';
import {
  createProjectSchema,
  updateProjectSchema,
} from '../validators/project.validator';
import {
  createUnitSchema,
  createUnitDetailsSchema,
  updateUnitSchema,
  updateUnitDetailsSchema,
} from '../validators/unit.validator';
import {
  createCustomerSchema,
  updateCustomerSchema,
} from '../validators/customer.validator';

export const companyAdminRouter = Router();

companyAdminRouter.use(authenticate, authorizeRoles('ADMIN', 'MANAGER', 'SUPER_ADMIN'));

/**
 * @swagger
 * /users:
 *   post:
 *     tags:
 *       - User Management
 *     summary: Create a new user
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - username
 *               - password
 *               - full_name
 *               - email
 *               - role_id
 *             properties:
 *               username:
 *                 type: string
 *               password:
 *                 type: string
 *               full_name:
 *                 type: string
 *               email:
 *                 type: string
 *               role_id:
 *                 type: integer
 *     responses:
 *       201:
 *         description: User created successfully
 */
companyAdminRouter.post('/users', validate(createUserSchema), companyAdminController.createUser);
companyAdminRouter.get('/users/:id', companyAdminController.getUser);
companyAdminRouter.put('/users/:id', validate(updateUserSchema), companyAdminController.updateUser);
companyAdminRouter.delete('/users/:id', companyAdminController.deleteUser);

/**
 * @swagger
 * /users:
 *   get:
 *     tags:
 *       - User Management
 *     summary: Get all users
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Users retrieved successfully
 */
companyAdminRouter.get('/users', companyAdminController.getUsers);

/**
 * @swagger
 * /agents:
 *   post:
 *     tags:
 *       - Agent Management
 *     summary: Create a new agent
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - agent_name
 *               - email
 *               - phone
 *             properties:
 *               agent_name:
 *                 type: string
 *               email:
 *                 type: string
 *               phone:
 *                 type: string
 *               commission_rate:
 *                 type: number
 *     responses:
 *       201:
 *         description: Agent created successfully
 */
companyAdminRouter.post('/agents', validate(createAgentSchema), companyAdminController.createAgent);

/**
 * @swagger
 * /agents:
 *   get:
 *     tags:
 *       - Agent Management
 *     summary: Get all agents
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Agents retrieved successfully
 */
companyAdminRouter.get('/agents', companyAdminController.getAgents);

/**
 * @swagger
 * /projects:
 *   post:
 *     tags:
 *       - Project Management
 *     summary: Create a new project
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - project_name
 *               - location
 *               - total_units
 *               - start_date
 *               - expected_completion
 *             properties:
 *               project_name:
 *                 type: string
 *               location:
 *                 type: string
 *               total_units:
 *                 type: integer
 *               start_date:
 *                 type: string
 *                 format: date
 *     responses:
 *       201:
 *         description: Project created successfully
 */
companyAdminRouter.post('/projects', validate(createProjectSchema), companyAdminController.createProject);

/**
 * @swagger
 * /projects:
 *   get:
 *     tags:
 *       - Project Management
 *     summary: Get all projects
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Projects retrieved successfully
 */
companyAdminRouter.get('/projects', companyAdminController.getProjects);

/**
 * @swagger
 * /projects/{id}:
 *   get:
 *     tags:
 *       - Project Management
 *     summary: Get project details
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
 *         description: Project retrieved successfully
 */
companyAdminRouter.get('/projects/:id', companyAdminController.getProject);
companyAdminRouter.put('/projects/:id', validate(updateProjectSchema), companyAdminController.updateProject);
companyAdminRouter.delete('/projects/:id', companyAdminController.deleteProject);

/**
 * @swagger
 * /units:
 *   post:
 *     tags:
 *       - Unit Management
 *     summary: Create a new unit
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - unit_number
 *               - unit_type
 *               - project_id
 *               - size_sqft
 *               - base_price
 *             properties:
 *               unit_number:
 *                 type: string
 *               unit_type:
 *                 type: string
 *                 enum: [FLAT, PLOT]
 *               project_id:
 *                 type: integer
 *               size_sqft:
 *                 type: number
 *               base_price:
 *                 type: number
 *     responses:
 *       201:
 *         description: Unit created successfully
 */
companyAdminRouter.post('/units', validate(createUnitSchema), companyAdminController.createUnit);

/**
 * @swagger
 * /units:
 *   get:
 *     tags:
 *       - Unit Management
 *     summary: Get all units
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Units retrieved successfully
 */
companyAdminRouter.get('/units', companyAdminController.getUnits);

/**
 * @swagger
 * /units/{id}/details:
 *   post:
 *     tags:
 *       - Unit Management
 *     summary: Add unit details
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
 *               bhk:
 *                 type: integer
 *               bathrooms:
 *                 type: integer
 *               parking_spaces:
 *                 type: integer
 *     responses:
 *       201:
 *         description: Unit details added successfully
 */
companyAdminRouter.post('/units/:id/details', validate(createUnitDetailsSchema), companyAdminController.addUnitDetails);

/**
 * @swagger
 * /units/{id}/status:
 *   patch:
 *     tags:
 *       - Unit Management
 *     summary: Update unit status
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
 *                 enum: [AVAILABLE, BOOKED, SOLD]
 *     responses:
 *       200:
 *         description: Unit status updated successfully
 */
companyAdminRouter.patch('/units/:id/status', validate(updateUnitSchema), companyAdminController.updateUnitStatus);
companyAdminRouter.put('/units/:id', validate(updateUnitDetailsSchema), companyAdminController.updateUnitDetails);

/**
 * @swagger
 * /customers:
 *   post:
 *     tags:
 *       - Customer Management
 *     summary: Create a new customer
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - full_name
 *               - email
 *               - phone
 *             properties:
 *               full_name:
 *                 type: string
 *               email:
 *                 type: string
 *               phone:
 *                 type: string
 *               aadhar_number:
 *                 type: string
 *     responses:
 *       201:
 *         description: Customer created successfully
 */
companyAdminRouter.post('/customers', validate(createCustomerSchema), companyAdminController.createCustomer);

/**
 * @swagger
 * /customers:
 *   get:
 *     tags:
 *       - Customer Management
 *     summary: Get all customers
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Customers retrieved successfully
 */
companyAdminRouter.get('/customers', companyAdminController.getCustomers);
companyAdminRouter.get('/customers/:id', companyAdminController.getCustomer);
companyAdminRouter.put('/customers/:id', validate(updateCustomerSchema), companyAdminController.updateCustomer);
companyAdminRouter.delete('/customers/:id', companyAdminController.deleteCustomer);
import { Router } from 'express';
import { documentsController } from '../controllers/documents.controller';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';
import { uploadDocumentSchema } from '../validators/document.validator';

export const documentsRouter = Router();

documentsRouter.use(authenticate, authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTS', 'AGENT', 'SUPER_ADMIN'));

/**
 * @swagger
 * /documents:
 *   post:
 *     tags:
 *       - Documents
 *     summary: Upload a document
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - document_name
 *               - document_type
 *               - file_url
 *             properties:
 *               document_name:
 *                 type: string
 *               document_type:
 *                 type: string
 *                 enum: [AGREEMENT, INVOICE, RECEIPT, REGISTRATION, OTHER]
 *               sale_id:
 *                 type: integer
 *               file_url:
 *                 type: string
 *     responses:
 *       201:
 *         description: Document uploaded successfully
 */
documentsRouter.post('/', validate(uploadDocumentSchema), documentsController.uploadDocument);

/**
 * @swagger
 * /documents:
 *   get:
 *     tags:
 *       - Documents
 *     summary: Get all documents
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: sale_id
 *         schema:
 *           type: integer
 *         description: Filter documents by sale ID
 *     responses:
 *       200:
 *         description: Documents retrieved successfully
 */
documentsRouter.get('/', documentsController.getDocuments);
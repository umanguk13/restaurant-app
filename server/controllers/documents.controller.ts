import { Request, Response } from 'express';
import { asyncHandler } from '../utils';
import { DocumentsService } from '../services/documents.service';

export class DocumentsController {
  constructor(private readonly service = new DocumentsService()) {}

  public uploadDocument = asyncHandler(async (req: Request, res: Response) => {
    const companyId = req.user?.company_id ?? req.body.company_id;
    const document = await this.service.uploadDocument({ ...req.body, company_id: companyId });
    res.status(201).json({ success: true, data: document });
  });

  public getDocuments = asyncHandler(async (req: Request, res: Response) => {
    const companyId = req.user?.company_id ?? Number(req.query['company_id']);
    const saleId = req.query['sale_id'] ? Number(req.query['sale_id']) : undefined;
    const documents = await this.service.listDocuments(companyId, saleId);
    res.status(200).json({ success: true, data: documents });
  });
}

export const documentsController = new DocumentsController();
import { Request, Response } from 'express';
import { asyncHandler } from '../utils';
import { CrmService } from '../services/crm.service';

export class CrmController {
  constructor(private readonly crmService = new CrmService()) {}

  public createInquiry = asyncHandler(async (req: Request, res: Response) => {
    const companyId = req.user?.role_name === 'SUPER_ADMIN'
      ? Number(req.headers['x-company-id']) || undefined
      : req.user?.company_id ?? req.body.company_id;
    const inquiry = await this.crmService.createInquiry({ ...req.body, company_id: companyId });
    res.status(201).json({ success: true, data: inquiry });
  });

  public getInquiries = asyncHandler(async (req: Request, res: Response) => {
    const isSuperAdmin = req.user?.role_name === 'SUPER_ADMIN';
    const requestedCompanyId = Number(req.query['company_id']);
    const companyId = isSuperAdmin
      ? requestedCompanyId || undefined
      : req.user?.company_id ?? requestedCompanyId;
    const inquiries = await this.crmService.listInquiries(companyId, isSuperAdmin && !requestedCompanyId);
    res.status(200).json({ success: true, data: inquiries });
  });

  public addFollowup = asyncHandler(async (req: Request, res: Response) => {
    const companyId = req.user?.company_id ?? req.body.company_id;
    const followup = await this.crmService.addFollowup(Number(req.params['id']), { ...req.body, company_id: companyId });
    res.status(201).json({ success: true, data: followup });
  });

  public convertInquiry = asyncHandler(async (req: Request, res: Response) => {
    const companyId = req.user?.company_id ?? req.body.company_id;
    const sale = await this.crmService.convertInquiryToSale(Number(req.params['id']), {
      company_id: companyId,
      unit_id: Number(req.body.unit_id),
      sale_price: Number(req.body.sale_price),
    });
    res.status(201).json({ success: true, data: sale });
  });
}

export const crmController = new CrmController();
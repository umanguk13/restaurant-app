import { Request, Response } from 'express';
import { asyncHandler } from '../utils';
import { CommissionsService } from '../services/commissions.service';

export class CommissionsController {
  constructor(private readonly service = new CommissionsService()) {}

  public getCommissions = asyncHandler(async (req: Request, res: Response) => {
    const companyId = req.user?.company_id ?? Number(req.query['company_id']);
    const commissions = await this.service.listCommissions(companyId);
    res.status(200).json({ success: true, data: commissions });
  });

  public payCommission = asyncHandler(async (req: Request, res: Response) => {
    const commission = await this.service.markCommissionPaid(Number(req.params['id']));
    res.status(200).json({ success: true, data: commission });
  });
}

export const commissionsController = new CommissionsController();
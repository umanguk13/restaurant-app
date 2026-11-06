import { Request, Response } from 'express';
import { asyncHandler } from '../utils';
import { AccountsService } from '../services/accounts.service';

export class AccountsController {
  constructor(private readonly service = new AccountsService()) {}

  public addPayment = asyncHandler(async (req: Request, res: Response) => {
    const companyId = req.user?.company_id ?? req.body.company_id;
    const payment = await this.service.addPayment({ ...req.body, company_id: companyId });
    res.status(201).json({ success: true, data: payment });
  });

  public getPayments = asyncHandler(async (req: Request, res: Response) => {
    const companyId = req.user?.company_id ?? Number(req.query['company_id']);
    const payments = await this.service.listPayments(companyId);
    res.status(200).json({ success: true, data: payments });
  });

  public verifyPayment = asyncHandler(async (req: Request, res: Response) => {
    const payment = await this.service.verifyPayment(Number(req.params['id']));
    res.status(200).json({ success: true, data: payment });
  });
}

export const accountsController = new AccountsController();
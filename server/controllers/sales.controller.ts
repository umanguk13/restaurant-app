import { Request, Response } from 'express';
import { asyncHandler } from '../utils';
import { SalesService } from '../services/sales.service';

export class SalesController {
  constructor(private readonly salesService = new SalesService()) {}

  public createSale = asyncHandler(async (req: Request, res: Response) => {
    const companyId = req.user?.company_id ?? req.body.company_id;
    const sale = await this.salesService.createSale({ ...req.body, company_id: companyId });
    res.status(201).json({ success: true, data: sale });
  });

  public createSaleFromInquiry = asyncHandler(async (req: Request, res: Response) => {
    const companyId = req.user?.company_id ?? req.body.company_id;
    const result = await this.salesService.createSaleFromInquiry({
      company_id: companyId,
      inquiry_id: Number(req.body.inquiry_id),
      unit_id: Number(req.body.unit_id),
      sale_price: Number(req.body.sale_price),
    });
    res.status(201).json({ success: true, data: result });
  });

  public getSales = asyncHandler(async (req: Request, res: Response) => {
    const companyId = req.user?.company_id ?? Number(req.query['company_id']);
    const sales = await this.salesService.listSales(companyId);
    res.status(200).json({ success: true, data: sales });
  });

  public updateSaleStatus = asyncHandler(async (req: Request, res: Response) => {
    const sale = await this.salesService.updateSaleStatus(Number(req.params['id']), req.body.sale_status || req.body.status);
    res.status(200).json({ success: true, data: sale });
  });

  public addMilestone = asyncHandler(async (req: Request, res: Response) => {
    const companyId = req.user?.company_id ?? req.body.company_id;
    const milestone = await this.salesService.addMilestone({ ...req.body, sale_id: Number(req.params['id']), company_id: companyId });
    res.status(201).json({ success: true, data: milestone });
  });
}

export const salesController = new SalesController();
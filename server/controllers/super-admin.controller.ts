import { Request, Response } from 'express';
import { asyncHandler } from '../utils';
import { SuperAdminService } from '../services/super-admin.service';

export class SuperAdminController {
  constructor(private readonly superAdminService = new SuperAdminService()) {}

  public createCompany = asyncHandler(async (req: Request, res: Response) => {
    const company = await this.superAdminService.createCompany(req.body);
    res.status(201).json({ success: true, data: company });
  });

  public getCompanies = asyncHandler(async (_req: Request, res: Response) => {
    const companies = await this.superAdminService.listCompanies();
    res.status(200).json({ success: true, data: companies });
  });

  public getCompany = asyncHandler(async (req: Request, res: Response) => {
    const company = await this.superAdminService.getCompany(Number(req.params['id']));
    res.status(200).json({ success: true, data: company });
  });

  public updateCompany = asyncHandler(async (req: Request, res: Response) => {
    const company = await this.superAdminService.updateCompany(Number(req.params['id']), req.body);
    res.status(200).json({ success: true, data: company });
  });

  public updateCompanyStatus = asyncHandler(async (req: Request, res: Response) => {
    const company = await this.superAdminService.updateCompanyStatus(Number(req.params['id']), req.body.status);
    res.status(200).json({ success: true, data: company });
  });

  public createCompanyAdmin = asyncHandler(async (req: Request, res: Response) => {
    const result = await this.superAdminService.createCompanyAdmin(req.body);
    res.status(201).json({ success: true, data: result });
  });

  public getCompanyUsers = asyncHandler(async (req: Request, res: Response) => {
    const users = await this.superAdminService.getCompanyUsers(Number(req.params['id']));
    res.status(200).json({ success: true, data: users });
  });

  public getCompanyAccess = asyncHandler(async (req: Request, res: Response) => {
    const permissionIds = await this.superAdminService.getCompanyAccess(Number(req.params['id']));
    res.status(200).json({ success: true, data: permissionIds });
  });

  public replaceCompanyAccess = asyncHandler(async (req: Request, res: Response) => {
    const permissionIds = await this.superAdminService.replaceCompanyAccess(
      Number(req.params['id']),
      req.body.permission_ids as number[],
    );
    res.status(200).json({ success: true, data: permissionIds });
  });
}

export const superAdminController = new SuperAdminController();
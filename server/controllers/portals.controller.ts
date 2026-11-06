import { Request, Response } from 'express';
import { asyncHandler, extractCompanyId } from '../utils';
import { PortalsService } from '../services/portals.service';

function toPortalPayload(req: Request): Record<string, any> {
  return {
    company_id: req.body.company_id ?? req.body.companyId,
    portal_name: req.body.portal_name ?? req.body.name,
    portal_slug: req.body.portal_slug ?? req.body.slug,
    status: req.body.status,
  };
}

export class PortalsController {
  constructor(private readonly service = new PortalsService()) {}

  public getPortals = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const portals = await this.service.listPortals(companyId);
    res.status(200).json({ success: true, data: portals });
  });

  public getCompanyPortals = asyncHandler(async (req: Request, res: Response) => {
    const companyId = Number(req.params['id']);
    const portals = await this.service.listPortals(companyId);
    res.status(200).json({ success: true, data: portals });
  });

  public createPortal = asyncHandler(async (req: Request, res: Response) => {
    const payload = toPortalPayload(req);
    const scopedCompanyId = extractCompanyId(req);
    const companyId = payload['company_id'] || scopedCompanyId;

    if (!companyId) {
      res.status(400).json({ success: false, message: 'company_id is required' });
      return;
    }

    const portal = await this.service.createPortal({
      company_id: Number(companyId),
      portal_name: payload['portal_name'],
      portal_slug: payload['portal_slug'],
      status: payload['status'],
    });
    res.status(201).json({ success: true, data: portal });
  });

  public getPortal = asyncHandler(async (req: Request, res: Response) => {
    const portal = await this.service.getPortal(Number(req.params['id']));
    if (!portal) {
      res.status(404).json({ success: false, message: 'Portal not found' });
      return;
    }

    res.status(200).json({ success: true, data: portal });
  });

  public updatePortal = asyncHandler(async (req: Request, res: Response) => {
    const payload = toPortalPayload(req);
    const portal = await this.service.updatePortal(Number(req.params['id']), {
      portal_name: payload['portal_name'],
      portal_slug: payload['portal_slug'],
      status: payload['status'],
    });

    if (!portal) {
      res.status(404).json({ success: false, message: 'Portal not found' });
      return;
    }

    res.status(200).json({ success: true, data: portal });
  });

  public deletePortal = asyncHandler(async (req: Request, res: Response) => {
    const deleted = await this.service.deletePortal(Number(req.params['id']));
    if (!deleted) {
      res.status(404).json({ success: false, message: 'Portal not found' });
      return;
    }

    res.status(200).json({ success: true });
  });

  public activatePortal = asyncHandler(async (req: Request, res: Response) => {
    const portal = await this.service.updatePortalStatus(Number(req.params['id']), 'ACTIVE');
    if (!portal) {
      res.status(404).json({ success: false, message: 'Portal not found' });
      return;
    }

    res.status(200).json({ success: true, data: portal });
  });

  public deactivatePortal = asyncHandler(async (req: Request, res: Response) => {
    const portal = await this.service.updatePortalStatus(Number(req.params['id']), 'INACTIVE');
    if (!portal) {
      res.status(404).json({ success: false, message: 'Portal not found' });
      return;
    }

    res.status(200).json({ success: true, data: portal });
  });

  public getPortalSettings = asyncHandler(async (req: Request, res: Response) => {
    const settings = await this.service.getPortalSettings(Number(req.params['id']));
    res.status(200).json({ success: true, data: settings });
  });

  public updatePortalSettings = asyncHandler(async (req: Request, res: Response) => {
    const settings = await this.service.updatePortalSettings(Number(req.params['id']), req.body);
    res.status(200).json({ success: true, data: settings });
  });

  public getPortalUsers = asyncHandler(async (req: Request, res: Response) => {
    const users = await this.service.listPortalUsers(Number(req.params['id']));
    res.status(200).json({ success: true, data: users });
  });

  public assignPortalUser = asyncHandler(async (req: Request, res: Response) => {
    const userId = Number(req.body.user_id ?? req.body.userId);
    const result = await this.service.assignPortalUser(Number(req.params['id']), userId);
    res.status(201).json({ success: true, data: result });
  });

  public removePortalUser = asyncHandler(async (req: Request, res: Response) => {
    const deleted = await this.service.removePortalUser(
      Number(req.params['id']),
      Number(req.params['userId']),
    );

    if (!deleted) {
      res.status(404).json({ success: false, message: 'Portal user mapping not found' });
      return;
    }

    res.status(200).json({ success: true });
  });
}

export const portalsController = new PortalsController();

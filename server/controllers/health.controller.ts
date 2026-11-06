import { Request, Response } from 'express';

/**
 * Health Controller
 * Handles health check endpoints
 */
class HealthController {
  /**
   * Health check endpoint
   * @param req Express Request
   * @param res Express Response
   */
  public check(req: Request, res: Response): void {
    res.status(200).json({
      success: true,
      message: 'Server is healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime()
    });
  }
}

export const healthController = new HealthController();

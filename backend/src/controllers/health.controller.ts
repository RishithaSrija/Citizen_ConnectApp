import { Request, Response } from 'express';
import { checkDatabaseHealth } from '../config/database';

export class HealthController {
  static async check(_req: Request, res: Response) {
    const dbHealth = await checkDatabaseHealth();
    const isHealthy = dbHealth.status === 'up';
    const statusCode = isHealthy ? 200 : 503;

    return res.status(statusCode).json({
      success: isHealthy,
      status: isHealthy ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  }
}

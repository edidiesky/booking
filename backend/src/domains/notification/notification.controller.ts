import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { AppError }                  from "../../utils/AppError";
import { notificationService } from "./notification.service";

export class NotificationController {
  /**
   * @description Get tenant notifications
   * @route GET /tenant
   * @access Private
   * @param {string} req.query.page - Page
   * @param {string} req.query.limit - Limit
   */
  getTenantNotifications = asyncHandler(async (req: Request, res: Response) => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const page  = Number(req.query["page"]  ?? 1);
    const limit = Number(req.query["limit"] ?? 50);
    const logs  = await notificationService.listByTenant(req.tenantId, page, limit);
    res.status(200).json({ success: true, data: logs });
  });

  /**
   * @description Get my notifications
   * @route GET /me
   * @access Private
   * @param {string} req.query.page - Page
   * @param {string} req.query.limit - Limit
   */
  getMyNotifications = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const page  = Number(req.query["page"]  ?? 1);
    const limit = Number(req.query["limit"] ?? 50);
    const logs  = await notificationService.listByUser(req.user.userId, page, limit);
    res.status(200).json({ success: true, data: logs });
  });
}

export const notificationController = new NotificationController();

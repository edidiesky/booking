import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { AppError } from "../../utils/AppError";
import { sellerNotificationService } from "./seller.notification.service";

export class SellerNotificationController {
  /**
   * @description List seller notifications
   * @route GET /api/v1/seller-notifications
   * @access Private
   * @param {string} req.query.page - Page
   * @param {string} req.query.limit - Limit
   */
  listSellerNotifications = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const page  = Number(req.query["page"]  ?? 1);
    const limit = Number(req.query["limit"] ?? 30);
    const [notifications, unreadCount] = await Promise.all([
      sellerNotificationService.listByTenant(req.tenantId, page, limit),
      sellerNotificationService.unreadCount(req.tenantId),
    ]);
    res.status(200).json({ success: true, data: { notifications, unreadCount } });
  });

  /**
   * @description Get unread count
   * @route GET /api/v1/seller-notifications/unread-count
   * @access Private
   */
  getUnreadCount = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const unreadCount = await sellerNotificationService.unreadCount(req.tenantId);
    res.status(200).json({ success: true, data: { unreadCount } });
  });

  /**
   * @description Mark notification read
   * @route PATCH /api/v1/seller-notifications/:id/read
   * @access Private
   * @param {string} req.params.id - Id
   */
  markNotificationRead = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const { id } = req.params as { id: string };
    await sellerNotificationService.markRead(id, req.tenantId);
    res.status(200).json({ success: true, message: "Marked read." });
  });

  /**
   * @description Mark all notifications read
   * @route PATCH /api/v1/seller-notifications/read-all
   * @access Private
   */
  markAllNotificationsRead = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    await sellerNotificationService.markAllRead(req.tenantId);
    res.status(200).json({ success: true, message: "All marked read." });
  });
}

export const sellerNotificationController = new SellerNotificationController();

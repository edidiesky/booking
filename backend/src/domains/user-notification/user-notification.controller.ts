import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { AppError } from "../../utils/AppError";
import { userNotificationService } from "./user-notification.service";

export class UserNotificationController {
  /**
   * @description List user notifications
   * @route GET /api/v1/user-notifications
   * @access Private
   * @param {string} req.query.page - Page
   * @param {string} req.query.limit - Limit
   */
  listUserNotifications = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const page  = Number(req.query["page"]  ?? 1);
    const limit = Number(req.query["limit"] ?? 30);
    const [notifications, unreadCount] = await Promise.all([
      userNotificationService.listByUser(req.user.userId, page, limit),
      userNotificationService.unreadCount(req.user.userId),
    ]);
    res.status(200).json({ success: true, data: { notifications, unreadCount } });
  });

  /**
   * @description Mark user notification read
   * @route PATCH /api/v1/user-notifications/:id/read
   * @access Private
   * @param {string} req.params.id - Id
   */
  markUserNotificationRead = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const { id } = req.params as { id: string };
    await userNotificationService.markRead(id, req.user.userId);
    res.status(200).json({ success: true, message: "Marked read." });
  });

  /**
   * @description Mark all user notifications read
   * @route PATCH /api/v1/user-notifications/read-all
   * @access Private
   */
  markAllUserNotificationsRead = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    await userNotificationService.markAllRead(req.user.userId);
    res.status(200).json({ success: true, message: "All marked read." });
  });
}

export const userNotificationController = new UserNotificationController();

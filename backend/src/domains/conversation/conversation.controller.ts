import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { conversationService } from "./conversation.service";
import { AppError } from "../../utils/AppError";

export class ConversationController {
  /**
   * @description Start conversation
   * @route POST /api/v1/conversations
   * @access Private
   * @param {string} req.body.guestUserId - Guest user id
   * @param {string} [req.body.propertyId] - Property id
   * @param {string} [req.body.bookingId] - Booking id
   */
  startConversation = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");

      const body = req.body as { guestUserId: string; propertyId?: string; bookingId?: string };

      const conversation = await conversationService.startConversation({
        tenantId: req.tenantId,
        hostUserId: req.user.userId,
        guestUserId: body.guestUserId,
        propertyId: body.propertyId,
        bookingId: body.bookingId,
      });

      res.status(201).json({ success: true, message: "Conversation ready.", data: conversation });
    },
  );

  /**
   * @description Get tenant conversations
   * @route GET /api/v1/conversations/tenant
   * @access Private
   * @param {number} req.query as unknown.page - Page
   * @param {number} req.query as unknown.limit - Limit
   * @param {string} req.query.page - Page
   * @param {string} req.query.limit - Limit
   */
  getTenantConversations = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      const { page, limit } = req.query as unknown as { page: number; limit: number };

      const conversations = await conversationService.listForHost(req.user.userId, page, limit);
      res.json({ success: true, data: conversations });
    },
  );

  /**
   * @description Get my conversations
   * @route GET /api/v1/conversations/mine
   * @access Private (guest)
   * @param {number} req.query as unknown.page - Page
   * @param {number} req.query as unknown.limit - Limit
   * @param {string} req.query.page - Page
   * @param {string} req.query.limit - Limit
   */
  getMyConversations = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      const { page, limit } = req.query as unknown as { page: number; limit: number };

      const conversations = await conversationService.listForGuest(req.user.userId, page, limit);
      res.json({ success: true, data: conversations });
    },
  );
}

export const conversationController = new ConversationController();

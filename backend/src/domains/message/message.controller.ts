import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { messageService } from "./message.service";
import { AppError } from "../../utils/AppError";

export class MessageController {
  /**
   * @description Get messages
   * @route GET /api/v1/conversations/:conversationId/messages
   * @access Private
   * @param {number} req.query as unknown.page - Page
   * @param {number} req.query as unknown.limit - Limit
   * @param {string} req.query.page - Page
   * @param {string} req.query.limit - Limit
   * @param {string} req.params.conversationId - Conversation id
   */
  getMessages = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      const { page, limit } = req.query as unknown as { page: number; limit: number };
      const conversationId = req.params["conversationId"] as string;

      const messages = await messageService.listMessages(
        conversationId,
        req.user.userId,
        page,
        limit,
      );
      res.json({ success: true, data: messages });
    },
  );

  /**
   * @description Send message
   * @route POST /api/v1/conversations/:conversationId/messages
   * @access Private
   * @param {string} req.body.body - Body
   * @param {string} req.params.conversationId - Conversation id
   */
  sendMessage = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      const conversationId = req.params["conversationId"] as string;
      const { body } = req.body as { body: string };

      const message = await messageService.sendMessage({
        conversationId,
        senderId: req.user.userId,
        body,
      });

      res.status(201).json({ success: true, data: message });
    },
  );

  /**
   * @description Mark conversation read
   * @route PATCH /api/v1/conversations/:conversationId/read
   * @access Private
   * @param {string} req.params.conversationId - Conversation id
   */
  markConversationRead = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      const conversationId = req.params["conversationId"] as string;

      await messageService.markRead(conversationId, req.user.userId);
      res.json({ success: true });
    },
  );
}

export const messageController = new MessageController();

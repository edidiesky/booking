import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { messageController } from "./message.controller";
import { sendMessageSchema } from "./message.validator";
import { listQuerySchema } from "../conversation/conversation.validator";

const messageRouter = Router();

messageRouter.get(
  "/:conversationId/messages",
  authenticate,
  validate(listQuerySchema, "query"),
  messageController.getMessages,
);
messageRouter.post(
  "/:conversationId/messages",
  authenticate,
  validate(sendMessageSchema),
  messageController.sendMessage,
);
messageRouter.patch(
  "/:conversationId/read",
  authenticate,
  messageController.markConversationRead,
);

export default messageRouter;

import { Router } from "express";
import { authenticate, authorize, requireTenantMember } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { conversationController } from "./conversation.controller";
import { startConversationSchema, listQuerySchema } from "./conversation.validator";

const conversationRouter = Router();

/**
 * 1. RLS scoped for the tenant routes
 * 2. RLS not scoped for guest since they will not have tenant id
 */
conversationRouter.post("/",      authenticate, requireTenantMember, validate(startConversationSchema), conversationController.startConversation);
conversationRouter.get("/tenant", authenticate, requireTenantMember, validate(listQuerySchema, "query"), conversationController.getTenantConversations);

conversationRouter.get("/mine",   authenticate, authorize("guest"), validate(listQuerySchema, "query"), conversationController.getMyConversations);

export default conversationRouter;
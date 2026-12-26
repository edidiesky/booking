import { Router } from "express";
import { authenticate, requireTenantMember } from "../../middleware/auth.middleware";
import { notificationController } from "./notification.controller";

const router = Router();
router.get("/tenant", authenticate, requireTenantMember, notificationController.getTenantNotifications);
router.get("/me",     authenticate,                      notificationController.getMyNotifications);

export default router;
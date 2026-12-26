import { Router } from "express";
import { authenticate, requireTenantMember } from "../../middleware/auth.middleware";
import { sellerNotificationController } from "./seller.notification.controller";

const router = Router();

router.get("/",                authenticate, requireTenantMember, sellerNotificationController.listSellerNotifications);
router.get("/unread-count",    authenticate, requireTenantMember, sellerNotificationController.getUnreadCount);
router.patch("/:id/read",      authenticate, requireTenantMember, sellerNotificationController.markNotificationRead);
router.patch("/read-all",      authenticate, requireTenantMember, sellerNotificationController.markAllNotificationsRead);

export default router;
import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { userNotificationController } from "./user-notification.controller";

const router = Router();

router.get("/",             authenticate, userNotificationController.listUserNotifications);
router.patch("/:id/read",   authenticate, userNotificationController.markUserNotificationRead);
router.patch("/read-all",   authenticate, userNotificationController.markAllUserNotificationsRead);

export default router;
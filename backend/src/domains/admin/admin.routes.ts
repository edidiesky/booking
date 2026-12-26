import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { authorize } from "../../middleware/auth.middleware";
import { adminController } from "./admin.controller";
import { requirePermission } from "../../middleware/require-permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import {
  ListStorefrontsAdminHandler,
  GetStorefrontStatsAdminHandler,
  GetStorefrontAdminHandler,
} from "../storefront/storefront.admin.controller";
import {
  adminListQuerySchema,
  adminTenantParamSchema,
} from "../storefront/storefront.admin.schema";

const router = Router();
router.use(authenticate, authorize("platform:admin"));
router.get("/stats", adminController.getPlatformStats);
router.get("/properties", adminController.listPropertiesAdmin);
router.get("/bookings", adminController.listBookingsAdmin);
router.get("/payments", adminController.listPaymentsAdmin);
router.get("/calendar", adminController.getCalendarAdmin);
router.get("/guests", adminController.listGuests);
router.get("/audit-logs", adminController.listAuditLogs);
router.get("/notifications", adminController.listNotificationsAdmin);
router.get(
  "/revenue-trend",
  requirePermission("payment", "read"),
  adminController.getAdminRevenueTrend,
);
router.get("/administrators", adminController.listAdministrators);
router.get("/escrow", requirePermission("escrow", "read"), adminController.listEscrow);
router.get(
  "/escrow/stats",
  requirePermission("escrow", "read"),
  adminController.getEscrowStats,
);
router.get(
  "/gantt/bookings-in-range",
  requirePermission("booking", "read"),
  adminController.getGanttBookingsInRange,
);
<<<<<<< HEAD
router.post("/administrators/:userId/promote", adminController.promoteAdministrator);
router.post("/administrators/:userId/demote", adminController.demoteAdministrator);
router.get("/tenants/:tenantId/activity", adminController.getTenantActivity);
=======
router.post("/administrators/:userId/promote", PromoteAdministratorHandler);
router.post("/administrators/:userId/demote", DemoteAdministratorHandler);
router.get("/tenants/:tenantId/activity", GetTenantActivityHandler);
router.get("/storefronts/stats", GetStorefrontStatsAdminHandler);
router.get(
  "/storefronts",
  validate(adminListQuerySchema, "query"),
  ListStorefrontsAdminHandler,
);
router.get(
  "/storefronts/:tenantId",
  validate(adminTenantParamSchema, "params"),
  GetStorefrontAdminHandler,
);
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7

export default router;

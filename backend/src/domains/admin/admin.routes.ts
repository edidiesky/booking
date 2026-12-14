import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { authorize } from "../../middleware/auth.middleware";
import {
  ListGuestsHandler,
  ListAdministratorsHandler,
  PromoteAdministratorHandler,
  DemoteAdministratorHandler,
  ListAuditLogsHandler,
  ListPropertiesAdminHandler,
  ListBookingsAdminHandler,
  ListPaymentsAdminHandler,
  GetCalendarAdminHandler,
  GetTenantActivityHandler,
  GetPlatformStatsHandler,
  ListNotificationsAdminHandler,
  GetAdminRevenueTrendHandler,
  ListEscrowHandler,
  GetEscrowStatsHandler,
  GetGanttBookingsInRangeHandler,
} from "./admin.controller";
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
router.get("/stats", GetPlatformStatsHandler);
router.get("/properties", ListPropertiesAdminHandler);
router.get("/bookings", ListBookingsAdminHandler);
router.get("/payments", ListPaymentsAdminHandler);
router.get("/calendar", GetCalendarAdminHandler);
router.get("/guests", ListGuestsHandler);
router.get("/audit-logs", ListAuditLogsHandler);
router.get("/notifications", ListNotificationsAdminHandler);
router.get(
  "/revenue-trend",
  requirePermission("payment", "read"),
  GetAdminRevenueTrendHandler,
);
router.get("/administrators", ListAdministratorsHandler);
router.get("/escrow", requirePermission("escrow", "read"), ListEscrowHandler);
router.get(
  "/escrow/stats",
  requirePermission("escrow", "read"),
  GetEscrowStatsHandler,
);
router.get(
  "/gantt/bookings-in-range",
  requirePermission("booking", "read"),
  GetGanttBookingsInRangeHandler,
);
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

export default router;

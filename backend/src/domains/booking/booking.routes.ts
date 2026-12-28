
import { Router } from "express";
import { authenticate, authorize, requireTenantMember } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/require-permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { bookingController } from "./booking.controller";

import {
  cancelSchema,
  initiateSchema,
  listQuerySchema,
  tenantListQuerySchema,
  transitionStatusSchema,
} from "./booking.validator";
import { requireInternalSecret } from "../../middleware/internal.middleware";

const router = Router();

// Guest
router.post("/", authenticate, authorize("guest"), validate(initiateSchema), bookingController.initiate);
router.get("/mine", authenticate, authorize("guest"), validate(listQuerySchema, "query"), bookingController.getMine);
router.patch("/:bookingId/cancel", authenticate, authorize("guest"), validate(cancelSchema), bookingController.cancel);

// Tenant reads
router.get(
  "/tenant",
  authenticate,
  requireTenantMember,
  requirePermission("booking", "read"),
  validate(tenantListQuerySchema, "query"),
  bookingController.listForTenant,
);
router.get(
  "/tenant/stats",
  authenticate,
  requireTenantMember,
  requirePermission("booking", "read"),
  bookingController.getTenantStats,
);
router.get(
  "/tenant/revenue-trend",
  authenticate,
  requireTenantMember,
  requirePermission("report", "read"),
  bookingController.getRevenueTrend,
);
router.post(
  "/tenant/export",
  authenticate,
  requireTenantMember,
  requirePermission("booking", "export"),
  bookingController.exportForTenant,
);
router.get(
  "/property/:propertyId/performance",
  authenticate,
  requireTenantMember,
  requirePermission("report", "read"),
  bookingController.getPropertyPerformance,
);

// Internal
router.post("/internal/:bookingId/cancel", requireInternalSecret, bookingController.cancelInternal);

// Shared read
router.get("/:bookingId", authenticate, bookingController.getById);

// Tenant mutations
router.patch(
  "/:bookingId/checkin",
  authenticate,
  requireTenantMember,
  requirePermission("booking", "update"),
  bookingController.checkIn,
);
router.patch(
  "/:bookingId/checkout",
  authenticate,
  requireTenantMember,
  requirePermission("booking", "update"),
  bookingController.checkOut,
);
router.patch(
  "/:bookingId/status",
  authenticate,
  requireTenantMember,
  requirePermission("booking", "approve"),
  validate(transitionStatusSchema),
  bookingController.transitionStatus,
);

export default router;
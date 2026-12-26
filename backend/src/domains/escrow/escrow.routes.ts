import { Router } from "express";
import {
  authenticate,
  requireTenantMember,
} from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/require-permission.middleware";
import { escrowController } from "./escrow.controller";
import { validate } from "../../middleware/validate.middleware";
import { tenantEscrowQuerySchema } from "./escrow.validator";

const router = Router();

router.get(
  "/",
  authenticate,
  requireTenantMember,
  requirePermission("escrow", "read"),
  validate(tenantEscrowQuerySchema, "query"),
  escrowController.getTenantEscrow,
);
router.get(
  "/stats",
  authenticate,
  requireTenantMember,
  requirePermission("escrow", "read"),
  escrowController.getTenantEscrowStats,
);
router.get(
  "/export",
  authenticate,
  requireTenantMember,
  requirePermission("report", "export"),
  escrowController.exportTenantEscrow,
);
router.get(
  "/booking/:bookingId",
  authenticate,
  requireTenantMember,
  requirePermission("escrow", "read"),
  escrowController.getEscrowByBooking,
);
export default router;

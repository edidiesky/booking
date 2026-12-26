import { Router } from "express";
import { authenticate, requireTenantMember } from "../../middleware/auth.middleware";
import { invoiceController } from "./invoice.controller";
import { requirePermission } from "../../middleware/require-permission.middleware";

const router = Router();

router.get("/guest/:bookingId", authenticate, invoiceController.getGuestInvoice);
router.get(
  "/host/:bookingId",
  authenticate,
  requireTenantMember,
  requirePermission("report", "read"),
  invoiceController.getHostStatement,
);

export default router;
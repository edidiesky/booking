import { Router } from "express";
import { authenticate, requireTenantMember } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { renterController } from "./renter.controller";
import { createRenterSchema } from "./renter.validator";
import { requirePermission } from "../../middleware/require-permission.middleware";

const router = Router();
router.post(
  "/",
  authenticate,
  requireTenantMember,
  requirePermission("user", "update"),
  validate(createRenterSchema),
  renterController.createRenter,
);
router.get(
  "/",
  authenticate,
  requireTenantMember,
  requirePermission("user", "read"),
  renterController.listRenters,
);
router.get(
  "/export",
  authenticate,
  requireTenantMember,
  requirePermission("report", "export"),
  renterController.exportTenantRenters,
);
router.get(
  "/:id",
  authenticate,
  requireTenantMember,
  requirePermission("user", "read"),
  renterController.getRenterDetail,
);

export default router;
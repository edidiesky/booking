
import { Router } from "express";
import { authenticate, requireTenantMember } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/require-permission.middleware";
import { invitationController } from "./invitation.controller";

const router = Router();

router.post(
  "/",
  authenticate,
  requireTenantMember,
  requirePermission("role", "assign"),
  invitationController.createInvitation,
);
router.get(
  "/",
  authenticate,
  requireTenantMember,
  requirePermission("role", "read"),
  invitationController.listInvitations,
);
router.delete(
  "/:email",
  authenticate,
  requireTenantMember,
  requirePermission("role", "revoke"),
  invitationController.revokeInvitation,
);

router.post("/accept", invitationController.acceptInvitation);

export default router;
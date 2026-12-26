
import { Router } from "express";
import { authenticate, authorize, requireTenantMember } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/require-permission.middleware";
import { roleController } from "./role.controller";

const router = Router();

router.get("/", authenticate, roleController.listRoles);

router.get(
  "/tenant",
  authenticate,
  requireTenantMember,
  requirePermission("role", "read"),
  roleController.getTenantRoles,
);
router.get(
  "/tenant/list",
  authenticate,
  requireTenantMember,
  requirePermission("role", "read"),
  roleController.getTenantRoleList,
);
router.get(
  "/tenant/roles/:roleId",
  authenticate,
  requireTenantMember,
  requirePermission("role", "read"),
  roleController.getRoleDetail,
);
router.get(
  "/tenant/users/:userId",
  authenticate,
  requireTenantMember,
  requirePermission("role", "read"),
  roleController.getUserRole,
);
router.get(
  "/tenant/users/:userId/permissions",
  authenticate,
  requireTenantMember,
  requirePermission("permission", "read"),
  roleController.getUserPermissions,
);
router.get(
  "/tenant/users/:userId/permissions/resolved",
  authenticate,
  requireTenantMember,
  requirePermission("permission", "read"),
  roleController.getResolvedPermissions,
);

router.post(
  "/tenant/roles",
  authenticate,
  requireTenantMember,
  authorize("host:admin"),
  requirePermission("permission", "assign"),
  roleController.createCustomRole,
);
router.patch(
  "/tenant/roles/:roleId/permissions",
  authenticate,
  requireTenantMember,
  authorize("host:admin"),
  requirePermission("permission", "assign"),
  roleController.updateRolePermissions,
);
router.post(
  "/tenant/assign",
  authenticate,
  requireTenantMember,
  authorize("host:admin"),
  requirePermission("role", "assign"),
  roleController.assignRole,
);
router.delete(
  "/tenant/users/:userId/revoke",
  authenticate,
  requireTenantMember,
  authorize("host:admin"),
  requirePermission("role", "revoke"),
  roleController.revokeRole,
);
router.post(
  "/tenant/users/permissions",
  authenticate,
  requireTenantMember,
  authorize("host:admin"),
  requirePermission("permission", "assign"),
  roleController.grantUserPermission,
);
router.delete(
  "/tenant/users/:userId/permissions/:permissionId",
  authenticate,
  requireTenantMember,
  authorize("host:admin"),
  requirePermission("permission", "revoke"),
  roleController.revokeUserPermission,
);

export default router;
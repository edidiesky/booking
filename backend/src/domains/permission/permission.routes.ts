import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { permissionController } from "./permission.controller";

const router = Router();

// View permissions (any host member)
router.get("/",              authenticate, authorize("host:admin", "host:inspector", "platform:admin"), permissionController.listPermissions);
router.get("/role/:roleId",  authenticate, authorize("host:admin", "host:inspector", "platform:admin"), permissionController.getPermissionsByRole);

// Modify role permissions (platform:admin only - system roles are protected)
router.post("/role/add",     authenticate, authorize("platform:admin"), permissionController.addPermissionToRole);
router.post("/role/remove",  authenticate, authorize("platform:admin"), permissionController.removePermissionFromRole);

export default router;

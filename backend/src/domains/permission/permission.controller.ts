import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { permissionService } from "./permission.service";
import { AppError }          from "../../utils/AppError";

export class PermissionController {
  /**
   * @description List permissions
   * @route GET /api/v1/permissions
   * @access Private (host:admin:host:inspector:platform:admin)
   */
  listPermissions = asyncHandler(async (_req: Request, res: Response): Promise<void> => {
    const permissions = await permissionService.listAll();
    res.status(200).json({ success: true, data: permissions });
  });

  /**
   * @description Get permissions by role
   * @route GET /api/v1/permissions/role/:roleId
   * @access Private (host:admin:host:inspector:platform:admin)
   * @param {string} req.params.roleId - Role id
   */
  getPermissionsByRole = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { roleId } = req.params as { roleId: string };
    const permissions = await permissionService.getByRole(roleId);
    res.status(200).json({ success: true, data: permissions });
  });

  /**
   * @description Add permission to role
   * @route POST /api/v1/permissions/role/add
   * @access Private (platform:admin)
   */
  addPermissionToRole = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    await permissionService.addPermissionToRole(req.body, req.user.userId, req.tenantId);
    res.status(200).json({ success: true, message: "Permission added to role." });
  });

  /**
   * @description Remove permission from role
   * @route POST /api/v1/permissions/role/remove
   * @access Private (platform:admin)
   */
  removePermissionFromRole = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    await permissionService.removePermissionFromRole(req.body, req.user.userId, req.tenantId);
    res.status(200).json({ success: true, message: "Permission removed from role." });
  });
}

export const permissionController = new PermissionController();

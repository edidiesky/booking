import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { roleService } from "./role.service";
import { AppError }    from "../../utils/AppError";

export class RoleController {
  /**
   * @description List roles
   * @route GET /api/v1/roles
   * @access Private
   */
  listRoles = asyncHandler(async (_req: Request, res: Response): Promise<void> => {
    const roles = await roleService.listRoles();
    res.status(200).json({ success: true, data: roles });
  });

  /**
   * @description Get tenant roles
   * @route GET /api/v1/roles/tenant
   * @access Private (role:read)
   */
  getTenantRoles = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const roles = await roleService.getTenantRoles(req.tenantId);
    res.status(200).json({ success: true, data: roles });
  });

  /**
   * @description Get tenant role list
   * @route GET /api/v1/roles/tenant/list
   * @access Private (role:read)
   */
  getTenantRoleList = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const roles = await roleService.listRolesForTenant(req.tenantId);
    res.status(200).json({ success: true, data: roles });
  });

  /**
   * @description Get role detail
   * @route GET /api/v1/roles/tenant/roles/:roleId
   * @access Private (role:read)
   * @param {string} req.params.roleId - Role id
   */
  getRoleDetail = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const { roleId } = req.params as { roleId: string };
    const detail = await roleService.getRoleDetail(roleId, req.tenantId);
    res.status(200).json({ success: true, data: detail });
  });

  /**
   * @description Create custom role
   * @route POST /api/v1/roles/tenant/roles
   * @access Private (host:admin, permission:assign)
   */
  createCustomRole = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user)     throw AppError.unauthorized();
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const detail = await roleService.createCustomRole(req.tenantId, req.user.userId, req.body);
    res.status(201).json({ success: true, message: "Role created.", data: detail });
  });

  /**
   * @description Update role permissions
   * @route PATCH /api/v1/roles/tenant/roles/:roleId/permissions
   * @access Private (host:admin, permission:assign)
   * @param {string} req.params.roleId - Role id
   */
  updateRolePermissions = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user)     throw AppError.unauthorized();
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const { roleId } = req.params as { roleId: string };
    const detail = await roleService.updateRolePermissions(roleId, req.tenantId, req.user.userId, req.body);
    res.status(200).json({ success: true, message: "Role updated.", data: detail });
  });

  /**
   * @description Get user role
   * @route GET /api/v1/roles/tenant/users/:userId
   * @access Private (role:read)
   * @param {string} req.params.userId - User id
   */
  getUserRole = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const { userId } = req.params as { userId: string };
    const role = await roleService.getUserRole(userId, req.tenantId);
    res.status(200).json({ success: true, data: role });
  });

  /**
   * @description Assign role
   * @route POST /api/v1/roles/tenant/assign
   * @access Private (host:admin, role:assign)
   */
  assignRole = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user)     throw AppError.unauthorized();
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");

    const result = await roleService.assignRole({
      userId:       req.user.userId,
      tenantId:     req.tenantId,
      assignedById: req.user.userId,
      body:         req.body,
    });

    res.status(200).json({ success: true, message: "Role assigned.", data: result });
  });

  /**
   * @description Revoke role
   * @route DELETE /api/v1/roles/tenant/users/:userId/revoke
   * @access Private (host:admin, role:revoke)
   * @param {string} req.params.userId - User id
   */
  revokeRole = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user)     throw AppError.unauthorized();
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");

    const { userId } = req.params as { userId: string };

    await roleService.revokeRole({
      userId,
      tenantId:         req.tenantId,
      requestingUserId: req.user.userId,
    });

    res.status(200).json({ success: true, message: "Role revoked." });
  });

  /**
   * @description Grant user permission
   * @route POST /api/v1/roles/tenant/users/permissions
   * @access Private (host:admin, permission:assign)
   */
  grantUserPermission = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user)     throw AppError.unauthorized();
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");

    const result = await roleService.grantUserPermission({
      tenantId:     req.tenantId,
      assignedById: req.user.userId,
      body:         req.body,
    });

    res.status(200).json({ success: true, message: "Permission override applied.", data: result });
  });

  /**
   * @description Get user permissions
   * @route GET /api/v1/roles/tenant/users/:userId/permissions
   * @access Private (permission:read)
   * @param {string} req.params.userId - User id
   */
  getUserPermissions = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const { userId } = req.params as { userId: string };
    const overrides = await roleService.getUserPermissions(userId, req.tenantId);
    res.status(200).json({ success: true, data: overrides });
  });

  /**
   * @description Revoke user permission
   * @route DELETE /api/v1/roles/tenant/users/:userId/permissions/:permissionId
   * @access Private (host:admin, permission:revoke)
   * @param {string} req.params.userId - User id
   * @param {string} req.params.permissionId - Permission id
   */
  revokeUserPermission = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user)     throw AppError.unauthorized();
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");

    const { userId, permissionId } = req.params as { userId: string; permissionId: string };

    await roleService.revokeUserPermission({
      userId,
      tenantId:         req.tenantId,
      permissionId,
      requestingUserId: req.user.userId,
    });

    res.status(200).json({ success: true, message: "Permission override removed." });
  });

  /**
   * @description Get resolved permissions
   * @route GET /api/v1/roles/tenant/users/:userId/permissions/resolved
   * @access Private (permission:read)
   * @param {string} req.params.userId - User id
   */
  getResolvedPermissions = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const { userId } = req.params as { userId: string };
    const result = await roleService.getResolvedPermissions(userId, req.tenantId);
    res.status(200).json({ success: true, data: result });
  });
}

export const roleController = new RoleController();

import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { auditService, type ListTenantAuditLogsQuery } from "./audit.service";
import { AppError } from "../../utils/AppError";

export class AuditController {
  /**
   * @description Get tenant audit logs
   * @route GET /api/v1/audit/tenant
   * @access Private
   */
  getTenantAuditLogs = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const logs = await auditService.listTenantAuditLogs(req.tenantId, req.query as unknown as ListTenantAuditLogsQuery);
    res.status(200).json({ success: true, data: logs });
  });

  /**
   * @description Get my audit logs
   * @route GET /api/v1/audit/me
   * @access Private
   * @param {number} req.query as unknown.page - Page
   * @param {number} req.query as unknown.limit - Limit
   * @param {string} req.query.page - Page
   * @param {string} req.query.limit - Limit
   */
  getMyAuditLogs = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const { page, limit } = req.query as unknown as { page: number; limit: number };
    const logs = await auditService.listMyAuditLogs(req.user.userId, page, limit);
    res.status(200).json({ success: true, data: logs });
  });
}

export const auditController = new AuditController();

import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { adminService } from "./admin.service";
import { AppError } from "@booking/shared";
import { BookingStatus } from "../../types";

function pageParams(req: Request) {
  return {
    page: Number(req.query["page"] ?? 1),
    limit: Number(req.query["limit"] ?? 20),
  };
}

export class AdminController {
  /**
   * @description Get platform stats
   * @route GET /api/v1/admin/stats
   * @access Private (platform:admin)
   */
  getPlatformStats = asyncHandler(
    async (_req: Request, res: Response): Promise<void> => {
      const data = await adminService.getPlatformStats();
      res.status(200).json({ success: true, data });
    },
  );

  /**
   * @description List guests
   * @route GET /api/v1/admin/guests
   * @access Private (platform:admin)
   */
  listGuests = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { page, limit } = pageParams(req);
      res
        .status(200)
        .json({
          success: true,
          data: await adminService.listGuests(page, limit),
        });
    },
  );

  /**
   * @description List administrators
   * @route GET /api/v1/admin/administrators
   * @access Private (platform:admin)
   */
  listAdministrators = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { page, limit } = pageParams(req);
      res
        .status(200)
        .json({
          success: true,
          data: await adminService.listAdministrators(page, limit),
        });
    },
  );

  /**
   * @description Promote administrator
   * @route POST /api/v1/admin/administrators/:userId/promote
   * @access Private (platform:admin)
   * @param {string} req.params.userId - User id
   */
  promoteAdministrator = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const data = await adminService.promoteToAdministrator(
        req.params["userId"] as string,
      );
      res
        .status(200)
        .json({
          success: true,
          message: "User promoted to platform administrator.",
          data,
        });
    },
  );

  /**
   * @description Demote administrator
   * @route POST /api/v1/admin/administrators/:userId/demote
   * @access Private (platform:admin)
   * @param {string} req.params.userId - User id
   */
  demoteAdministrator = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const data = await adminService.demoteAdministrator(
        req.params["userId"] as string,
      );
      res
        .status(200)
        .json({ success: true, message: "Administrator access revoked.", data });
    },
  );

  /**
   * @description List escrow
   * @route GET /api/v1/admin/escrow
   * @access Private (platform:admin, escrow:read)
   */
  listEscrow = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { page, limit } = pageParams(req);
      res
        .status(200)
        .json({
          success: true,
          data: await adminService.listEscrow(page, limit),
        });
    },
  );

  /**
   * @description List audit logs
   * @route GET /api/v1/admin/audit-logs
   * @access Private (platform:admin)
   */
  listAuditLogs = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { page, limit } = pageParams(req);
      res
        .status(200)
        .json({
          success: true,
          data: await adminService.listAuditLogs(page, limit),
        });
    },
  );

  /**
   * @description List properties admin
   * @route GET /api/v1/admin/properties
   * @access Private (platform:admin)
   */
  listPropertiesAdmin = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { page, limit } = pageParams(req);
      res
        .status(200)
        .json({
          success: true,
          data: await adminService.listProperties(page, limit),
        });
    },
  );

  /**
   * @description List bookings admin
   * @route GET /api/v1/admin/bookings
   * @access Private (platform:admin)
   * @param {string} req.query.status - Status
   */
  listBookingsAdmin = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { page, limit } = pageParams(req);
      const status = req.query["status"] as BookingStatus | undefined;
      res
        .status(200)
        .json({
          success: true,
          data: await adminService.listBookings(page, limit, status),
        });
    },
  );

  /**
   * @description List payments admin
   * @route GET /api/v1/admin/payments
   * @access Private (platform:admin)
   */
  listPaymentsAdmin = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { page, limit } = pageParams(req);
      res
        .status(200)
        .json({
          success: true,
          data: await adminService.listPayments(page, limit),
        });
    },
  );

  /**
   * @description Get calendar admin
   * @route GET /api/v1/admin/calendar
   * @access Private (platform:admin)
   * @param {string} req.query.startDate - Start date
   * @param {string} req.query.endDate - End date
   */
  getCalendarAdmin = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const startDate = req.query["startDate"] as string;
      const endDate = req.query["endDate"] as string;
      if (!startDate || !endDate)
        throw AppError.badRequest("startDate and endDate are required.");
      const data = await adminService.getCalendar(startDate, endDate);
      res.status(200).json({ success: true, data });
    },
  );

  /**
   * @description Get tenant activity
   * @route GET /api/v1/admin/tenants/:tenantId/activity
   * @access Private (platform:admin)
   * @param {string} req.params.tenantId - Tenant id
   */
  getTenantActivity = asyncHandler(async (req, res) => {
    const { page, limit } = pageParams(req);
    const data = await adminService.getTenantActivity(
      req.params["tenantId"] as string,
      page,
      limit,
    );
    res.status(200).json({ success: true, data });
  });

  /**
   * @description List notifications admin
   * @route GET /api/v1/admin/notifications
   * @access Private (platform:admin)
   * @param {string} req.query.tenantId - Tenant id
   */
  listNotificationsAdmin = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { page, limit } = pageParams(req);
      const tenantId = req.query["tenantId"] as string | undefined;
      const data = await adminService.listNotifications(page, limit, tenantId);
      res.status(200).json({ success: true, data });
    },
  );

  /**
   * @description Get admin revenue trend
   * @route GET /api/v1/admin/revenue-trend
   * @access Private (platform:admin, payment:read)
   * @param {string} req.query.range - Range
   */
  getAdminRevenueTrend = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const rangeParam = (req.query["range"] as string) ?? "7-days";
      const data = await adminService.getRevenueTrend(rangeParam);
      res.status(200).json({ success: true, data });
    },
  );

  /**
   * @description Get escrow stats
   * @route GET /api/v1/admin/escrow/stats
   * @access Private (platform:admin, escrow:read)
   */
  getEscrowStats = asyncHandler(async (_req, res) => {
    const data = await adminService.getEscrowStats();
    res.status(200).json({ success: true, data });
  });

  /**
   * @description Get gantt bookings in range
   * @route GET /api/v1/admin/gantt/bookings-in-range
   * @access Private (platform:admin, booking:read)
   * @param {string} req.query.from - From
   * @param {string} req.query.to - To
   */
  getGanttBookingsInRange = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const from = req.query["from"] as string;
      const to = req.query["to"] as string;
      const data = await adminService.getGanttBookingsInRange(from, to);
      res.status(200).json({ success: true, data });
    },
  );
}

export const adminController = new AdminController();

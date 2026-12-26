import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { AppError } from "../../utils/AppError";
import { buildPaginationMeta } from "../../utils/pagination";
import { escrowService } from "./escrow.service";

export class EscrowController {
  /**
   * @description Get tenant escrow
   * @route GET /api/v1/escrow
   * @access Private (escrow:read)
   * @param {number} req.query as unknown.page - Page
   * @param {number} req.query as unknown.limit - Limit
   * @param {string} req.query.page - Page
   * @param {string} req.query.limit - Limit
   */
  getTenantEscrow = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");

      const { page, limit } = req.query as unknown as {
        page: number;
        limit: number;
      };
      const [records, total] = await Promise.all([
        escrowService.listByTenant(req.tenantId, page, limit),
        escrowService.countByTenant(req.tenantId),
      ]);
      res.status(200).json({
        success: true,
        data: records,
        meta: buildPaginationMeta(page, limit, total),
      });
    },
  );

  /**
   * @description Get tenant escrow stats
   * @route GET /api/v1/escrow/stats
   * @access Private (escrow:read)
   */
  getTenantEscrowStats = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const stats = await escrowService.getStatsForTenant(req.tenantId);
      res.status(200).json({ success: true, data: stats });
    },
  );

  /**
   * @description Get escrow by booking
   * @route GET /api/v1/escrow/booking/:bookingId
   * @access Private (escrow:read)
   * @param {string} req.params.bookingId - Booking id
   */
  getEscrowByBooking = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const record = await escrowService.findByBookingId(
        req.params["bookingId"] as string,
      );
      if (!record) throw AppError.notFound("Escrow record not found.");
      if (
        req.user?.userType !== "platform:admin" &&
        record.tenant_id !== req.tenantId
      ) {
        throw AppError.forbidden("Access denied.");
      }
      res.status(200).json({ success: true, data: record });
    },
  );

  /**
   * @description Export tenant escrow
   * @route GET /api/v1/escrow/export
   * @access Private (report:export)
   */
  exportTenantEscrow = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const tenantId = req.tenantId;

      const { nanoid } = await import("nanoid");
      const { enqueueExportJob, runExportJob } =
        await import("../../utils/runExportJob");

      const jobId = nanoid(21);
      await enqueueExportJob(jobId);
      res.status(202).json({ success: true, data: { jobId } });

      await escrowService.logAudit({
        action: "exported",
        resource: "escrow_pdf",
        tenantId,
        userId: req.user?.userId,
        req,
      });

      void runExportJob(
        jobId,
        async () => {
          const records = await escrowService.listByTenant(tenantId, 1, 1000);
          return {
            title: "Escrow Export",
            subtitle: "All escrow records for your properties",
            generatedAt: new Date(),
            columns: [
              { key: "ref", label: "Booking Ref" },
              { key: "status", label: "Status" },
              { key: "amount", label: "Amount (₦)", align: "right" as const },
              {
                key: "payout",
                label: "Host Payout (₦)",
                align: "right" as const,
              },
              { key: "heldAt", label: "Held" },
              { key: "releasedAt", label: "Released" },
            ],
            rows: records.map((e) => ({
              ref: e.booking_ref ?? "—",
              status: e.status,
              amount: Number(e.amount_ngn).toLocaleString("en-NG"),
              payout: Number(e.host_payout_ngn).toLocaleString("en-NG"),
              heldAt: new Date(e.held_at).toLocaleDateString("en-NG"),
              releasedAt: e.released_at
                ? new Date(e.released_at).toLocaleDateString("en-NG")
                : "—",
            })),
          };
        },
        `escrow_export_${tenantId}`,
      );
    },
  );
}

export const escrowController = new EscrowController();

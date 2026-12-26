import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { paymentService } from "./payment.service";
import { AppError } from "../../utils/AppError";
import { PaymentGateway } from "../../types";
import { buildPaginationMeta } from "../../utils/pagination";
import type { PaymentStatus } from "../../types";

export class PaymentController {
  /**
   * @description Get tenant payments
   * @route GET /api/v1/payments/tenant
   * @access Private (payment:read)
   * @param {number} req.query as unknown.page - Page
   * @param {number} req.query as unknown.limit - Limit
   * @param {PaymentStatus} [req.query as unknown.status] - Status
   * @param {PaymentGateway} [req.query as unknown.gateway] - Gateway
   * @param {string} req.query.page - Page
   * @param {string} req.query.limit - Limit
   * @param {string} req.query.status - Status
   * @param {string} req.query.gateway - Gateway
   */
  getTenantPayments = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const { page, limit, status, gateway } = req.query as unknown as {
        page: number;
        limit: number;
        status?: PaymentStatus;
        gateway?: PaymentGateway;
      };
      const filters = { status, gateway };

      const [data, total] = await Promise.all([
        paymentService.listByTenant(req.tenantId, page, limit, filters),
        paymentService.countByTenant(req.tenantId, filters),
      ]);
      

      res.status(200).json({
        success: true,
        data,
        meta: buildPaginationMeta(page, limit, total),
      });
    },
  );

  /**
   * @description Initialize payment
   * @route POST /api/v1/payments/initialize
   * @access Private
   * @param {string} req.body.bookingId - Booking id
   * @param {PaymentGateway} req.body.gateway - Gateway
   * @param {string} req.body.callbackUrl - Callback url
   * @param {string} [req.body.phone] - Phone
   */
  initializePayment = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();

      const body = req.body as {
        bookingId: string;
        gateway: PaymentGateway;
        callbackUrl: string;
        phone?: string;
      };
      const guest = await paymentService.findByIdUser(req.user.userId);
      if (!guest?.email) {
        throw AppError.badRequest(
          "Your account has no email on file. Please update your profile before paying.",
        );
      }

      const result = await paymentService.initializePayment({
        bookingId: body.bookingId,
        guestUserId: req.user.userId,
        email: guest.email,
        gateway: body.gateway,
        callbackUrl: body.callbackUrl,
        phone: body.phone,
      });

      res
        .status(200)
        .json({ success: true, message: "Payment initialized.", data: result });
    },
  );

  /**
   * @description Get payment by booking
   * @route GET /api/v1/payments/booking/:bookingId
   * @access Private
   * @param {string} req.params.bookingId - Booking id
   */
  getPaymentByBooking = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const payment = await paymentService.findByBookingId(
        req.params["bookingId"] as string,
      );
      if (!payment) throw AppError.notFound("No payment found for this booking.");
      res.status(200).json({ success: true, data: payment });
    },
  );

  /**
   * @description Get tenant payment stats
   * @route GET /api/v1/payments/tenant/stats
   * @access Private (payment:read)
   */
  getTenantPaymentStats = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const stats = await paymentService.getStatsForTenant(req.tenantId);
      res.status(200).json({ success: true, data: stats });
    },
  );

  /**
   * @description Export tenant payments
   * @route POST /api/v1/payments/tenant/export
   * @access Private (report:export)
   */
  exportTenantPayments = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const tenantId = req.tenantId;

      const { nanoid } = await import("nanoid");
      const { enqueueExportJob, runExportJob } =
        await import("../../utils/runExportJob");

      const jobId = nanoid(21);
      await enqueueExportJob(jobId);
      res.status(202).json({ success: true, data: { jobId } });

      await paymentService.logAudit({
        action: "exported",
        resource: "payments_pdf",
        tenantId,
        userId: req.user?.userId,
        req,
      });

      void runExportJob(
        jobId,
        async () => {
          const payments = await paymentService.listByTenant(
            tenantId,
            1,
            1000,
          );
          const total = payments
            .filter((p) => p.status === "success")
            .reduce((sum, p) => sum + Number(p.amount_ngn), 0);

          return {
            title: "Payments Export",
            subtitle: "All payments for your properties",
            generatedAt: new Date(),
            columns: [
              { key: "ref", label: "Booking Ref" },
              { key: "guest", label: "Guest" },
              { key: "gateway", label: "Gateway" },
              { key: "status", label: "Status" },
              { key: "paidAt", label: "Paid" },
              { key: "amount", label: "Amount (₦)", align: "right" as const },
            ],
            rows: payments.map((p) => ({
              ref: p.booking_ref,
              guest: [p.guest_first_name, p.guest_last_name]
                .filter(Boolean)
                .join(" "),
              gateway: p.gateway,
              status: p.status,
              paidAt: p.paid_at
                ? new Date(p.paid_at).toLocaleDateString("en-NG")
                : "—",
              amount: Number(p.amount_ngn).toLocaleString("en-NG"),
            })),
            totalsRow: {
              ref: "",
              guest: "",
              gateway: "",
              status: "",
              paidAt: "Total (successful)",
              amount: total.toLocaleString("en-NG"),
            },
          };
        },
        `payments_export_${tenantId}`,
      );
    },
  );
}

export const paymentController = new PaymentController();

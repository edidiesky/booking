import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { bookingService } from "./booking.service";
import { AppError } from "../../utils/AppError";
import { BookingStatus } from "../../types";
import { buildPaginationMeta } from "../../utils/pagination";

const PERFORMANCE_DAYS: Record<string, number> = { "7-days": 7, "3-weeks": 21, "3-months": 90 };

export class BookingController {
  /**
   * @description Hold rooms and create a booking awaiting payment
   * @route POST /api/v1/bookings
   * @access Private (guest)
   * @param {string} req.body.propertyId - Property to book
   * @param {string} req.body.roomTypeId - Room type to book
   * @param {string} req.body.checkIn - Check-in date (YYYY-MM-DD)
   * @param {string} req.body.checkOut - Check-out date (YYYY-MM-DD)
   * @param {number} req.body.roomsCount - Number of rooms
   * @param {number} req.body.guestCount - Number of guests
   * @param {string} [req.body.specialRequests] - Note for the host
   */
  initiate = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const body = req.body as {
      propertyId: string;
      roomTypeId: string;
      checkIn: string;
      checkOut: string;
      roomsCount: number;
      guestCount: number;
      specialRequests?: string;
    };
    const result = await bookingService.initiateBooking({
      propertyId: body.propertyId,
      roomTypeId: body.roomTypeId,
      guestUserId: req.user.userId,
      roomsCount: body.roomsCount,
      checkIn: body.checkIn,
      checkOut: body.checkOut,
      guestCount: body.guestCount,
      specialRequests: body.specialRequests,
    });
    res.status(201).json({ success: true, message: "Booking initiated. Proceed to payment.", data: result });
  });

  /**
   * @description List the signed-in guest's bookings
   * @route GET /api/v1/bookings/mine
   * @access Private (guest)
   * @param {string} [req.query.status] - Status filter
   * @param {string} [req.query.checkInAfter] - Earliest check-in
   * @param {string} [req.query.checkInBefore] - Latest check-in
   * @param {number} [req.query.page] - Page number
   * @param {number} [req.query.limit] - Page size
   */
  getMine = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const q = req.query as Record<string, string>;
    const bookings = await bookingService.getGuestBookings(req.user.userId, {
      status: q["status"] as BookingStatus | undefined,
      checkInAfter: q["checkInAfter"],
      checkInBefore: q["checkInBefore"],
      page: Number(q["page"] ?? 1),
      limit: Number(q["limit"] ?? 20),
    });
    res.status(200).json({ success: true, data: bookings });
  });

  /**
   * @description Get one booking the caller may see
   * @route GET /api/v1/bookings/:bookingId
   * @access Private
   * @param {string} req.params.bookingId - Booking ID
   */
  getById = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const booking = await bookingService.getBookingById(req.params["bookingId"] as string);
    if (req.user.userType === "guest" && booking.guestUserId !== req.user.userId) {
      throw AppError.forbidden("Access denied.");
    }
    res.status(200).json({ success: true, data: booking });
  });

  /**
   * @description Cancel the guest's own booking
   * @route PATCH /api/v1/bookings/:bookingId/cancel
   * @access Private (guest)
   * @param {string} req.params.bookingId - Booking ID
   * @param {string} [req.body.reason] - Cancellation reason
   */
  cancel = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const result = await bookingService.cancelBooking(
      req.params["bookingId"] as string,
      req.user.userId,
      (req.body as { reason?: string }).reason,
    );
    res.status(200).json({ success: true, message: "Booking cancelled.", data: result });
  });

  /**
   * @description Cancel a booking on behalf of the system
   * @route POST /api/v1/bookings/internal/:bookingId/cancel
   * @access Internal (x-internal-secret)
   * @param {string} req.params.bookingId - Booking ID
   * @param {string} [req.body.reason] - Cancellation reason
   */
  cancelInternal = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { reason } = req.body as { reason?: string };
    const booking = await bookingService.cancelBooking(
      req.params["bookingId"] as string,
      "system",
      reason ?? "Payment window expired.",
    );
    res.status(200).json({ success: true, data: booking });
  });

  /**
   * @description Check a guest in
   * @route PATCH /api/v1/bookings/:bookingId/checkin
   * @access Private (booking:update)
   * @param {string} req.params.bookingId - Booking ID
   */
  checkIn = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const result = await bookingService.checkIn(req.params["bookingId"] as string, req.user.userId);
    res.status(200).json({ success: true, message: "Guest checked in.", data: result });
  });

  /**
   * @description Check a guest out and release escrow
   * @route PATCH /api/v1/bookings/:bookingId/checkout
   * @access Private (booking:update)
   * @param {string} req.params.bookingId - Booking ID
   */
  checkOut = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const result = await bookingService.checkOut(req.params["bookingId"] as string, req.user.userId);
    res.status(200).json({ success: true, message: "Guest checked out. Escrow released.", data: result });
  });

  /**
   * @description Move a booking to another allowed status
   * @route PATCH /api/v1/bookings/:bookingId/status
   * @access Private (booking:approve)
   * @param {string} req.params.bookingId - Booking ID
   * @param {string} req.body.status - Target status
   */
  transitionStatus = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const { status } = req.body as { status: BookingStatus };
    const result = await bookingService.transitionStatus(
      req.tenantId,
      req.params["bookingId"] as string,
      status,
      req.user.userId,
    );
    res.status(200).json({ success: true, message: "Booking status updated.", data: result });
  });

  /**
   * @description List the tenant's bookings
   * @route GET /api/v1/bookings/tenant
   * @access Private (booking:read)
   * @param {number} req.query.page - Page number
   * @param {number} req.query.limit - Page size
   * @param {string[]} [req.query.status] - Status filter
   * @param {string} [req.query.search] - Search text
   * @param {string} [req.query.checkInFrom] - Earliest check-in
   * @param {string} [req.query.checkInTo] - Latest check-in
   */
  listForTenant = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const q = req.query as unknown as {
      page: number;
      limit: number;
      status?: BookingStatus[];
      search?: string;
      checkInFrom?: string;
      checkInTo?: string;
    };
    const { data, total } = await bookingService.getTenantBookings(req.tenantId, {
      page: q.page,
      limit: q.limit,
      statuses: q.status,
      search: q.search || undefined,
      checkInFrom: q.checkInFrom,
      checkInTo: q.checkInTo,
    });
    res.status(200).json({ success: true, data, meta: buildPaginationMeta(q.page, q.limit, total) });
  });

  /**
   * @description Get booking counts and totals for the tenant
   * @route GET /api/v1/bookings/tenant/stats
   * @access Private (booking:read)
   */
  getTenantStats = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const stats = await bookingService.getTenantBookingStats(req.tenantId);
    res.status(200).json({ success: true, data: stats });
  });

  /**
   * @description Get the revenue trend for the tenant
   * @route GET /api/v1/bookings/tenant/revenue-trend
   * @access Private (report:read)
   * @param {string} [req.query.range] - 7-days, 30-days or 90-days
   */
  getRevenueTrend = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const range = (req.query["range"] as string) ?? "7-days";
    const data = await bookingService.getRevenueTrend(req.tenantId, range);
    res.status(200).json({ success: true, data });
  });

  /**
   * @description Get one property's performance
   * @route GET /api/v1/bookings/property/:propertyId/performance
   * @access Private (report:read)
   * @param {string} req.params.propertyId - Property ID
   * @param {string} [req.query.range] - 7-days, 3-weeks or 3-months
   */
  getPropertyPerformance = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const days = PERFORMANCE_DAYS[(req.query["range"] as string) ?? "7-days"] ?? 7;
    const data = await bookingService.getPropertyPerformance(req.params["propertyId"] as string, req.tenantId, days);
    res.status(200).json({ success: true, data });
  });

  /**
   * @description Queue a PDF export of the bookings
   * @route POST /api/v1/bookings/tenant/export
   * @access Private (booking:export)
   */
  exportForTenant = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const tenantId = req.tenantId;
    const { nanoid } = await import("nanoid");
    const { enqueueExportJob, runExportJob } = await import("../../utils/runExportJob");
    const jobId = nanoid(21);
    await enqueueExportJob(jobId);
    res.status(202).json({ success: true, data: { jobId } });
    await bookingService.recordExport(tenantId, req.user?.userId, req);
    void runExportJob(jobId, () => bookingService.buildExportReport(tenantId), `bookings_export_${tenantId}`);
  });
}

export const bookingController = new BookingController();

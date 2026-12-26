import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { propertyService } from "./property.service";
import { AppError } from "../../utils/AppError";
import { PropertyAddress, PropertyStatus, PropertyType } from "../../types";
import { availabilityBroadcaster, logger } from "@booking/shared";
import { nanoid } from "nanoid";
import { buildPaginationMeta } from "../../utils/pagination";
const SORT_MODES = [
  "alphabetical",
  "price",
  "rating",
  "newest",
  "oldest",
  "custom",
];

export class PropertyController {
  /**
   * @description Stream room type availability
   * @route GET /api/v1/properties/room-types/:roomTypeId/availability/stream
   * @access Public
   * @param {string} req.params.roomTypeId - Room type id
   */
  streamRoomTypeAvailability = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const roomTypeId = req.params["roomTypeId"] as string;

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders();

      const unsubscribe = await availabilityBroadcaster.subscribe(
        roomTypeId,
        (payload) => {
          logger.info("sse_availability_frame_sent", {
            event: "sse_availability_frame_sent",
            roomTypeId,
            payload,
          });
          res.write(`event: availability\ndata: ${JSON.stringify(payload)}\n\n`);
        },
      );

      const heartbeat = setInterval(() => res.write(": heartbeat\n\n"), 25_000);

      req.on("close", () => {
        clearInterval(heartbeat);
        void unsubscribe();
      });
    },
  );

  /**
   * @description Create property
   * @route POST /api/v1/properties
   * @access Private (property:create)
   * @param {string} req.body.name - Name
   * @param {string} [req.body.description] - Description
   * @param {PropertyType} req.body.propertyType - Property type
   * @param {PropertyAddress} req.body.address - Address
   * @param {string[]} [req.body.amenities] - Amenities
   * @param {string[]} [req.body.images] - Images
   * @param {string} [req.body.checkInTime] - Check in time
   * @param {string} [req.body.checkOutTime] - Check out time
   * @param {number} req.body.latitude - Latitude
   * @param {number} req.body.longitude - Longitude
   * @param {PropertyStatus} [req.body.status] - Status
   */
  createProperty = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const body = req.body as {
        name: string;
        description?: string;
        propertyType: PropertyType;
        address: PropertyAddress;
        amenities?: string[];
        images?: string[];
        checkInTime?: string;
        checkOutTime?: string;
        latitude: number;
        longitude: number;
        status?: PropertyStatus;
      };
      const data = await propertyService.createProperty(req.tenantId, {
        ...body,
        latitude: body.latitude ?? body.address?.lat,
        longitude: body.longitude ?? body.address?.lng,
      });
      res.status(201).json({ success: true, data });
    },
  );

  /**
   * @description Create room type
   * @route POST /api/v1/properties/:propertyId/room-types
   * @access Private (room_type:create)
   * @param {string} req.body.name - Name
   * @param {string} [req.body.description] - Description
   * @param {number} req.body.maxOccupancy - Max occupancy
   * @param {number} req.body.basePriceNgn - Base price ngn
   * @param {string[]} [req.body.images] - Images
   * @param {string[]} [req.body.amenities] - Amenities
   * @param {number} req.body.quantity - Quantity
   * @param {"active" | "inactive"} req.body.status - Status
   * @param {string} req.params.propertyId - Property id
   */
  createRoomType = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const body = req.body as {
        name: string;
        description?: string;
        maxOccupancy: number;
        basePriceNgn: number;
        images?: string[];
        amenities?: string[];
        quantity: number;
        status: "active" | "inactive";
      };
      const data = await propertyService.createRoomType(
        req.tenantId,
        req.params["propertyId"] as string,
        body,
      );
      res.status(201).json({ success: true, data });
    },
  );

  /**
   * @description List public properties
   * @route GET /api/v1/properties
   * @access Public
   */
  listPublicProperties = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const q = req.query as Record<string, string>;
      const results = await propertyService.searchProperties({
        search: q["search"],
        propertyType: q["propertyType"] as PropertyType | undefined,
        city: q["city"],
        minPrice: q["minPrice"] ? Number(q["minPrice"]) : undefined,
        maxPrice: q["maxPrice"] ? Number(q["maxPrice"]) : undefined,
        guests: q["guests"] ? Number(q["guests"]) : undefined,
        sort: q["sort"] as "price_asc" | "price_desc" | "newest" | undefined,
        page: Number(q["page"] ?? 1),
        limit: Number(q["limit"] ?? 20),
        tenantId: q["tenantId"] ?? req.tenantId,
      });
      res.status(200).json({ success: true, data: results });
    },
  );

  /**
   * @description Seed calendar
   * @route POST /api/v1/properties/room-types/:roomTypeId/calendar
   * @access Private (room_type:update)
   * @param {string} req.body.startDate - Start date
   * @param {string} req.body.endDate - End date
   * @param {string} req.params.roomTypeId - Room type id
   */
  seedCalendar = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const { roomTypeId } = req.params as Record<string, string>;
      const { startDate, endDate } = req.body as {
        startDate: string;
        endDate: string;
      };
      await propertyService.seedCalendar(
        req.tenantId,
        roomTypeId,
        startDate,
        endDate,
      );
      res.status(200).json({ success: true, message: "Calendar seeded." });
    },
  );

  /**
   * @description Block dates
   * @route PATCH /api/v1/properties/room-types/:roomTypeId/block
   * @access Private (room_type:update)
   * @param {string} req.body.startDate - Start date
   * @param {string} req.body.endDate - End date
   * @param {boolean} req.body.block - Block
   * @param {string} req.params.roomTypeId - Room type id
   */
  blockDates = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const { roomTypeId } = req.params as Record<string, string>;
      const { startDate, endDate, block } = req.body as {
        startDate: string;
        endDate: string;
        block: boolean;
      };
      await propertyService.setDateBlock(
        req.tenantId,
        roomTypeId,
        startDate,
        endDate,
        block,
      );
      res.status(200).json({
        success: true,
        message: block ? "Dates blocked." : "Dates unblocked.",
      });
    },
  );

  /**
   * @description Get availability
   * @route GET /api/v1/properties/room-types/:roomTypeId/availability
   * @access Public
   * @param {string} req.params.roomTypeId - Room type id
   * @param {string} req.query.checkIn - Check in
   * @param {string} req.query.checkOut - Check out
   */
  getAvailability = asyncHandler(
    async (req: Request, res: Response) => {
      const { roomTypeId } = req.params as Record<string, string>;
      const { checkIn, checkOut } = req.query as Record<string, string>;
      if (!checkIn || !checkOut)
        throw AppError.badRequest("checkIn and checkOut are required.");
      const data = await propertyService.getAvailability(
        roomTypeId,
        checkIn,
        checkOut,
      );
      res.status(200).json({ success: true, data });
    },
  );

  /**
   * @description Get tenant properties
   * @route GET /api/v1/properties/mine
   * @access Private (property:read)
   * @param {number} req.query as unknown.page - Page
   * @param {number} req.query as unknown.limit - Limit
   * @param {PropertyStatus} [req.query as unknown.status] - Status
   * @param {string} req.query.page - Page
   * @param {string} req.query.limit - Limit
   * @param {string} req.query.status - Status
   */
  getTenantProperties = asyncHandler(async (req, res) => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const { page, limit, status } = req.query as unknown as {
      page: number;
      limit: number;
      status?: PropertyStatus;
    };
    const filters = { status };

    const [data, total] = await Promise.all([
      propertyService.listPropertiesWithRoomTypes(
        req.tenantId,
        page,
        limit,
        filters,
      ),
      propertyService.countForTenant(req.tenantId, filters),
    ]);

    res.status(200).json({
      success: true,
      data,
      meta: buildPaginationMeta(page, limit, total),
    });
  });

  /**
   * @description Get tenant property stats
   * @route GET /api/v1/properties/mine/stats
   * @access Private (property:read)
   */
  getTenantPropertyStats = asyncHandler(async (req, res) => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const stats = await propertyService.getStatsForTenant(req.tenantId);
    res.status(200).json({ success: true, data: stats });
  });

  /**
   * @description Get property
   * @route GET /api/v1/properties/:propertyId
   * @access Public
   * @param {string} req.params.propertyId - Property id
   */
  getProperty = asyncHandler(async (req, res) => {
    const data = await propertyService.findPropertyWithRoomTypes(
      req.params["propertyId"] as string,
      req.tenantId,
    );
    if (!data) throw AppError.notFound("Property not found.");
    res.status(200).json({ success: true, data });
  });

  /**
   * @description Get room type detail
   * @route GET /api/v1/properties/room-types/:roomTypeId
   * @access Private (room_type:read)
   * @param {string} req.params.roomTypeId - Room type id
   */
  getRoomTypeDetail = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const result = await propertyService.getRoomTypeDetail(
        req.params["roomTypeId"] as string,
        req.tenantId,
      );
      res.status(200).json({ success: true, data: result });
    },
  );

  /**
   * @description Get property detail
   * @route GET /api/v1/properties/dashboard/:propertyId
   * @access Private (property:read)
   * @param {string} req.params.propertyId - Property id
   */
  getPropertyDetail = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const result = await propertyService.getPropertyDetail(
        req.params["propertyId"] as string,
        req.tenantId,
      );
      res.status(200).json({ success: true, data: result });
    },
  );

  /**
   * @description Import room types
   * @route POST /api/v1/properties/:propertyId/room-types/import
   * @access Private (room_type:create)
   * @param {string} [req.body.fileUrl] - File url
   * @param {string} req.params.propertyId - Property id
   */
  importRoomTypes = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const { propertyId } = req.params as { propertyId: string };
      const { fileUrl } = req.body as { fileUrl?: string };
      if (!fileUrl)
        throw AppError.badRequest(
          "fileUrl is required, upload the CSV first, then pass its URL here.",
        );

      const property = await propertyService.findPropertyByIdPropertyRecord(
        propertyId,
        req.tenantId,
      );
      if (!property) throw AppError.notFound("Property.");

      const jobId = nanoid(21);
      // Initial state set before the worker even picks it up, so a client
      // that starts polling immediately after this responds doesn't get a
      // 404 (job not found) in the gap before the worker's first setState
      // call actually runs.
      await propertyService.setStateJob("csv_room_import", jobId, {
        jobId,
        jobType: "csv_room_import",
        state: "queued",
        progress: 0,
        updatedAt: new Date().toISOString(),
      });
      propertyService.publishToQueueJob("room.import", "process", {
        jobId,
        propertyId,
        tenantId: req.tenantId,
        fileUrl,
      });

      res.status(202).json({ success: true, data: { jobId } });
    },
  );

  /**
   * @description Set room sort mode
   * @route PATCH /api/v1/properties/:propertyId/room-sort-mode
   * @access Private (property:update)
   * @param {string} [req.body.mode] - Mode
   * @param {string} req.params.propertyId - Property id
   */
  setRoomSortMode = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const { propertyId } = req.params as { propertyId: string };
      const { mode } = req.body as { mode?: string };
      if (!mode || !SORT_MODES.includes(mode)) {
        throw AppError.badRequest(
          `mode must be one of: ${SORT_MODES.join(", ")}`,
        );
      }
      await propertyService.setRoomSortMode(propertyId, req.tenantId, mode);
      res.status(200).json({ success: true, message: "Sort mode updated." });
    },
  );

  /**
   * @description Reorder room types
   * @route PATCH /api/v1/properties/:propertyId/room-types/reorder
   * @access Private (room_type:update)
   * @param {string[]} [req.body.roomTypeIds] - Room type ids
   * @param {string} req.params.propertyId - Property id
   */
  reorderRoomTypes = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const { propertyId } = req.params as { propertyId: string };
      const { roomTypeIds } = req.body as { roomTypeIds?: string[] };
      if (!roomTypeIds?.length)
        throw AppError.badRequest("roomTypeIds (ordered array) is required.");
      await propertyService.reorderRoomTypes(
        propertyId,
        req.tenantId,
        roomTypeIds,
      );
      res.status(200).json({ success: true, message: "Order updated." });
    },
  );

  /**
   * @description Export tenant rooms
   * @route POST /api/v1/properties/mine/export
   * @access Private (report:export)
   */
  exportTenantRooms = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const tenantId = req.tenantId;

      const { enqueueExportJob, runExportJob } =
        await import("../../utils/runExportJob");

      const jobId = nanoid(21);
      await enqueueExportJob(jobId);
      res.status(202).json({ success: true, data: { jobId } });

      await propertyService.logAudit({
        action: "exported",
        resource: "rooms_pdf",
        tenantId,
        userId: req.user?.userId,
        req,
      });

      void runExportJob(
        jobId,
        async () => {
          const properties = await propertyService.listPropertiesWithRoomTypes(
            tenantId,
            1,
            200,
          );
          const allRooms = properties.flatMap((p) => p.roomTypes);

          return {
            title: "Rooms Export",
            subtitle: "All room types across your properties",
            generatedAt: new Date(),
            columns: [
              { key: "name", label: "Room Type", width: "34%" },
              {
                key: "quantity",
                label: "Units",
                align: "right" as const,
                width: "14%",
              },
              {
                key: "occupancy",
                label: "Max Occupancy",
                align: "right" as const,
                width: "18%",
              },
              {
                key: "price",
                label: "Price (₦/night)",
                align: "right" as const,
                width: "20%",
              },
              { key: "status", label: "Status", width: "14%" },
            ],
            rows: allRooms.map((r) => ({
              name: r.name,
              quantity: String(r.quantity),
              occupancy: String(r.max_occupancy),
              price: Number(r.base_price_ngn).toLocaleString("en-NG"),
              status: r.status,
            })),
          };
        },
        `rooms_export_${tenantId}`,
      );
    },
  );

  /**
   * @description Set gantt max visible rooms
   * @route PATCH /api/v1/properties/:propertyId/gantt-max-visible-rooms
   * @access Private (property:update)
   * @param {number} [req.body.max] - Max
   * @param {string} req.params.propertyId - Property id
   */
  setGanttMaxVisibleRooms = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const { propertyId } = req.params as { propertyId: string };
      const { max } = req.body as { max?: number };
      if (!max || max < 1 || max > 50)
        throw AppError.badRequest("max must be between 1 and 50.");
      await propertyService.setGanttMaxVisibleRooms(
        propertyId,
        req.tenantId,
        max,
      );
      res.status(200).json({ success: true, message: "Updated." });
    },
  );

  /**
   * @description Get tenant bookings in range
   * @route GET /api/v1/properties/gantt/bookings-in-range
   * @access Private (booking:read)
   * @param {string} [req.query.from] - From
   * @param {string} [req.query.to] - To
   */
  getTenantBookingsInRange = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const { from, to } = req.query as { from?: string; to?: string };
      if (!from || !to)
        throw AppError.badRequest("from and to (ISO dates) are required.");

      const { query } = await import("@booking/shared");
      const { toDto } = await import("../booking/booking.service");
      const rows = await query(
        `SELECT b.*, rt.name AS room_type_name, rt.images AS room_type_images, rt.quantity AS room_type_quantity,
            u.first_name AS guest_first_name, u.last_name AS guest_last_name
     FROM bookings b
     JOIN room_types rt ON rt.id = b.room_type_id
     JOIN users u ON u.id = b.guest_user_id
     WHERE b.tenant_id = $1
       AND b.status IN ('confirmed','checked_in','checked_out')
       AND b.check_in < $3::timestamptz
       AND b.check_out > $2::timestamptz
     ORDER BY b.check_in ASC`,
        [req.tenantId, from, to],
      );

      const bookings = rows.map((r: any) => toDto(r));
      res.status(200).json({ success: true, data: bookings });
    },
  );

  /**
   * @description Update room type
   * @route PATCH /api/v1/properties/room-types/:roomTypeId
   * @access Private (room_type:update)
   * @param {string} req.params.roomTypeId - Room type id
   */
  updateRoomType = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const roomTypeId = req.params["roomTypeId"] as string;
      const data = await propertyService.updateRoomType(
        req.tenantId,
        roomTypeId,
        req.body,
      );
      res
        .status(200)
        .json({ success: true, message: "Room type updated.", data });
    },
  );

  /**
   * @description Update property
   * @route PATCH /api/v1/properties/:propertyId
   * @access Private (property:update)
   * @param {string} req.params.propertyId - Property id
   */
  updateProperty = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const propertyId = req.params["propertyId"] as string;
      const data = await propertyService.updateProperty(
        req.tenantId,
        propertyId,
        req.user.userId,
        req.body,
      );
      res.status(200).json({ success: true, message: "Property updated.", data });
    },
  );

  /**
   * @description Delete property
   * @route DELETE /api/v1/properties/:propertyId
   * @access Private (property:delete)
   * @param {string} req.params.propertyId - Property id
   */
  deleteProperty = asyncHandler(async (req, res) => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const propertyId = req.params["propertyId"] as string;
    await propertyService.deleteProperty(propertyId, req.tenantId);

    await propertyService.logAudit({
      action: "deleted",
      resource: "property",
      resourceId: propertyId,
      tenantId: req.tenantId,
      userId: req.user?.userId,
    });

    const { requestContext } = await import("@booking/shared");
    const client = requestContext.get()?.dbClient;
    if (client) {
      await propertyService.createOutboxEvent("property.deleted", { propertyId }, client);
    }

    res.status(200).json({ success: true, message: "Property deleted." });
  });
}

export const propertyController = new PropertyController();

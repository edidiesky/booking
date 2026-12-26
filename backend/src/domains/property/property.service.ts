import { measurePropertyOp } from "../../utils/metrics";
import { instrumentService } from "../../utils/instrumentService";
import {
  propertyRepository,
  PropertySearchFilters,
  RoomType,
} from "./property.repository";
import { availabilityRepository } from "../availability/availability.repository";
import { AppError } from "../../utils/AppError";
import {
  PropertyAddress,
  PropertyStatus,
  PropertyType,
  RoomStatus,
} from "../../types";
import { query, requestContext, withTransaction } from "@booking/shared";
import { auditRepository } from "../audit/audit.repository";
import { auditEventRepository } from "../audit/auditEvent.repository";
import { jobRepository } from "@booking/shared";
import { outboxRepository } from "@booking/shared";
const SEED_WINDOW_DAYS = 365;

const PUBLISH_BLOCKED_MESSAGE =
  "Add at least one active room type before publishing this property.";

export class PropertyService {
  /**
   * @description List public properties
   * @param {number} page - Page
   * @param {number} limit - Limit
   * @returns The result of list public properties
   */
  async listPublicProperties(page: number, limit: number) {
    return propertyRepository.listPublicPropertiesWithRoomTypes(page, limit);
  }

  /**
   * @description Search properties
   * @param {PropertySearchFilters} filters - Filters
   * @returns The result of search properties
   */
  async searchProperties(filters: PropertySearchFilters) {
    return propertyRepository.searchPublicProperties(filters);
  }

  /**
   * @description List tenant properties
   * @param {string} tenantId - Tenant id
   * @param {number} page - Page
   * @param {number} limit - Limit
   * @returns The result of list tenant properties
   */
  async listTenantProperties(tenantId: string, page: number, limit: number) {
    return propertyRepository.listProperties(tenantId, page, limit);
  }

  /**
   * @description Get property by id
   * @param {string} propertyId - Property id
   * @param {string} [tenantId] - Tenant id
   * @returns The result of get property by id
   */
  async getPropertyById(propertyId: string, tenantId?: string) {
    const property = await propertyRepository.findPropertyById(
      propertyId,
      tenantId,
    );
    if (!property) throw AppError.notFound("Property not found.");
    const roomTypes = await propertyRepository.listRoomTypes(property.id);
    return { ...property, roomTypes };
  }

  /**
   * @description Create property
   * @param {string} tenantId - Tenant id
   * @param {object} body - Body
   * @returns The result of create property
   */
  async createProperty(
    tenantId: string,
    body: {
      name: string;
      description?: string;
      propertyType: PropertyType;
      address: PropertyAddress;
      amenities?: string[];
      images?: string[];
      checkInTime?: string;
      checkOutTime?: string;
      latitude?: number;
      longitude?: number;
      status?: PropertyStatus;
    },
  ) {
    if (body.status === "active") {
      throw AppError.unprocessable(PUBLISH_BLOCKED_MESSAGE);
    }
    const { outboxRepository, requestContext } =
      await import("@booking/shared");

    const existingClient = requestContext.get()?.dbClient;
    const actorId = requestContext.get()?.userId;
    if (existingClient) {
      const property = await propertyRepository.createProperty(
        { tenantId, ...body },
        existingClient,
      );
      await outboxRepository.create(
        "property.created",
        {
          propertyId: property.id,
          tenantId,
          name: property.name,
          description: property.description,
          city: body.address?.city,
          propertyType: property.property_type,
          amenities: property.amenities,
          latitude: property.latitude,
          longitude: property.longitude,
          createdAt: property.created_at,
        },
        existingClient,
      );
      await auditEventRepository.record(
        {
          tenantId,
          actor: actorId ? { type: "user", id: actorId } : { type: "system" },
          action: "property.created",
          targetType: "property",
          targetId: property.id,
          outcome: "allowed",
          requestId: requestContext.get()?.requestId,
        },
        existingClient,
      );
      return property;
    }

    return withTransaction(async (client) => {
      const property = await propertyRepository.createProperty(
        { tenantId, ...body },
        client,
      );
      await outboxRepository.create(
        "property.created",
        {
          propertyId: property.id,
          tenantId,
          name: property.name,
          description: property.description,
          city: body.address?.city,
          propertyType: property.property_type,
          amenities: property.amenities,
          latitude: property.latitude,
          longitude: property.longitude,
          createdAt: property.created_at,
        },
        client,
      );
      await auditEventRepository.record(
        {
          tenantId,
          actor: actorId ? { type: "user", id: actorId } : { type: "system" },
          action: "property.created",
          targetType: "property",
          targetId: property.id,
          outcome: "allowed",
          requestId: requestContext.get()?.requestId,
        },
        client,
      );
      return property;
    });
  }

  /**
   * @description Create room type
   * @param {string} tenantId - Tenant id
   * @param {string} propertyId - Property id
   * @param {object} body - Body
   * @returns The result of create room type
   */
  async createRoomType(
    tenantId: string,
    propertyId: string,
    body: {
      name: string;
      description?: string;
      maxOccupancy: number;
      basePriceNgn: number;
      images?: string[];
      amenities?: string[];
      quantity: number;
      status:"active" | "inactive"
    },
  ) {
    const property = await propertyRepository.findPropertyById(
      propertyId,
      tenantId,
    );
    if (!property) throw AppError.notFound("Property not found.");

    let roomType!: RoomType;

    await withTransaction(async (client) => {
      roomType = await propertyRepository.createRoomType(
        { propertyId: property.id, tenantId, ...body },
        client,
      );

      const startDate = new Date();
      const endDate = new Date();
      endDate.setDate(endDate.getDate() + SEED_WINDOW_DAYS);

      await availabilityRepository.seedCalendar(
        {
          roomTypeId: roomType.id,
          tenantId,
          startDate: startDate.toISOString().split("T")[0],
          endDate: endDate.toISOString().split("T")[0],
          totalRooms: roomType.quantity,
        },
        client,
      );

      if (property.status === "draft" && body.status === "active") {
        await propertyRepository.updateProperty(
          propertyId,
          tenantId,
          {
            status: "active",
          },
          client,
        );
      }

      await auditEventRepository.record(
        {
          tenantId,
          actor: requestContext.get()?.userId
            ? { type: "user", id: requestContext.get()!.userId! }
            : { type: "system" },
          action: "property.room_type_created",
          targetType: "room_type",
          targetId: roomType.id,
          metadata: { propertyId: property.id, name: body.name },
          outcome: "allowed",
          requestId: requestContext.get()?.requestId,
        },
        client,
      );
    });

    return roomType;
  }

  /**
   * @description Seed calendar
   * @param {string} tenantId - Tenant id
   * @param {string} roomTypeId - Room type id
   * @param {string} startDate - Start date
   * @param {string} endDate - End date
   * @returns Nothing
   */
  async seedCalendar(
    tenantId: string,
    roomTypeId: string,
    startDate: string,
    endDate: string,
  ) {
    const roomType = await propertyRepository.findRoomTypeById(
      roomTypeId,
      tenantId,
    );
    if (!roomType) throw AppError.notFound("Room type not found.");

    await availabilityRepository.seedCalendar({
      roomTypeId,
      tenantId,
      startDate,
      endDate,
      totalRooms: roomType.quantity,
    });
  }

  /**
   * @description Set date block
   * @param {string} tenantId - Tenant id
   * @param {string} roomTypeId - Room type id
   * @param {string} startDate - Start date
   * @param {string} endDate - End date
   * @param {boolean} block - Block
   * @returns Nothing
   */
  async setDateBlock(
    tenantId: string,
    roomTypeId: string,
    startDate: string,
    endDate: string,
    block: boolean,
  ) {
    const roomType = await propertyRepository.findRoomTypeById(
      roomTypeId,
      tenantId,
    );
    if (!roomType) throw AppError.notFound("Room type not found.");
    if (block) {
      await availabilityRepository.blockDates({
        roomTypeId,
        tenantId,
        startDate,
        endDate,
      });
    } else {
      await availabilityRepository.unblockDates({
        roomTypeId,
        startDate,
        endDate,
      });
    }
  }

  /**
   * @description Get availability
   * @param {string} roomTypeId - Room type id
   * @param {string} checkIn - Check in
   * @param {string} checkOut - Check out
   * @returns The result of get availability
   */
  async getAvailability(roomTypeId: string, checkIn: string, checkOut: string) {
    return availabilityRepository.getAvailability(
      roomTypeId,
      checkIn,
      checkOut,
    );
  }

  /**
   * @description property.service.ts, corrected
   * @param {string} roomTypeId - Room type id
   * @param {string} tenantId - Tenant id
   * @returns The result of get room type detail
   */
  async getRoomTypeDetail(roomTypeId: string, tenantId: string) {
    const roomType = await propertyRepository.findRoomTypeById(
      roomTypeId,
      tenantId,
    );
    if (!roomType) throw AppError.notFound("Room type not found.");

    const occupant = await query<{
      guest_name: string;
      check_out: string;
      status: string;
    }>(
      `SELECT u.first_name || ' ' || u.last_name AS guest_name, b.check_out, b.status
     FROM bookings b
     JOIN users u ON u.id = b.guest_user_id
     WHERE b.room_type_id = $1
       AND b.status IN ('confirmed', 'checked_in')
       AND b.check_in <= CURRENT_DATE AND b.check_out >= CURRENT_DATE
     ORDER BY b.check_in DESC
     LIMIT 1`,
      [roomTypeId],
    );

    return { roomType, occupant: occupant[0] ?? null };
  }

  /**
   * @description property.service.ts, add this method to the exported object
   * @param {string} propertyId - Property id
   * @param {string} tenantId - Tenant id
   * @returns The result of get property detail
   */
  async getPropertyDetail(propertyId: string, tenantId: string) {
    const property = await propertyRepository.findPropertyById(
      propertyId,
      tenantId,
    );
    if (!property) throw AppError.notFound("Property not found.");

    const roomTypes =
      await propertyRepository.listRoomTypesWithOccupancy(propertyId);

    const occupied = roomTypes.filter(
      (r) => r.occupancy_status === "occupied",
    ).length;
    const vacant = roomTypes.filter(
      (r) => r.occupancy_status === "vacant",
    ).length;
    const maintenance = roomTypes.filter(
      (r) => r.occupancy_status === "maintenance",
    ).length;
    const revenue = roomTypes.reduce(
      (sum, r) => sum + Number(r.base_price_ngn),
      0,
    );

    return {
      property,
      roomTypes,
      summary: {
        total: roomTypes.length,
        occupied,
        vacant,
        maintenance,
        revenue,
      },
    };
  }

  /**
   * @description Update room type
   * @param {string} tenantId - Tenant id
   * @param {string} roomTypeId - Room type id
   * @param {object} body - Body
   * @returns The result of update room type
   */
  async updateRoomType(
    tenantId: string,
    roomTypeId: string,
    body: Partial<{
      name: string;
      description: string;
      maxOccupancy: number;
      basePriceNgn: number;
      images: string[];
      amenities: string[];
      quantity: number;
      status: RoomStatus;
    }>,
  ) {
    const existing = await propertyRepository.findRoomTypeById(
      roomTypeId,
      tenantId,
    );
    if (!existing) throw AppError.notFound("Room type not found.");

    const updated = await propertyRepository.updateRoomType(
      roomTypeId,
      tenantId,
      body,
    );
    if (!updated) throw AppError.notFound("Room type not found.");

    await auditRepository.log({
      action: "updated",
      resource: "room_type",
      resourceId: roomTypeId,
      tenantId,
      oldValue: {
        name: existing.name,
        base_price_ngn: existing.base_price_ngn,
        quantity: existing.quantity,
        status: existing.status,
      },
      newValue: body,
    });

    return updated;
  }

  /**
   * @description Update property
   * @param {string} tenantId - Tenant id
   * @param {string} propertyId - Property id
   * @param {string} userId - User id
   * @param {object} body - Body
   * @returns The result of update property
   */
  async updateProperty(
    tenantId: string,
    propertyId: string,
    userId: string,
    body: Partial<{
      name: string;
      description: string;
      amenities: string[];
      images: string[];
      checkInTime: string;
      checkOutTime: string;
      status: PropertyStatus;
    }>,
  ) {
    const existing = await propertyRepository.findPropertyById(
      propertyId,
      tenantId,
    );
    if (!existing) throw AppError.notFound("Property not found.");
    if (body.status === "active" && existing.status !== "active") {
      const activeRooms =
        await propertyRepository.countActiveRoomTypes(propertyId);

      if (activeRooms === 0) {
        throw AppError.unprocessable(PUBLISH_BLOCKED_MESSAGE);
      }
    }

    const existingClient = requestContext.get()?.dbClient;
    const actorId = requestContext.get()?.userId;
    const auditPayload = {
      tenantId,
      actor: actorId
        ? { type: "user" as const, id: actorId }
        : { type: "system" as const },
      action: "property.room_type_updated",
      targetType: "room_type",
      targetId: propertyId,
      before: { name: existing.name, status: existing.status },
      after: body,
      outcome: "allowed" as const,
      requestId: requestContext.get()?.requestId,
    };
    if (existingClient) {
      await auditEventRepository.record(auditPayload, existingClient);
    } else {
      await withTransaction((client) =>
        auditEventRepository.record(auditPayload, client),
      );
    }

    const updated = await propertyRepository.updateProperty(
      propertyId,
      tenantId,
      {
        name: body.name,
        description: body.description,
        amenities: body.amenities,
        images: body.images,
        check_in_time: body.checkInTime,
        check_out_time: body.checkOutTime,
        status: body.status,
      },
    );
    if (!updated) throw AppError.notFound("Property not found.");

    await auditRepository.log({
      action: "updated",
      resource: "property",
      resourceId: propertyId,
      tenantId,
      userId,
      oldValue: {
        name: existing.name,
        status: existing.status,
        amenities: existing.amenities,
      },
      newValue: body,
    });

    return updated;
  }

  /**
   * @description List properties with room types
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  listPropertiesWithRoomTypes(...args: Parameters<typeof propertyRepository.listPropertiesWithRoomTypes>) {
    return propertyRepository.listPropertiesWithRoomTypes(...args);
  }

  /**
   * @description Count for tenant
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  countForTenant(...args: Parameters<typeof propertyRepository.countForTenant>) {
    return propertyRepository.countForTenant(...args);
  }

  /**
   * @description Get stats for tenant
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  getStatsForTenant(...args: Parameters<typeof propertyRepository.getStatsForTenant>) {
    return propertyRepository.getStatsForTenant(...args);
  }

  /**
   * @description Find property with room types
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  findPropertyWithRoomTypes(...args: Parameters<typeof propertyRepository.findPropertyWithRoomTypes>) {
    return propertyRepository.findPropertyWithRoomTypes(...args);
  }

  /**
   * @description Find property by id property record
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  findPropertyByIdPropertyRecord(...args: Parameters<typeof propertyRepository.findPropertyById>) {
    return propertyRepository.findPropertyById(...args);
  }

  /**
   * @description Set state job
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  setStateJob(...args: Parameters<typeof jobRepository.setState>) {
    return jobRepository.setState(...args);
  }

  /**
   * @description Publish to queue job
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  publishToQueueJob(...args: Parameters<typeof jobRepository.publishToQueue>) {
    return jobRepository.publishToQueue(...args);
  }

  /**
   * @description Set room sort mode
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  setRoomSortMode(...args: Parameters<typeof propertyRepository.setRoomSortMode>) {
    return propertyRepository.setRoomSortMode(...args);
  }

  /**
   * @description Reorder room types
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  reorderRoomTypes(...args: Parameters<typeof propertyRepository.reorderRoomTypes>) {
    return propertyRepository.reorderRoomTypes(...args);
  }

  /**
   * @description Record audit entry
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  logAudit(...args: Parameters<typeof auditRepository.log>) {
    return auditRepository.log(...args);
  }

  /**
   * @description Set gantt max visible rooms
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  setGanttMaxVisibleRooms(...args: Parameters<typeof propertyRepository.setGanttMaxVisibleRooms>) {
    return propertyRepository.setGanttMaxVisibleRooms(...args);
  }

  /**
   * @description Delete property
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  deleteProperty(...args: Parameters<typeof propertyRepository.deleteProperty>) {
    return propertyRepository.deleteProperty(...args);
  }

  /**
   * @description Create outbox event
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  createOutboxEvent(...args: Parameters<typeof outboxRepository.create>) {
    return outboxRepository.create(...args);
  }
}

export const propertyService = instrumentService(
  new PropertyService(),
  measurePropertyOp,
  {
    createProperty: "create",
    createRoomType: "create_room_type",
    updateProperty: "update",
    updateRoomType: "update_room_type",
    listTenantProperties: "list_tenant",
    listPublicProperties: "list_public",
    searchProperties: "search",
    getPropertyById: "get_by_id",
    getAvailability: "get_availability",
    seedCalendar: "seed_calendar",
    setDateBlock: "set_date_block",
  },
);

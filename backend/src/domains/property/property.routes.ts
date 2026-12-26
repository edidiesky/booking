import { Router } from "express";
import {
  authenticate,
  requireTenantMember,
} from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/require-permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { enforceSubdomainTenantScope } from "../../middleware/enforceSubdomainTenantScope";
import { propertyController } from "./property.controller";
import {
  blockDatesSchema,
  createPropertySchema,
  createRoomTypeSchema,
  listTenantPropertiesQuerySchema,
  seedCalendarSchema,
  updatePropertySchema,
  updateRoomTypeSchema,
} from "./property.validator";

const propertyRouter = Router();

propertyRouter.get(
  "/mine",
  authenticate,
  requireTenantMember,
  requirePermission("property", "read"),
  validate(listTenantPropertiesQuerySchema, "query"),
  propertyController.getTenantProperties,
);

propertyRouter.get(
  "/mine/stats",
  authenticate,
  requireTenantMember,
  requirePermission("property", "read"),
  propertyController.getTenantPropertyStats,
);
propertyRouter.post(
  "/mine/export",
  authenticate,
  requireTenantMember,
  requirePermission("report", "export"),
  propertyController.exportTenantRooms,
);
propertyRouter.get(
  "/dashboard/:propertyId",
  authenticate,
  requireTenantMember,
  requirePermission("property", "read"),
  propertyController.getPropertyDetail,
);
propertyRouter.get(
  "/room-types/:roomTypeId",
  authenticate,
  requireTenantMember,
  requirePermission("room_type", "read"),
  propertyController.getRoomTypeDetail,
);
propertyRouter.get(
  "/gantt/bookings-in-range",
  authenticate,
  requireTenantMember,
  requirePermission("booking", "read"),
  propertyController.getTenantBookingsInRange,
);

// Public, real, all 4 now scoped
propertyRouter.get(
  "/room-types/:roomTypeId/availability",
  enforceSubdomainTenantScope.byRoomTypeId((req) => req.params.roomTypeId as string),
  propertyController.getAvailability,
);
propertyRouter.get(
  "/room-types/:roomTypeId/availability/stream",
  enforceSubdomainTenantScope.byRoomTypeId((req) => req.params.roomTypeId as string),
  propertyController.streamRoomTypeAvailability,
);
propertyRouter.get("/", propertyController.listPublicProperties);
propertyRouter.get(
  "/:propertyId",
  enforceSubdomainTenantScope.byPropertyId((req) => req.params.propertyId as string),
  propertyController.getProperty,
);

propertyRouter.post(
  "/",
  authenticate,
  requireTenantMember,
  requirePermission("property", "create"),
  validate(createPropertySchema),
  propertyController.createProperty,
);
propertyRouter.patch(
  "/:propertyId",
  authenticate,
  requireTenantMember,
  requirePermission("property", "update"),
  validate(updatePropertySchema),
  propertyController.updateProperty,
);
propertyRouter.delete(
  "/:propertyId",
  authenticate,
  requireTenantMember,
  requirePermission("property", "delete"),
  propertyController.deleteProperty,
);

propertyRouter.post(
  "/:propertyId/room-types",
  authenticate,
  requireTenantMember,
  requirePermission("room_type", "create"),
  validate(createRoomTypeSchema),
  propertyController.createRoomType,
);
propertyRouter.post(
  "/:propertyId/room-types/import",
  authenticate,
  requireTenantMember,
  requirePermission("room_type", "create"),
  propertyController.importRoomTypes,
);
propertyRouter.patch(
  "/room-types/:roomTypeId",
  authenticate,
  requireTenantMember,
  requirePermission("room_type", "update"),
  validate(updateRoomTypeSchema),
  propertyController.updateRoomType,
);
propertyRouter.patch(
  "/:propertyId/room-types/reorder",
  authenticate,
  requireTenantMember,
  requirePermission("room_type", "update"),
  propertyController.reorderRoomTypes,
);
propertyRouter.patch(
  "/:propertyId/room-sort-mode",
  authenticate,
  requireTenantMember,
  requirePermission("property", "update"),
  propertyController.setRoomSortMode,
);
propertyRouter.patch(
  "/:propertyId/gantt-max-visible-rooms",
  authenticate,
  requireTenantMember,
  requirePermission("property", "update"),
  propertyController.setGanttMaxVisibleRooms,
);
propertyRouter.post(
  "/room-types/:roomTypeId/calendar",
  authenticate,
  requireTenantMember,
  requirePermission("room_type", "update"),
  validate(seedCalendarSchema),
  propertyController.seedCalendar,
);
propertyRouter.patch(
  "/room-types/:roomTypeId/block",
  authenticate,
  requireTenantMember,
  requirePermission("room_type", "update"),
  validate(blockDatesSchema),
  propertyController.blockDates,
);

export default propertyRouter;
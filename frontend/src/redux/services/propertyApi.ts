import { apiSlice } from "./apiSlice";
import { PROPERTY_URL } from "@/constants/api";
import type {
  Property,
  CreatePropertyPayload,
  UpdatePropertyPayload,
  RoomType,
  CreateRoomTypePayload,
  SeedCalendarPayload,
  AvailabilitySlot,
  BlockDatesPayload,
  ApiSuccessResponse,
  PropertyWithRoomTypes,
  RoomTypeWithOccupancy,
  PropertyStatsResponse,
  UpdateRoomTypePayload,
  PaginatedResponse,
  PropertyStatus,
} from "@/types/api";

export type PropertiesResponse = PaginatedResponse<Property>;
interface PropertyResponse {
  success: boolean;
  data: Property;
}
interface RoomTypeResponse {
  success: boolean;
  data: RoomType;
}
interface AvailabilityResponse {
  success: boolean;
  data: AvailabilitySlot[];
}

interface RoomTypeDetailResponse {
  success: boolean;
  data: {
    roomType: RoomType;
    occupant: { guest_name: string; check_out: string; status: string } | null;
  };
}

interface PropertyDetailResponse {
  success: boolean;
  data: {
    property: Property;
    roomTypes: RoomTypeWithOccupancy[];
    summary: {
      total: number;
      occupied: number;
      vacant: number;
      maintenance: number;
      revenue: number;
    };
  };
}

export const propertyApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getMyProperties: builder.query<
      PropertiesResponse,
      { page?: number; limit?: number; status?: PropertyStatus }
    >({
      query: ({ page = 1, limit = 20 } = {}) => ({
         url: `${PROPERTY_URL}/mine`,
        params: { page, limit, ...(status ? { status } : {}) },
      }),
      providesTags: ["Property"],
    }),
    getTenantPropertyStats: builder.query<PropertyStatsResponse, void>({
      query: () => ({ url: `${PROPERTY_URL}/mine/stats` }),
      providesTags: ["Property"],
    }),
    getPropertyById: builder.query<PropertyResponse, string>({
      query: (id) => ({ url: `${PROPERTY_URL}/${id}` }),
      providesTags: (_r, _e, id) => [{ type: "Property", id }],
    }),

    createProperty: builder.mutation<PropertyResponse, CreatePropertyPayload>({
      query: (body) => ({ url: PROPERTY_URL, method: "POST", body }),
      invalidatesTags: ["Property", "SetupStatus"],
    }),

    updateProperty: builder.mutation<
      PropertyResponse,
      { id: string; body: UpdatePropertyPayload }
    >({
      query: ({ id, body }) => ({
        url: `${PROPERTY_URL}/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Property", id },
        "Property",
      ],
    }),

    getProperties: builder.query<
      { success: boolean; data: PropertyWithRoomTypes[] },
      {
        search?: string;
        propertyType?: string;
        city?: string;
        minPrice?: number;
        maxPrice?: number;
        guests?: number;
        sort?: string;
        page: number;
        limit: number;
        bedrooms?: number;
        beds?: number;
        bathrooms?: number;
        amenities?: string;
        tenantId?:string;
      }
    >({
      query: (params) => {
        const qs = new URLSearchParams();
        Object.entries(params).forEach(([k, v]) => {
          if (v !== undefined && v !== "") qs.set(k, String(v));
        });
        return { url: `${PROPERTY_URL}?${qs.toString()}` };
      },
      providesTags: ["Property"],
    }),

    createRoomType: builder.mutation<
      RoomTypeResponse,
      { propertyId: string; body: CreateRoomTypePayload }
    >({
      query: ({ propertyId, body }) => ({
        url: `${PROPERTY_URL}/${propertyId}/room-types`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["RoomType"],
    }),

    seedCalendar: builder.mutation<
      ApiSuccessResponse,
      { roomTypeId: string; body: SeedCalendarPayload }
    >({
      query: ({ roomTypeId, body }) => ({
        url: `${PROPERTY_URL}/room-types/${roomTypeId}/calendar`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Availability"],
    }),

    getAvailability: builder.query<
      AvailabilityResponse,
      { roomTypeId: string; checkIn: string; checkOut: string }
    >({
      query: ({ roomTypeId, checkIn, checkOut }) => ({
        url: `${PROPERTY_URL}/room-types/${roomTypeId}/availability?checkIn=${checkIn}&checkOut=${checkOut}`,
      }),
      providesTags: ["Availability"],
    }),

    blockDates: builder.mutation<
      ApiSuccessResponse,
      { roomTypeId: string; body: BlockDatesPayload }
    >({
      query: ({ roomTypeId, body }) => ({
        url: `${PROPERTY_URL}/room-types/${roomTypeId}/block`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Availability"],
    }),

    deleteProperty: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({ url: `${PROPERTY_URL}/${id}`, method: "DELETE" }),
      invalidatesTags: ["Property"],
    }),

    getPropertyDetail: builder.query<PropertyDetailResponse, string>({
      query: (propertyId) => ({
        url: `${PROPERTY_URL}/dashboard/${propertyId}`,
      }), // changed from bare :propertyId
      providesTags: (_result, _error, id) => [{ type: "Property", id }],
    }),

    getRoomTypeDetail: builder.query<RoomTypeDetailResponse, string>({
      query: (roomTypeId) => ({
        url: `${PROPERTY_URL}/room-types/${roomTypeId}`,
      }),
      providesTags: (_result, _error, id) => [{ type: "Property", id }],
    }),

    setRoomSortMode: builder.mutation<
      { success: boolean },
      { propertyId: string; mode: string }
    >({
      query: ({ propertyId, mode }) => ({
        url: `${PROPERTY_URL}/${propertyId}/room-sort-mode`,
        method: "PATCH",
        body: { mode },
      }),
      invalidatesTags: (_r, _e, { propertyId }) => [
        { type: "Property", id: propertyId },
      ],
    }),

    reorderRoomTypes: builder.mutation<
      { success: boolean },
      { propertyId: string; roomTypeIds: string[] }
    >({
      query: ({ propertyId, roomTypeIds }) => ({
        url: `${PROPERTY_URL}/${propertyId}/room-types/reorder`,
        method: "PATCH",
        body: { roomTypeIds },
      }),
      invalidatesTags: (_r, _e, { propertyId }) => [
        { type: "Property", id: propertyId },
      ],
    }),

    setGanttMaxVisibleRooms: builder.mutation<
      { success: boolean },
      { propertyId: string; max: number }
    >({
      query: ({ propertyId, max }) => ({
        url: `${PROPERTY_URL}/${propertyId}/gantt-max-visible-rooms`,
        method: "PATCH",
        body: { max },
      }),
      invalidatesTags: (_r, _e, { propertyId }) => [
        { type: "Property", id: propertyId },
      ],
    }),

    updateRoomType: builder.mutation<
      RoomTypeResponse,
      { id: string; body: UpdateRoomTypePayload }
    >({
      query: ({ id, body }) => ({
        url: `${PROPERTY_URL}/room-types/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "RoomType", id },
        "Property",
      ],
    }),
  }),
});

export const {
  useGetPropertiesQuery,
  useGetPropertyByIdQuery,
  useCreatePropertyMutation,
  useUpdatePropertyMutation,
  useCreateRoomTypeMutation,
  useSeedCalendarMutation,
  useGetAvailabilityQuery,
  useBlockDatesMutation,
  useDeletePropertyMutation,
  useGetMyPropertiesQuery,
  useGetTenantPropertyStatsQuery,
  useGetPropertyDetailQuery,
  useGetRoomTypeDetailQuery,
  useSetRoomSortModeMutation,
  useReorderRoomTypesMutation,
  useSetGanttMaxVisibleRoomsMutation,
  useUpdateRoomTypeMutation,
} = propertyApi;

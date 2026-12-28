import type { Booking } from "./booking.repository";
import type { BookingStatus } from "../../types";

export interface InitiateBookingInput {
  propertyId: string;
  roomTypeId: string;
  guestUserId: string;
  roomsCount: number;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  specialRequests?: string;
}

export interface BookingDto {
  bookingId: string;
  bookingRef: string;
  status: BookingStatus;
  guestUserId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  roomsCount: number;
  guestCount: number;
  totalAmountNgn: number;
  platformFeeNgn: number;
  hostPayoutNgn: number;
  propertyId: string;
  roomTypeId: string;
  tenantId: string;
  sessionId: string;
  specialRequests?: string;
  createdAt: Date;
  receiptUrl?: string;
  room_type_images?: string[];
  propertyName?: string;
  propertyCity?: string;
  roomTypeName?: string;
  roomTypeQuantity?: number;
  roomTypeImage?: string;
  guestFirstName?: string;
  guestLastName?: string;
}

export function toDto(
  b: Booking,
  sessionId = "",
  enrichment?: {
    propertyName?: string;
    propertyCity?: string;
    roomTypeName?: string;
    roomTypeImage?: string;
  },
): BookingDto {
  if (!b) {
    throw new Error("toDto called with null/undefined booking");
  }
  return {
    bookingId: b.id,
    bookingRef: b.booking_ref,
    status: b.status,
    guestUserId: b.guest_user_id,
    checkIn: b.check_in,
    checkOut: b.check_out,
    nights: b.nights,
    roomsCount: b.rooms_count,
    guestCount: b.guest_count,
    totalAmountNgn: Number(b.total_amount_ngn),
    platformFeeNgn: Number(b.platform_fee_ngn),
    hostPayoutNgn: Number(b.host_payout_ngn),
    propertyId: b.property_id,
    roomTypeId: b.room_type_id,
    tenantId: b.tenant_id,
    sessionId,
    specialRequests: b.special_requests,
    createdAt: b.created_at,
    propertyName: b.property_name ?? enrichment?.propertyName,
    roomTypeImage: b.room_types_image?.[0] ?? enrichment?.roomTypeImage,
    receiptUrl: b.receipt_url ?? undefined,
    room_type_images: b.room_type_images ?? [],
    propertyCity: b.property_city ?? enrichment?.propertyCity,
    roomTypeName: b.room_type_name ?? enrichment?.roomTypeName,
    roomTypeQuantity: b.room_type_quantity,
    guestFirstName: b.guest_first_name,
    guestLastName: b.guest_last_name,
  };
}

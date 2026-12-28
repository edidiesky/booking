import type { Request } from "express";
import { measureBookingOp } from "../../utils/metrics";
import { instrumentService } from "../../utils/instrumentService";
import { v4 as uuid } from "uuid";
import {
  availabilityBroadcaster,
  outboxRepository,
  withTransaction,
} from "@booking/shared";
import { bookingRepository, Booking } from "./booking.repository";
import { availabilityRepository } from "../availability/availability.repository";
import { propertyRepository } from "../property/property.repository";
import { tenantRepository } from "../tenant/tenant.repository";
import { escrowRepository } from "../escrow/escrow.repository";
import { auditRepository } from "../audit/audit.repository";
import { sseService } from "../sse/sse.service";
import { redisClient } from "@booking/shared";
import { userRepository } from "../auth/auth.repository";
import { AppError } from "../../utils/AppError";
import logger from "../../utils/logger";
import { requestContext } from "../../context/requestContext";
import { CancellationPolicyTier, BookingStatus } from "../../types";
import {
  bookingCreatedCounter,
  bookingConfirmedCounter,
  bookingCancelledCounter,
} from "../../utils/metrics";
import {
  publishNotifyBookingConfirmed,
  publishNotifyBookingCancelled,
  publishNotifyBookingCheckedIn,
  publishNotifyBookingCheckedOut,
} from "../../messaging/publisher";
import { auditEventRepository } from "../audit/auditEvent.repository";
import { ledgerService } from "../ledger/ledger.service";
import type { TenantBookingFilters } from "./booking.repository";
import { toDto, type BookingDto, type InitiateBookingInput } from "./booking.dto";

export { toDto };
export type { BookingDto, InitiateBookingInput };

function computeRefundAmount(
  totalPaid: number,
  cancellationPolicy: CancellationPolicyTier[],
  checkInDate: string,
): number {
  const hoursUntilCheckIn =
    (new Date(checkInDate).getTime() - Date.now()) / 3_600_000;
  const sorted = [...cancellationPolicy].sort(
    (a, b) => b.hours_before - a.hours_before,
  );
  for (const tier of sorted) {
    if (hoursUntilCheckIn >= tier.hours_before) {
      return parseFloat(((totalPaid * tier.refund_pct) / 100).toFixed(2));
    }
  }
  return 0;
}

async function resolveNotificationContext(booking: Booking): Promise<{
  guestEmail: string;
  guestName: string;
  guestPhone?: string;
  propertyName: string;
  roomTypeName: string;
}> {
  const [guest, property, roomType] = await Promise.all([
    userRepository.findById(booking.guest_user_id),
    propertyRepository.findPropertyById(booking.property_id),
    propertyRepository.findRoomTypeById(booking.room_type_id),
  ]);

  return {
    guestEmail: guest?.email ?? "",
    guestName:
      [guest?.first_name, guest?.last_name].filter(Boolean).join(" ") ||
      "Guest",
    guestPhone: undefined,
    propertyName: property?.name ?? "the property",
    roomTypeName: roomType?.name ?? "room",
  };
}

//  status transitions.
const BOOKING_STATUS_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  pending_payment: ["confirmed", "cancelled"],
  confirmed: ["checked_in", "cancelled"],
  checked_in: ["checked_out"],
  checked_out: [],
  cancelled: [],
  refunded: [],
};

export class BookingService {
  /**
   * @description Lock the room type, check availability, hold the rooms and create a pending booking
   * @param {InitiateBookingInput} input - Booking request: property, room type, dates, rooms and guests
   * @returns {Promise<BookingDto>} The booking
   */
  async initiateBooking(input: InitiateBookingInput): Promise<BookingDto> {
    const {
      propertyId,
      roomTypeId,
      guestUserId,
      roomsCount,
      checkIn,
      checkOut,
      guestCount,
      specialRequests,
    } = input;

    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);

    const property = await propertyRepository.findPropertyById(propertyId);
    if (!property || property.status !== "active")
      throw AppError.notFound("Property not found or unavailable.");

    const tenantId = property.tenant_id;

    const [roomType, tenant] = await Promise.all([
      propertyRepository.findRoomTypeById(roomTypeId, tenantId),
      tenantRepository.findById(tenantId),
    ]);

    if (!roomType || roomType.status !== "active")
      throw AppError.notFound("Room type not found or unavailable.");
    if (roomType.property_id !== propertyId)
      throw AppError.badRequest("Room type does not belong to this property.");
    if (!tenant || tenant.status !== "active")
      throw AppError.notFound("Tenant not found.");
    if (roomsCount > roomType.quantity) {
      throw AppError.badRequest(
        `Cannot book more than ${roomType.quantity} rooms of this type.`,
      );
    }

    const sessionId = uuid();
    let booking!: Booking;

    await withTransaction(async (client) => {
      await client.query(
        `SELECT set_config('app.current_tenant_id', $1, true)`,
        [tenantId],
      );

      // Serialize concurrent bookers for this room type (fixes stale-snapshot race
      // between isAvailable + acquireLock under concurrent load).
      await availabilityRepository.lockRoomType(roomTypeId, client);

      const available = await availabilityRepository.isAvailable(
        roomTypeId,
        checkIn,
        checkOut,
        roomsCount,
        client,
      );
      if (!available) {
        logger.debug("booking_calendar_unavailable:", {
          roomTypeId,
          checkIn,
          checkOut,
          roomsCount,
        });
        throw AppError.conflict(
          "Selected dates are not available for the requested rooms.",
        );
      }
      await availabilityRepository.acquireLock(
        { roomTypeId, checkIn, checkOut, roomsHeld: roomsCount, sessionId },
        client,
      );

      const nights = Math.round(
        (checkOutDate.getTime() - checkInDate.getTime()) / 86_400_000,
      );
      const pricePerNight = Number(roomType.base_price_ngn);
      const totalAmount = parseFloat(
        (pricePerNight * nights * roomsCount).toFixed(2),
      );
      const platformFee = parseFloat(
        ((totalAmount * Number(tenant.platform_fee_pct)) / 100).toFixed(2),
      );
      const hostPayout = parseFloat((totalAmount - platformFee).toFixed(2));

      booking = await bookingRepository.create(
        {
          tenantId,
          propertyId,
          roomTypeId,
          guestUserId,
          roomsCount,
          checkIn,
          checkOut,
          guestCount,
          totalAmountNgn: totalAmount,
          platformFeeNgn: platformFee,
          hostPayoutNgn: hostPayout,
          specialRequests,
          metadata: { sessionId, lockAcquiredAt: new Date().toISOString() },
        },
        client,
      );

      await outboxRepository.create(
        "booking.created",
        {
          bookingId: booking.id,
          bookingRef: booking.booking_ref,
          tenantId,
          guestUserId,
          status: "pending_payment",
          propertyId,
          roomTypeId,
          checkIn,
          checkOut,
          totalAmount,
        },
        client,
      );

      await redisClient.zadd(
        "schedule:booking_expiry",
        Date.now() + 30 * 60_000,
        booking.id,
      );
    });

    availabilityBroadcaster.publish(roomTypeId, {
      type: "locked",
      checkIn,
      checkOut,
    });

    bookingCreatedCounter.inc({
      tenant_id: tenantId,
      property_type: property.property_type,
    });
    await auditRepository.log({
      action: "created",
      resource: "booking",
      resourceId: booking.id,
      tenantId,
      userId: guestUserId,
    });

    logger.info("booking_initiated", {
      event: "booking_initiated",
      bookingId: booking.id,
      tenantId,
      guestUserId,
      requestId: requestContext.get()?.requestId,
    });

    return toDto(booking, sessionId);
  }

  /**
   * @description Confirm a paid booking, or cancel it and flag a refund if the rooms are gone
   * @param {string} bookingId - Booking ID
   * @param {string} transactionId - Gateway reference of the captured payment
   * @returns {Promise<Booking>} The booking
   */
  async confirmBookingByPayment(
    bookingId: string,
    transactionId: string,
  ): Promise<Booking> {
    const booking = await bookingRepository.findById(bookingId);
    if (!booking) throw AppError.notFound("Booking not found.");
    if (booking.status !== "pending_payment") {
      if (booking.status === "confirmed") return booking;
      throw AppError.conflict(
        `Booking is already in status: ${booking.status}`,
      );
    }

    const guest = await userRepository.findById(booking.guest_user_id);
    if (!guest) throw AppError.notFound("Guest user not found.");

    const rls = {
      tenantId: booking.tenant_id,
      userId: booking.guest_user_id,
    };

    const sessionId =
      (booking.metadata as Record<string, string>)["sessionId"] ?? "";

    let confirmed!: Booking;
    let soldOut = false;
    await withTransaction(async (client) => {
      // Same lock as initiateBooking: nobody can take the room between this
      // availability check and the decrement below.
      await availabilityRepository.lockRoomType(booking.room_type_id, client);
      // Drop our own hold first so it is not counted against us.
      if (sessionId) await availabilityRepository.releaseLock(sessionId, client);
      soldOut = !(await availabilityRepository.isAvailable(
        booking.room_type_id,
        booking.check_in,
        booking.check_out,
        booking.rooms_count,
        client,
      ));

      const reason = "Rooms were no longer available when payment arrived.";
      const row = await bookingRepository.updateStatus(
        bookingId,
        soldOut ? "cancelled" : "confirmed",
        soldOut ? { cancellation_reason: reason, cancelled_at: new Date() } : undefined,
        client,
        "pending_payment",
      );
      if (!row) throw AppError.conflict("Booking changed while payment was processing.");
      confirmed = row;

      if (soldOut) {
        await outboxRepository.create(
          "booking.cancelled",
          {
            bookingId,
            bookingRef: booking.booking_ref,
            tenantId: booking.tenant_id,
            guestUserId: booking.guest_user_id,
            status: "cancelled",
            propertyId: booking.property_id,
            roomTypeId: booking.room_type_id,
            checkIn: booking.check_in,
            checkOut: booking.check_out,
            totalAmount: Number(booking.total_amount_ngn),
            reason,
          },
          client,
        );
        // Money was captured and nothing refunds it automatically yet.
        await auditEventRepository.record(
          {
            tenantId: booking.tenant_id,
            actor: { type: "system" },
            action: "booking.refund_required",
            targetType: "booking",
            targetId: bookingId,
            affectedUserId: booking.guest_user_id,
            affectedUserEmail: guest.email,
            outcome: "allowed",
            metadata: { transactionId, amountNgn: Number(booking.total_amount_ngn) },
            requestId: requestContext.get()?.requestId,
          },
          client,
        );
        return;
      }

      await availabilityRepository.decrementAvailability(
        booking.room_type_id,
        booking.check_in,
        booking.check_out,
        booking.rooms_count,
        client,
      );

      await escrowRepository.create(
        {
          bookingId,
          tenantId: booking.tenant_id,
          amountNgn: Number(booking.total_amount_ngn),
          platformFeeNgn: Number(booking.platform_fee_ngn),
          hostPayoutNgn: Number(booking.host_payout_ngn),
        },
        client,
      );

      await ledgerService.recordPaymentReceived(
        client,
        bookingId,
        undefined,
        booking.tenant_id,
        Number(booking.total_amount_ngn),
      );

      await outboxRepository.create(
        "booking.confirmed",
        {
          bookingId,
          bookingRef: booking.booking_ref,
          tenantId: booking.tenant_id,
          guestUserId: booking.guest_user_id,
          status: "confirmed",
          propertyId: booking.property_id,
          roomTypeId: booking.room_type_id,
          checkIn: booking.check_in,
          checkOut: booking.check_out,
          totalAmount: Number(booking.total_amount_ngn),
        },
        client,
      );

      await outboxRepository.create(
        "booking.receipt.requested",
        {
          bookingId: booking.id,
          bookingRef: booking.booking_ref,
          propertyId: booking.property_id,
          roomTypeId: booking.room_type_id,
          guestUserId: booking.guest_user_id,
          totalAmountNgn: Number(booking.total_amount_ngn),
          platformFeeNgn: Number(booking.platform_fee_ngn),
          transactionId,
          gateway: "unknown",
          paidAt: new Date().toISOString(),
        },
        client,
      );

      await outboxRepository.create(
        "renter.upsert.requested",
        {
          ownerId: booking.tenant_id,
          guestUserId: booking.guest_user_id,
          fullName: `${guest.first_name} ${guest.last_name}`,
          email: guest.email,
          phone: guest.phone ?? undefined,
        },
        client,
      );

      await auditEventRepository.record(
        {
          tenantId: booking.tenant_id,
          actor: { type: "system" },
          action: "booking.confirmed",
          targetType: "booking",
          targetId: bookingId,
          affectedUserId: booking.guest_user_id,
          affectedUserEmail: guest.email,
          outcome: "allowed",
          metadata: { transactionId },
          requestId: requestContext.get()?.requestId,
        },
        client,
      );
    }, rls);

    if (soldOut) {
      logger.error("booking_refund_required", {
        event: "booking_refund_required",
        bookingId,
        transactionId,
        tenantId: booking.tenant_id,
      });
      return confirmed;
    }

    availabilityBroadcaster.publish(booking.room_type_id, {
      type: "booked",
      checkIn: booking.check_in,
      checkOut: booking.check_out,
    });

    bookingConfirmedCounter.inc({ tenant_id: booking.tenant_id });
    await auditRepository.log({
      action: "status_changed",
      resource: "booking",
      resourceId: bookingId,
      tenantId: booking.tenant_id,
      newValue: { status: "confirmed", transactionId },
    });

    await sseService.pushToUser(booking.guest_user_id, {
      type: "booking.confirmed",
      payload: { bookingId, bookingRef: booking.booking_ref, transactionId },
    });
    await sseService.pushToTenant(booking.tenant_id, {
      type: "booking.new",
      payload: {
        bookingId,
        bookingRef: booking.booking_ref,
        guestUserId: booking.guest_user_id,
      },
    });

    // Resolve guest/property display data then publish notification
    void resolveNotificationContext(booking)
      .then(
        ({ guestEmail, guestName, guestPhone, propertyName, roomTypeName }) => {
          const nights = Math.round(
            (new Date(booking.check_out).getTime() -
              new Date(booking.check_in).getTime()) /
              86_400_000,
          );
          void Promise.allSettled([
            publishNotifyBookingConfirmed({
              notificationId: uuid(),
              guestEmail,
              guestName,
              guestPhone,
              bookingRef: booking.booking_ref,
              propertyName,
              roomTypeName,
              checkIn: booking.check_in,
              checkOut: booking.check_out,
              nights,
              totalAmountNgn: Number(booking.total_amount_ngn),
              tenantId: booking.tenant_id,
              bookingId,
            }),
          ]);
        },
      )
      .catch((err) =>
        logger.error("notify_booking_confirmed_failed", {
          event: "notify_booking_confirmed_failed",
          bookingId,
          error: (err as Error).message,
        }),
      );

    logger.info("booking_confirmed", {
      event: "booking_confirmed",
      bookingId,
      tenantId: booking.tenant_id,
    });
    return confirmed;
  }

  /**
   * @description Cancel a booking, restoring stock and refunding escrow when it was confirmed
   * @param {string} bookingId - Booking ID
   * @param {string} requestingUserId - User cancelling, or "system" for expiry
   * @param {string} [reason] - Cancellation reason shown to the guest
   * @returns {Promise<BookingDto>} The booking
   */
  async cancelBooking(
    bookingId: string,
    requestingUserId: string,
    reason?: string,
  ): Promise<BookingDto> {
    const isSystem = requestingUserId === "system";

    const booking = isSystem
      ? await bookingRepository.findById(bookingId)
      : await bookingRepository.findByIdForActor(
          bookingId,
          requestingUserId,
          null,
        );

    if (!booking) throw AppError.notFound("Booking not found.");

    const cancelable: BookingStatus[] = ["pending_payment", "confirmed"];
    if (!cancelable.includes(booking.status)) {
      throw AppError.conflict(
        `Cannot cancel a booking with status: ${booking.status}`,
      );
    }
    if (!isSystem && booking.guest_user_id !== requestingUserId) {
      throw AppError.forbidden("You can only cancel your own bookings.");
    }

    const tenant = await tenantRepository.findById(booking.tenant_id);
    const refundAmount = tenant
      ? computeRefundAmount(
          Number(booking.total_amount_ngn),
          tenant.cancellation_policy as CancellationPolicyTier[],
          booking.check_in,
        )
      : 0;

    const rls = {
      tenantId: booking.tenant_id,
      userId: isSystem ? booking.guest_user_id : requestingUserId,
    };

    let cancelled!: Booking;

    await withTransaction(async (client) => {
      const row = await bookingRepository.updateStatus(
        bookingId,
        "cancelled",
        { cancellation_reason: reason, cancelled_at: new Date() },
        client,
        booking.status,
      );
      // No row means the status moved since we read it: refund nothing.
      if (!row) throw AppError.conflict("Booking changed while cancelling. Try again.");
      cancelled = row;

      if (booking.status === "confirmed") {
        await availabilityRepository.incrementAvailability(
          booking.room_type_id,
          booking.check_in,
          booking.check_out,
          booking.rooms_count,
          client,
        );
        await escrowRepository.initiateRefund(bookingId, refundAmount, client);
      }

      await outboxRepository.create(
        "booking.cancelled",
        {
          bookingId,
          bookingRef: booking.booking_ref,
          tenantId: booking.tenant_id,
          guestUserId: booking.guest_user_id,
          status: "cancelled",
          propertyId: booking.property_id,
          roomTypeId: booking.room_type_id,
          checkIn: booking.check_in,
          checkOut: booking.check_out,
          totalAmount: Number(booking.total_amount_ngn),
          reason,
        },
        client,
      );

      await auditEventRepository.record(
        {
          tenantId: booking.tenant_id,
          actor: isSystem
            ? { type: "system" }
            : { type: "user", id: requestingUserId },
          action: "booking.cancelled",
          targetType: "booking",
          targetId: bookingId,
          outcome: "allowed",
          metadata: { reason: reason ?? null, refundAmount },
          requestId: requestContext.get()?.requestId,
        },
        client,
      );
    }, rls);

    availabilityBroadcaster.publish(booking.room_type_id, {
      type: "released",
      checkIn: booking.check_in,
      checkOut: booking.check_out,
    });

    if (booking.status === "pending_payment") {
      const sessionId =
        (booking.metadata as Record<string, string>)["sessionId"] ?? "";
      if (sessionId) {
        await availabilityRepository.releaseLock(sessionId).catch(() => null);
      }
    }

    bookingCancelledCounter.inc({
      tenant_id: booking.tenant_id,
      reason_type: reason ? "guest_reason" : "no_reason",
    });

    await auditRepository.log({
      action: "status_changed",
      resource: "booking",
      resourceId: bookingId,
      tenantId: booking.tenant_id,
      newValue: { status: "cancelled", reason, refundAmount },
    });

    await sseService.pushToUser(booking.guest_user_id, {
      type: "booking.cancelled",
      payload: { bookingId, bookingRef: booking.booking_ref, refundAmount },
    });

    void resolveNotificationContext(booking)
      .then(({ guestEmail, guestName, propertyName }) => {
        void Promise.allSettled([
          publishNotifyBookingCancelled({
            notificationId: uuid(),
            guestEmail,
            guestName,
            bookingRef: booking.booking_ref,
            propertyName,
            roomTypeName: "",
            checkIn: booking.check_in,
            checkOut: booking.check_out,
            nights: 0,
            totalAmountNgn: Number(booking.total_amount_ngn),
            tenantId: booking.tenant_id,
            bookingId,
            reason,
          }),
        ]);
      })
      .catch((err) =>
        logger.error("notify_booking_cancelled_failed", {
          event: "notify_booking_cancelled_failed",
          bookingId,
          error: (err as Error).message,
        }),
      );

    logger.info("booking_cancelled", {
      event: "booking_cancelled",
      bookingId,
      refundAmount,
      requestingUserId,
    });

    return toDto(cancelled);
  }

  /**
   * @description Move a confirmed booking to checked in
   * @param {string} bookingId - Booking ID
   * @param {string} hostUserId - Host user ID
   * @returns {Promise<BookingDto>} The booking
   */
  async checkIn(bookingId: string, hostUserId: string): Promise<BookingDto> {
    const booking = await bookingRepository.findByIdForActor(
      bookingId,
      hostUserId,
      requestContext.get()?.tenantId ?? null,
    );
    if (!booking) throw AppError.notFound("Booking not found.");
    if (booking.status !== "confirmed")
      throw AppError.conflict("Only confirmed bookings can be checked in.");

    const updated = await withTransaction(async (client) => {
      const b = await bookingRepository.updateStatus(
        bookingId,
        "checked_in",
        undefined,
        client,
        "confirmed",
      );
      if (!b) throw AppError.conflict("Booking changed. Reload and try again.");
      await outboxRepository.create(
        "booking.checked_in",
        {
          bookingId,
          bookingRef: booking.booking_ref,
          tenantId: booking.tenant_id,
          guestUserId: booking.guest_user_id,
          status: "checked_in",
          propertyId: booking.property_id,
          roomTypeId: booking.room_type_id,
          checkIn: booking.check_in,
          checkOut: booking.check_out,
          totalAmount: Number(booking.total_amount_ngn),
        },
        client,
      );
      await auditEventRepository.record(
        {
          tenantId: booking.tenant_id,
          actor: { type: "user", id: hostUserId },
          action: "booking.checked_in",
          targetType: "booking",
          targetId: bookingId,
          affectedUserId: booking.guest_user_id,
          outcome: "allowed",
          requestId: requestContext.get()?.requestId,
        },
        client,
      );
      return b;
    });

    await sseService.pushToUser(booking.guest_user_id, {
      type: "booking.checked_in",
      payload: { bookingId, bookingRef: booking.booking_ref },
    });
    await auditRepository.log({
      action: "status_changed",
      resource: "booking",
      resourceId: bookingId,
      tenantId: booking.tenant_id,
      userId: hostUserId,
      newValue: { status: "checked_in" },
    });

    void resolveNotificationContext(booking)
      .then(({ guestEmail, guestName, propertyName }) => {
        void Promise.allSettled([
          publishNotifyBookingCheckedIn({
            notificationId: uuid(),
            guestEmail,
            guestName,
            bookingRef: booking.booking_ref,
            propertyName,
            roomTypeName: "",
            checkIn: booking.check_in,
            checkOut: booking.check_out,
            nights: 0,
            totalAmountNgn: Number(booking.total_amount_ngn),
            tenantId: booking.tenant_id,
            bookingId,
          }),
        ]);
      })
      .catch((err) =>
        logger.error("notify_checkin_failed", {
          event: "notify_checkin_failed",
          bookingId,
          error: (err as Error).message,
        }),
      );

    logger.info("booking_checked_in", {
      event: "booking_checked_in",
      bookingId,
      hostUserId,
    });
    return toDto(updated);
  }

  /**
   * @description Move a checked-in booking to checked out and release escrow
   * @param {string} bookingId - Booking ID
   * @param {string} hostUserId - Host user ID
   * @returns {Promise<BookingDto>} The booking
   */
  async checkOut(bookingId: string, hostUserId: string): Promise<BookingDto> {
    const booking = await bookingRepository.findByIdForActor(
      bookingId,
      hostUserId,
      requestContext.get()?.tenantId ?? null,
    );
    if (!booking) throw AppError.notFound("Booking not found.");
    if (booking.status !== "checked_in")
      throw AppError.conflict("Only checked-in bookings can be checked out.");

    const updated = await withTransaction(async (client) => {
      const b = await bookingRepository.updateStatus(
        bookingId,
        "checked_out",
        undefined,
        client,
        "checked_in",
      );
      if (!b) throw AppError.conflict("Booking changed. Reload and try again.");
      await escrowRepository.release(bookingId, client);
      await outboxRepository.create(
        "booking.host_statement.requested",
        {
          bookingId,
          bookingRef: booking.booking_ref,
          propertyId: booking.property_id,
          roomTypeId: booking.room_type_id,
          tenantId: booking.tenant_id,
          totalAmountNgn: Number(booking.total_amount_ngn),
          platformFeeNgn: Number(booking.platform_fee_ngn),
          hostPayoutNgn: Number(booking.host_payout_ngn),
          checkIn: booking.check_in,
          checkOut: booking.check_out,
          releasedAt: new Date().toISOString(),
        },
        client,
      );
      await outboxRepository.create(
        "booking.checked_out",
        {
          bookingId,
          bookingRef: booking.booking_ref,
          tenantId: booking.tenant_id,
          guestUserId: booking.guest_user_id,
          status: "checked_out",
          propertyId: booking.property_id,
          roomTypeId: booking.room_type_id,
          checkIn: booking.check_in,
          checkOut: booking.check_out,
          totalAmount: Number(booking.total_amount_ngn),
        },
        client,
      );
      await auditEventRepository.record(
        {
          tenantId: booking.tenant_id,
          actor: { type: "user", id: hostUserId },
          action: "booking.checked_out",
          targetType: "booking",
          targetId: bookingId,
          affectedUserId: booking.guest_user_id,
          outcome: "allowed",
          metadata: { hostPayoutNgn: Number(booking.host_payout_ngn) },
          requestId: requestContext.get()?.requestId,
        },
        client,
      );
      return b;
    });

    await auditRepository.log({
      action: "status_changed",
      resource: "booking",
      resourceId: bookingId,
      tenantId: booking.tenant_id,
      userId: hostUserId,
      newValue: { status: "checked_out" },
    });

    void resolveNotificationContext(booking)
      .then(({ guestEmail, guestName, propertyName }) => {
        void Promise.allSettled([
          publishNotifyBookingCheckedOut({
            notificationId: uuid(),
            guestEmail,
            guestName,
            bookingRef: booking.booking_ref,
            propertyName,
            roomTypeName: "",
            checkIn: booking.check_in,
            checkOut: booking.check_out,
            nights: 0,
            totalAmountNgn: Number(booking.total_amount_ngn),
            tenantId: booking.tenant_id,
            bookingId,
          }),
        ]);
      })
      .catch((err) =>
        logger.error("notify_checkout_failed", {
          event: "notify_checkout_failed",
          bookingId,
          error: (err as Error).message,
        }),
      );

    logger.info("booking_checked_out", {
      event: "booking_checked_out",
      bookingId,
      hostUserId,
    });
    return toDto(updated);
  }

  /**
   * @description Get one booking visible to the current user
   * @param {string} id - Booking ID
   * @returns {Promise<BookingDto>} The booking
   */
  async getBookingById(id: string): Promise<BookingDto> {
    const ctx = requestContext.get();
    const userId = ctx?.userId;
    if (!userId) throw AppError.unauthorized();

    const b = await bookingRepository.findByIdForActor(
      id,
      userId,
      ctx?.tenantId ?? null,
    );
    if (!b) throw AppError.notFound("Booking not found.");

    const [property, roomType] = await Promise.all([
      propertyRepository.findPropertyById(b.property_id),
      propertyRepository.findRoomTypeById(b.room_type_id),
    ]);

    return toDto(b, "", {
      propertyName: property?.name,
      roomTypeImage: roomType?.images?.[0],
      propertyCity: property?.address?.city,
      roomTypeName: roomType?.name,
    });
  }

  /**
   * @description List a guest's bookings
   * @param {string} guestUserId - Guest user ID
   * @param {object} [opts] - Filters and paging
   * @returns {Promise<BookingDto[]>} The bookings
   */
  async getGuestBookings(
    guestUserId: string,
    opts: {
      status?: string;
      checkInAfter?: string;
      checkInBefore?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<BookingDto[]> {
    return (await bookingRepository.listByGuest(guestUserId, opts)).map((b) =>
      toDto(b),
    );
  }

  /**
   * @description List a page of a tenant's bookings with the total
   * @param {string} tenantId - Tenant ID
   * @param {object} opts - Filters and paging
   * @returns {Promise<{ data: BookingDto[]; total: number }>} The page of bookings and the total
   */
  async getTenantBookings(
    tenantId: string,
    opts: TenantBookingFilters & { page: number; limit: number },
  ): Promise<{ data: BookingDto[]; total: number }> {
    const { page, limit, ...filters } = opts;
    const [rows, total] = await Promise.all([
      bookingRepository.listByTenant(tenantId, undefined, page, limit, filters),
      bookingRepository.countByTenant(tenantId, filters),
    ]);
    return { data: rows.map((b) => toDto(b)), total };
  }

  /**
   * @description Get booking statistics for a tenant
   * @param {string} tenantId - Tenant ID
   * @returns The aggregated figures
   */
  async getTenantBookingStats(tenantId: string) {
    return bookingRepository.getStatsForTenant(tenantId);
  }

  /**
   * @description Apply a host-driven status transition
   * @param {string} tenantId - Tenant ID
   * @param {string} bookingId - Booking ID
   * @param {BookingStatus} targetStatus - Status to move to
   * @param {string} actorUserId - User making the change
   * @returns {Promise<BookingDto>} The booking
   */
  async transitionStatus(
    tenantId: string,
    bookingId: string,
    targetStatus: BookingStatus,
    actorUserId: string,
  ): Promise<BookingDto> {
    const booking = await bookingRepository.findByIdForActor(
      bookingId,
      tenantId,
      requestContext.get()?.tenantId ?? null,
    );
    if (!booking) throw AppError.notFound("Booking not found.");
    if (booking.tenant_id !== tenantId)
      throw AppError.notFound("Booking not found.");

    const allowed = BOOKING_STATUS_TRANSITIONS[booking.status] ?? [];
    if (!allowed.includes(targetStatus)) {
      throw AppError.conflict(
        allowed.length
          ? `Cannot move a booking from "${booking.status}" to "${targetStatus}". Valid next states: ${allowed.join(", ")}.`
          : `"${booking.status}" is a terminal state, no further transitions are allowed.`,
      );
    }

    const updated = await withTransaction(async (client) => {
      const b = await bookingRepository.updateStatus(
        bookingId,
        targetStatus,
        undefined,
        client,
        booking.status,
      );
      if (!b) throw AppError.conflict("Booking changed. Reload and try again.");

      await auditRepository.log({
        action: "status_changed",
        resource: "booking",
        resourceId: bookingId,
        tenantId,
        userId: actorUserId,
        oldValue: { status: booking.status },
        newValue: { status: targetStatus },
      });

      await outboxRepository.create(
        "booking.status_changed",
        {
          bookingId,
          bookingRef: booking.booking_ref,
          tenantId,
          fromStatus: booking.status,
          toStatus: targetStatus,
        },
        client,
      );
      await auditEventRepository.record(
        {
          tenantId,
          actor: { type: "user", id: actorUserId },
          action: "booking.status_transitioned",
          targetType: "booking",
          targetId: bookingId,
          outcome: "allowed",
          before: { status: booking.status },
          after: { status: targetStatus },
          requestId: requestContext.get()?.requestId,
        },
        client,
      );

      return b;
    });

    logger.info("booking_status_transitioned", {
      event: "booking_status_transitioned",
      bookingId,
      from: booking.status,
      to: targetStatus,
    });

    return toDto(updated);
  }

  /**
   * @description Get daily revenue for a tenant
   * @param {string} tenantId - Tenant ID
   * @param {string} range - Range key such as 7-days
   * @returns The aggregated figures
   */
  async getRevenueTrend(tenantId: string, range: string) {
    const days = { "7-days": 7, "30-days": 30, "90-days": 90 }[range] ?? 7;
    return bookingRepository.getRevenueTrend(tenantId, days);
  }

  /**
   * @description Record that bookings were exported
   * @param {string} tenantId - Tenant ID
   * @param {string | undefined} userId - User ID
   * @param {Request} req - Request, recorded in the audit log
   * @returns {Promise<void>} Nothing
   */
  async recordExport(tenantId: string, userId: string | undefined, req: Request): Promise<void> {
    await auditRepository.log({ action: "exported", resource: "bookings_pdf", tenantId, userId, req });
  }

  /**
   * @description Build the rows and columns of the bookings export
   * @param {string} tenantId - Tenant ID
   * @returns The aggregated figures
   */
  async buildExportReport(tenantId: string) {
    const bookings = await bookingRepository.listByTenant(tenantId, undefined, 1, 1000);
    return {
      title: "Bookings Export",
      subtitle: "All bookings for your properties",
      generatedAt: new Date(),
      columns: [
        { key: "ref", label: "Reference" },
        { key: "guest", label: "Guest" },
        { key: "checkIn", label: "Check-in" },
        { key: "checkOut", label: "Check-out" },
        { key: "status", label: "Status" },
        { key: "total", label: "Total (₦)", align: "right" as const },
      ],
      rows: bookings.map((b) => ({
        ref: b.booking_ref,
        guest: [b.guest_first_name, b.guest_last_name].filter(Boolean).join(" ") || b.guest_user_id,
        checkIn: new Date(b.check_in).toLocaleDateString("en-NG"),
        checkOut: new Date(b.check_out).toLocaleDateString("en-NG"),
        status: b.status,
        total: Number(b.total_amount_ngn).toLocaleString("en-NG"),
      })),
    };
  }

  /**
   * @description Get trend and comparison data for a property the tenant owns
   * @param {string} propertyId - Property ID
   * @param {string} tenantId - Tenant ID
   * @param {number} days - Number of days to cover
   * @returns The aggregated figures
   */
  async getPropertyPerformance(
    propertyId: string,
    tenantId: string,
    days: number,
  ) {
    const property = await propertyRepository.findPropertyById(propertyId);
    if (!property || property.tenant_id !== tenantId) {
      throw AppError.notFound("Property not found.");
    }
    const [trend, comparison] = await Promise.all([
      bookingRepository.getPropertyPerformance(propertyId, tenantId, days),
      bookingRepository.getPropertySaleComparison(tenantId, propertyId),
    ]);
    return { trend, comparison };
  }
}

export const bookingService = instrumentService(
  new BookingService(),
  measureBookingOp,
  {
    initiateBooking: "initiate",
    confirmBookingByPayment: "confirm",
    cancelBooking: "cancel",
    checkIn: "check_in",
    checkOut: "check_out",
    getTenantBookings: "list_tenant",
    getGuestBookings: "list_guest",
    getBookingById: "get_by_id",
    transitionStatus: "transition",
  },
);

import { requestContext } from "../context/requestContext";
import logger from "../utils/logger";
import { BookingStatus } from "../types";
import { EXCHANGES, getRabbitMQChannel, ROUTING_KEYS } from "./connection";

/**
 * @description Publish one message and wait for the broker to confirm it
 * @param {string} exchange - Target exchange
 * @param {string} routingKey - Routing key
 * @param {unknown} payload - JSON-serialisable message body
 * @returns {Promise<void>} Resolves on broker ack, rejects on nack or channel error
 */
function publish(exchange: string, routingKey: string, payload: unknown): Promise<void> {
  const published = new Promise<void>((resolve, reject) => {
    const channel = getRabbitMQChannel();
    const ctx = requestContext.get();
    channel.publish(
      exchange,
      routingKey,
      Buffer.from(JSON.stringify(payload)),
      {
        persistent: true,
        contentType: "application/json",
        timestamp: Date.now(),
        appId: "booking-platform",
        headers: {
          "x-request-id": ctx?.requestId ?? "",
          "x-tenant-id": ctx?.tenantId ?? "",
        },
      },
      (err: unknown) => (err ? reject(err) : resolve()),
    );
  });
  // Logged here so callers that do not await never cause an unhandled rejection.
  // Callers that do await (the outbox poller) still receive the failure.
  published.catch((err: unknown) => {
    logger.error("publish_failed", { event: "publish_failed", exchange, routingKey, error: (err as Error).message });
  });
  return published;
}

export interface BookingEventPayload {
  bookingId: string;
  bookingRef: string;
  tenantId: string;
  guestUserId: string;
  status: BookingStatus;
  propertyId: string;
  roomTypeId: string;
  checkIn: string;
  checkOut: string;
  totalAmount: number;
  reason?: string;
}


export interface NotifyInvitationPayload {
  notificationId: string;
  email: string;
  tenantId: string;
  tenantName: string;
  roleName: string;
  code: string;
  iconUrl?: string;
  signupUrl?: string;
}

export interface PaymentEventPayload {
  bookingId: string;
  tenantId: string;
  guestUserId: string;
  amountNgn: number;
  transactionId: string;
  gateway: string;
}

export interface EscrowEventPayload {
  escrowId: string;
  bookingId: string;
  tenantId: string;
  hostPayoutNgn: number;
  refundAmountNgn?: number;
}

export interface NotifyAuthOtpPayload {
  notificationId: string;
  email: string;
  firstName: string;
  otp: string;
  phone?: string;
  purpose?: string;
  expiresMinutes?: number;
  iconUrl?: string;
}

export interface NotifyBookingPayload {
notificationId: string;
  guestEmail: string;
  guestName: string;
  guestPhone?: string;
  bookingRef: string;
  propertyName: string;
  roomTypeName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  totalAmountNgn: number;
  tenantId: string;
  bookingId: string;
  reason?: string;
}

export interface NotifyPaymentPayload {
 notificationId: string;
  guestEmail: string;
  guestName: string;
  bookingRef: string;
  amountNgn: number;
  gateway: string;
  transactionId: string;
  tenantId: string;
  bookingId: string;
  failureReason?: string;
  roomTypeName?: string;
}

export interface NotifyAuthOtpPayload {
  notificationId: string;
  email: string;
  firstName: string;
  phone?: string;
  otp: string;
}

export interface NotifyAuthPasswordRequestResetPayload {
  notificationId: string;
  email: string;
  firstName?: string;
  resetUrl: string;
}


export interface NotifyAuthRegisteredPayload {
  notificationId: string;
  email: string;
  firstName: string;
  lastName: string;
  tenantName?: string;
  tenantSlug?: string;
  userType: string;
}

export interface NotifyEscrowPayload {
  notificationId: string;
  hostEmail: string;
  hostName: string;
  bookingRef: string;
  propertyName: string;
  checkIn: string;
  checkOut: string;
  hostPayoutNgn: number;
  tenantId: string;
  refundAmountNgn?: number;
}

export interface BookingReceiptRequestedPayload {
  bookingId: string;
  bookingRef: string;
  propertyId: string;
  roomTypeId: string;
  guestUserId: string;
  totalAmountNgn: number;
  platformFeeNgn: number;
  transactionId: string;
  gateway: string;
  paidAt: string;
}


export interface RentalsRecordUpsertedPayload {
  ownerId: string;
  guestUserId: string;
  fullName: string;
  email: string;
  phone: string;
}
export function publishBookingCreated(p: BookingEventPayload): Promise<void> {
  return publish(EXCHANGES.BOOKING, ROUTING_KEYS.BOOKING_CREATED, p);
}
export function publishBookingConfirmed(p: BookingEventPayload): Promise<void> {
  return publish(EXCHANGES.BOOKING, ROUTING_KEYS.BOOKING_CONFIRMED, p);
}
export function publishBookingCancelled(p: BookingEventPayload): Promise<void> {
  return publish(EXCHANGES.BOOKING, ROUTING_KEYS.BOOKING_CANCELLED, p);
}
export function publishBookingCheckedIn(p: BookingEventPayload): Promise<void> {
  return publish(EXCHANGES.BOOKING, ROUTING_KEYS.BOOKING_CHECKED_IN, p);
}
export function publishBookingCheckedOut(p: BookingEventPayload): Promise<void> {
  return publish(EXCHANGES.BOOKING, ROUTING_KEYS.BOOKING_CHECKED_OUT, p);
}
export function publishPaymentConfirmed(p: PaymentEventPayload): Promise<void> {
  return publish(EXCHANGES.PAYMENT, ROUTING_KEYS.PAYMENT_CONFIRMED, p);
}
export function publishPaymentFailed(p: PaymentEventPayload): Promise<void> {
  return publish(EXCHANGES.PAYMENT, ROUTING_KEYS.PAYMENT_FAILED, p);
}
export function publishPaymentInitiated(p: PaymentEventPayload): Promise<void> {
  return publish(EXCHANGES.PAYMENT, ROUTING_KEYS.PAYMENT_INITIATED, p);
}
export function publishEscrowReleased(p: EscrowEventPayload): Promise<void> {
  return publish(EXCHANGES.BOOKING, ROUTING_KEYS.ESCROW_RELEASED, p);
}
export function publishEscrowRefunded(p: EscrowEventPayload): Promise<void> {
  return publish(EXCHANGES.BOOKING, ROUTING_KEYS.ESCROW_REFUNDED, p);
}

export function publishNotifyBookingConfirmed(p: NotifyBookingPayload): Promise<void> {
  return publish(EXCHANGES.NOTIFICATION, ROUTING_KEYS.NOTIFY_BOOKING_CONFIRMED, p);
}
export function publishNotifyBookingCancelled(p: NotifyBookingPayload): Promise<void> {
  return publish(EXCHANGES.NOTIFICATION, ROUTING_KEYS.NOTIFY_BOOKING_CANCELLED, p);
}
export function publishNotifyBookingCheckedIn(p: NotifyBookingPayload): Promise<void> {
  return publish(EXCHANGES.NOTIFICATION, ROUTING_KEYS.NOTIFY_BOOKING_CHECKED_IN, p);
}
export function publishNotifyBookingCheckedOut(p: NotifyBookingPayload): Promise<void> {
  return publish(EXCHANGES.NOTIFICATION, ROUTING_KEYS.NOTIFY_BOOKING_CHECKED_OUT, p);
}
export function publishNotifyPaymentConfirmed(p: NotifyPaymentPayload): Promise<void> {
  return publish(EXCHANGES.NOTIFICATION, ROUTING_KEYS.NOTIFY_PAYMENT_CONFIRMED, p);
}
export function publishNotifyPaymentFailed(p: NotifyPaymentPayload): Promise<void> {
  return publish(EXCHANGES.NOTIFICATION, ROUTING_KEYS.NOTIFY_PAYMENT_FAILED, p);
}
export function publishNotifyAuthOtp(p: NotifyAuthOtpPayload): Promise<void> {
  return publish(EXCHANGES.NOTIFICATION, ROUTING_KEYS.NOTIFY_AUTH_OTP, p);
}

export function publishNotifyAuthPasswordRequestResetPayload(p: NotifyAuthPasswordRequestResetPayload): Promise<void> {
  return publish(EXCHANGES.NOTIFICATION, ROUTING_KEYS.NOTIFY_AUTH_REQUEST_PASSQWORD_RESET, p);
}

// 
export function publishNotifyAuthRegistered(
  p: NotifyAuthRegisteredPayload,
): Promise<void> {
  return publish(EXCHANGES.NOTIFICATION, ROUTING_KEYS.NOTIFY_AUTH_REGISTERED, p);
}
export function publishNotifyEscrowReleased(p: NotifyEscrowPayload): Promise<void> {
  return publish(EXCHANGES.NOTIFICATION, ROUTING_KEYS.NOTIFY_ESCROW_RELEASED, p);
}

export function publishBookingReceiptRequested(
  p: BookingReceiptRequestedPayload,
): Promise<void> {
  return publish(EXCHANGES.BOOKING, ROUTING_KEYS.BOOKING_RECEIPT_REQUESTED, p);
}

export interface HostStatementRequestedPayload {
  bookingId:      string;
  bookingRef:     string;
  propertyId:     string;
  roomTypeId:     string;
  tenantId:       string;
  totalAmountNgn: number;
  platformFeeNgn: number;
  hostPayoutNgn:  number;
  checkIn:        string;
  checkOut:       string;
  releasedAt:     string;
}

export function publishHostStatementRequested(
  p: HostStatementRequestedPayload,
): Promise<void> {
  return publish(EXCHANGES.BOOKING, ROUTING_KEYS.HOST_STATEMENT_REQUESTED, p);
}

export interface AuditLogRequestedPayload {
  tenantId?:    string;
  userId?:      string;
  action:       string;
  resource:     string;
  resourceId?:  string;
  oldValue?:    Record<string, unknown>;
  newValue?:    Record<string, unknown>;
  ipAddress?:   string;
  userAgent?:   string;
  requestId?:   string;
}

export function publishAuditLogRequested(
  p: AuditLogRequestedPayload,
): Promise<void> {
  return publish(EXCHANGES.BOOKING, ROUTING_KEYS.AUDIT_LOG_REQUESTED, p);
}

export interface PropertySyncPayload {
  propertyId:    string;
  tenantId:      string;
  name?:         string;
  description?:  string;
  city?:         string;
  propertyType?: string;
  amenities?:    string[];
  fromPriceNgn?: number | null;
  latitude?:     number | null;
  longitude?:    number | null;
  createdAt?:    string;
  updatedAt?:    string;
}

export function publishPropertyCreated(p: PropertySyncPayload): Promise<void> {
  return publish(EXCHANGES.BOOKING, ROUTING_KEYS.PROPERTY_CREATED, p);
}
export function publishPropertyUpdated(p: PropertySyncPayload): Promise<void> {
  return publish(EXCHANGES.BOOKING, ROUTING_KEYS.PROPERTY_UPDATED, p);
}
export function publishPropertyDeleted(p: { propertyId: string }): Promise<void> {
  return publish(EXCHANGES.BOOKING, ROUTING_KEYS.PROPERTY_DELETED, p);
}

export function publishRentalsRecordUpserted(
  p: RentalsRecordUpsertedPayload,
): Promise<void> {
  return publish(EXCHANGES.BOOKING, ROUTING_KEYS.RENTERS_RECORED_UPSERTED, p);
}


export function publishNotifyInvitation(p: NotifyInvitationPayload): Promise<void> {
  return publish(EXCHANGES.NOTIFICATION, ROUTING_KEYS.NOTIFY_INVITATION, p);
}

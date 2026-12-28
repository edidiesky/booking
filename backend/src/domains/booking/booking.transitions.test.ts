/**
 * Exhaustive-ish (status × event) table for BookingService.
 * Extend rows as new transitions are added in production.
 */
import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import type { BookingStatus } from "../../types";

jest.mock("@booking/shared", () => ({
  withTransaction: jest.fn(async (fn: (c: object) => Promise<unknown>) =>
    fn({ query: jest.fn() }),
  ),
  outboxRepository: { create: jest.fn<(...args: any[]) => any>().mockResolvedValue({}) },
  availabilityBroadcaster: { publish: jest.fn() },
  redisClient: { zadd: jest.fn(), zrem: jest.fn() },
}));

jest.mock("./booking.repository", () => ({
  bookingRepository: {
    findById: jest.fn(),
    findByIdForActor: jest.fn(),
    updateStatus: jest.fn(),
  },
}));
jest.mock("../availability/availability.repository", () => ({
  availabilityRepository: {
    decrementAvailability: jest.fn(),
    incrementAvailability: jest.fn(),
    lockRoomType: jest.fn(), isAvailable: jest.fn(async () => true), releaseLock: jest.fn(async () => undefined),
  },
}));
jest.mock("../tenant/tenant.repository", () => ({ tenantRepository: { findById: jest.fn() } }));
jest.mock("../property/property.repository", () => ({
  propertyRepository: { findPropertyById: jest.fn(), findRoomTypeById: jest.fn() },
}));
jest.mock("../ledger/ledger.service", () => ({ ledgerService: { recordPaymentReceived: jest.fn() } }));
jest.mock("../../messaging/publisher", () => ({
  publishNotifyBookingConfirmed: jest.fn(),
  publishNotifyBookingCancelled: jest.fn(),
}));
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));
jest.mock("../escrow/escrow.repository", () => ({
  escrowRepository: {
    create: jest.fn(),
    initiateRefund: jest.fn(),
  },
}));
jest.mock("../auth/auth.repository", () => ({
  userRepository: { findById: jest.fn<(...args: any[]) => any>().mockResolvedValue({ id: "g1", email: "g@x.com" }) },
}));
jest.mock("../audit/audit.repository", () => ({
  auditRepository: { log: jest.fn() },
}));
jest.mock("../audit/auditEvent.repository", () => ({
  auditEventRepository: { record: jest.fn() },
}));
jest.mock("../../utils/metrics", () => ({
  bookingConfirmedCounter: { inc: jest.fn() },
  bookingCancelledCounter: { inc: jest.fn() },
  measureBookingOp: (_: string, fn: () => Promise<unknown>) => fn(),
}));
jest.mock("../sse/sse.service", () => ({
  sseService: { pushToUser: jest.fn(), pushToTenant: jest.fn() },
}));
jest.mock("../../context/requestContext", () => ({
  requestContext: { get: () => ({ requestId: "req-1" }) },
}));

import { BookingService } from "./booking.service";
import { bookingRepository } from "./booking.repository";

const mockedFind = bookingRepository.findById as jest.Mock;

function baseBooking(status: BookingStatus) {
  return {
    id: "booking-1",
    booking_ref: "BK-1",
    status,
    guest_user_id: "guest-1",
    tenant_id: "tenant-1",
    room_type_id: "rt-1",
    check_in: "2026-11-01",
    check_out: "2026-11-03",
    rooms_count: 1,
    total_amount_ngn: "50000",
    platform_fee_ngn: "5000",
    host_payout_ngn: "45000",
    metadata: { sessionId: "session-1" },
  };
}

type Event = "confirm_payment" | "cancel_owner" | "cancel_stranger";

/**
 * expected: "ok" | statusCode
 */
const TRANSITIONS: Array<{
  status: BookingStatus;
  event: Event;
  expected: "ok" | number;
}> = [
  { status: "pending_payment", event: "confirm_payment", expected: "ok" },
  { status: "confirmed", event: "confirm_payment", expected: "ok" }, // idempotent
  { status: "cancelled", event: "confirm_payment", expected: 409 },
  { status: "checked_in", event: "confirm_payment", expected: 409 },
  { status: "checked_out", event: "confirm_payment", expected: 409 },
  { status: "pending_payment", event: "cancel_owner", expected: "ok" },
  { status: "confirmed", event: "cancel_owner", expected: "ok" },
  { status: "cancelled", event: "cancel_owner", expected: 409 },
  { status: "checked_in", event: "cancel_owner", expected: 409 },
  { status: "pending_payment", event: "cancel_stranger", expected: 403 },
];

describe("BookingService — status × event table", () => {
  const service = new BookingService();

  beforeEach(() => {
    jest.clearAllMocks();
    (bookingRepository.updateStatus as jest.Mock<(...args: any[]) => any>).mockResolvedValue(baseBooking("confirmed"));
  });

  it.each(TRANSITIONS)(
    "$status + $event → $expected",
    async ({ status, event, expected }) => {
      mockedFind.mockResolvedValue(baseBooking(status) as never);
      (bookingRepository.findByIdForActor as jest.Mock).mockResolvedValue(baseBooking(status) as never);

      let result: unknown;
      let err: { statusCode?: number } | undefined;
      try {
        if (event === "confirm_payment") {
          result = await service.confirmBookingByPayment("booking-1", "tx-1");
        } else if (event === "cancel_owner") {
          result = await service.cancelBooking("booking-1", "guest-1");
        } else {
          result = await service.cancelBooking("booking-1", "other-user");
        }
      } catch (e) {
        err = e as { statusCode?: number };
      }

      if (expected === "ok") {
        expect(err).toBeUndefined();
        expect(result).toBeTruthy();
      } else {
        expect(err?.statusCode).toBe(expected);
      }
    },
  );
});

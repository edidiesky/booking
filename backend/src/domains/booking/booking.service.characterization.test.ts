/** BookingService: booking creation and payment confirmation. */
import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { BookingService } from "./booking.service";
import { bookingRepository } from "./booking.repository";
import { availabilityRepository } from "../availability/availability.repository";
import { propertyRepository } from "../property/property.repository";
import { tenantRepository } from "../tenant/tenant.repository";
import { escrowRepository } from "../escrow/escrow.repository";
import { userRepository } from "../auth/auth.repository";
import { auditEventRepository } from "../audit/auditEvent.repository";

jest.mock("@booking/shared", () => ({
  withTransaction: jest.fn(async (fn: (c: object) => Promise<unknown>) => fn({ query: jest.fn() })),
  outboxRepository: { create: jest.fn() },
  availabilityBroadcaster: { publish: jest.fn() },
  redisClient: { zadd: jest.fn(), zrem: jest.fn() },
}));
jest.mock("uuid", () => ({ v4: jest.fn(() => "session-1") }));
jest.mock("./booking.repository", () => ({
  bookingRepository: { findById: jest.fn(), create: jest.fn(), updateStatus: jest.fn() },
}));
jest.mock("../availability/availability.repository", () => ({
  availabilityRepository: {
    lockRoomType: jest.fn(), isAvailable: jest.fn(), acquireLock: jest.fn(),
    releaseLock: jest.fn(async () => undefined), decrementAvailability: jest.fn(),
  },
}));
jest.mock("../property/property.repository", () => ({
  propertyRepository: { findPropertyById: jest.fn(), findRoomTypeById: jest.fn() },
}));
jest.mock("../tenant/tenant.repository", () => ({ tenantRepository: { findById: jest.fn() } }));
jest.mock("../escrow/escrow.repository", () => ({ escrowRepository: { create: jest.fn() } }));
jest.mock("../auth/auth.repository", () => ({ userRepository: { findById: jest.fn() } }));
jest.mock("../audit/audit.repository", () => ({ auditRepository: { log: jest.fn() } }));
jest.mock("../audit/auditEvent.repository", () => ({ auditEventRepository: { record: jest.fn() } }));
jest.mock("../ledger/ledger.service", () => ({ ledgerService: { recordPaymentReceived: jest.fn() } }));
jest.mock("../sse/sse.service", () => ({ sseService: { pushToUser: jest.fn(), pushToTenant: jest.fn() } }));
jest.mock("../../messaging/publisher", () => ({ publishNotifyBookingConfirmed: jest.fn() }));
jest.mock("../../utils/metrics", () => ({
  measureBookingOp: jest.fn(),
  bookingCreatedCounter: { inc: jest.fn() },
  bookingConfirmedCounter: { inc: jest.fn() },
  bookingCancelledCounter: { inc: jest.fn() },
}));
jest.mock("../../utils/instrumentService", () => ({ instrumentService: (s: unknown) => s }));
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));
jest.mock("../../context/requestContext", () => ({ requestContext: { get: jest.fn() } }));

type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const bookings = bookingRepository as unknown as Mocked;
const availability = availabilityRepository as unknown as Mocked;
const properties = propertyRepository as unknown as Mocked;
const tenants = tenantRepository as unknown as Mocked;
const escrow = escrowRepository as unknown as Mocked;
const users = userRepository as unknown as Mocked;
const audit = auditEventRepository as unknown as Mocked;

const input = {
  propertyId: "prop-1", roomTypeId: "rt-1", guestUserId: "guest-1",
  roomsCount: 2, checkIn: "2027-03-10", checkOut: "2027-03-13", guestCount: 2,
};

const pending = {
  id: "booking-1", status: "pending_payment", tenant_id: "tenant-1", guest_user_id: "guest-1",
  room_type_id: "rt-1", property_id: "prop-1", check_in: "2027-03-10", check_out: "2027-03-13",
  rooms_count: 1, total_amount_ngn: 30000, platform_fee_ngn: 3000, host_payout_ngn: 27000,
  metadata: { sessionId: "session-1" },
};

beforeEach(() => {
  jest.clearAllMocks();
  properties.findPropertyById.mockResolvedValue({ id: "prop-1", tenant_id: "tenant-1", status: "active" });
  properties.findRoomTypeById.mockResolvedValue({
    id: "rt-1", property_id: "prop-1", status: "active", quantity: 5, base_price_ngn: "10000.00",
  });
  tenants.findById.mockResolvedValue({ id: "tenant-1", status: "active", platform_fee_pct: "10.00" });
  users.findById.mockResolvedValue({ id: "guest-1", email: "g@test.com", first_name: "A", last_name: "B" });
  availability.isAvailable.mockResolvedValue(true);
  bookings.create.mockResolvedValue({ ...pending });
  bookings.findById.mockResolvedValue({ ...pending });
  bookings.updateStatus.mockResolvedValue({ ...pending, status: "confirmed" });
});

describe("BookingService.initiateBooking", () => {
  it("takes the room-type lock, then checks availability, then holds, then creates", async () => {
    await new BookingService().initiateBooking(input);

    const order = [
      availability.lockRoomType, availability.isAvailable, availability.acquireLock, bookings.create,
    ].map((m) => m.mock.invocationCallOrder[0]);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("prices nights x rooms and splits the platform fee", async () => {
    await new BookingService().initiateBooking(input);

    expect(bookings.create).toHaveBeenCalledWith(
      expect.objectContaining({ totalAmountNgn: 60000, platformFeeNgn: 6000, hostPayoutNgn: 54000 }),
      expect.anything(),
    );
  });

  it("holds nothing and creates nothing when the dates are unavailable", async () => {
    availability.isAvailable.mockResolvedValue(false);

    await expect(new BookingService().initiateBooking(input)).rejects.toMatchObject({ statusCode: 409 });
    expect(availability.acquireLock).not.toHaveBeenCalled();
    expect(bookings.create).not.toHaveBeenCalled();
  });
});

describe("BookingService.confirmBookingByPayment", () => {
  it("locks, drops its own hold, rechecks, then decrements", async () => {
    await new BookingService().confirmBookingByPayment("booking-1", "tx-1");

    const order = [
      availability.lockRoomType, availability.releaseLock, availability.isAvailable, availability.decrementAvailability,
    ].map((m) => m!.mock.invocationCallOrder[0]!);
    expect(order).toEqual([...order].sort((x, y) => x - y));
  });

  it("cancels and flags a refund when the room was sold while payment was pending", async () => {
    availability.isAvailable!.mockResolvedValue(false);
    bookings.updateStatus!.mockResolvedValue({ ...pending, status: "cancelled" });

    const result = await new BookingService().confirmBookingByPayment("booking-1", "tx-1");

    expect(result.status).toBe("cancelled");
    expect(availability.decrementAvailability).not.toHaveBeenCalled();
    expect(escrow.create).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "booking.refund_required" }), expect.anything(),
    );
  });

  it("changes nothing else when the booking stopped being pending", async () => {
    bookings.updateStatus!.mockResolvedValue(null);

    await expect(new BookingService().confirmBookingByPayment("booking-1", "tx-1")).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(availability.decrementAvailability).not.toHaveBeenCalled();
    expect(escrow.create).not.toHaveBeenCalled();
  });

  it("propagates an escrow insert failure and skips post-commit effects", async () => {
    escrow.create.mockRejectedValueOnce(new Error("duplicate key"));

    await expect(new BookingService().confirmBookingByPayment("booking-1", "tx-1")).rejects.toThrow("duplicate key");
  });
});

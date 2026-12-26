import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { adminService } from "./admin.service";
import { userRepository } from "../auth/auth.repository";
import { bookingRepository } from "../booking/booking.repository";

jest.mock("../auth/auth.repository", () => ({
  userRepository: { findById: jest.fn(), updateUserType: jest.fn(), listByType: jest.fn(), countByType: jest.fn() },
}));
jest.mock("../booking/booking.repository", () => ({
  bookingRepository: { getRevenueTrendPlatformWide: jest.fn() },
}));
jest.mock("../tenant/tenant.repository", () => ({ tenantRepository: {} }));
jest.mock("../property/property.repository", () => ({ propertyRepository: {} }));
jest.mock("../payment/payment.repository", () => ({ paymentRepository: {} }));
jest.mock("../audit/audit.repository", () => ({ auditRepository: {} }));
jest.mock("../escrow/escrow.repository", () => ({ escrowRepository: {} }));
jest.mock("../seller-notification/seller.notification.repository", () => ({ sellerNotificationRepository: {} }));
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));
jest.mock("../../context/requestContext", () => ({ requestContext: { get: jest.fn() } }));
type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const users = userRepository as unknown as Mocked;
const bookings = bookingRepository as unknown as Mocked;

beforeEach(() => {jest.clearAllMocks()});

describe("adminService administrators", () => {
  it.each([
    { action: "promoteToAdministrator" as const, type: "platform:admin" },
    { action: "demoteAdministrator" as const, type: "guest" },
  ])("$action refuses a user who is already $type", async ({ action, type }) => {
    users.findById.mockResolvedValue({ id: "u-1", user_type: type });

    await expect(adminService[action]("u-1")).rejects.toMatchObject({ statusCode: 409 });
    expect(users.updateUserType).not.toHaveBeenCalled();
  });

  it("promotes a guest", async () => {
    users.findById.mockResolvedValue({ id: "u-1", user_type: "guest" });

    await adminService.promoteToAdministrator("u-1");

    expect(users.updateUserType).toHaveBeenCalledWith("u-1", "platform:admin");
  });
});

describe("adminService reads", () => {
  it("never returns secret columns in the guest list", async () => {
    users.listByType.mockResolvedValue([{ id: "u-1", password_hash: "x", pin_hash: "y" }]);
    users.countByType.mockResolvedValue(41);

    const result = await adminService.listGuests(1, 20);

    expect(result.totalPages).toBe(3);
    expect(Object.keys(result.guests[0]!)).not.toContain("password_hash");
    expect(Object.keys(result.guests[0]!)).not.toContain("pin_hash");
  });

  it.each([["7-days", 7], ["3-weeks", 21], ["3-months", 90], ["bogus", 7]] as const)(
    "maps the range %s to %d days",
    async (range, days) => {
      await adminService.getRevenueTrend(range);

      expect(bookings.getRevenueTrendPlatformWide).toHaveBeenCalledWith(days);
    },
  );
});

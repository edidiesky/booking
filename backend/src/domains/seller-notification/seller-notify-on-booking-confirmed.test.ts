import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { notifySellerOnBookingConfirmed } from "./seller-notify-on-booking-confirmed";
import { query } from "@booking/shared";
import { notificationRepository } from "../notification/notification.repository";
import { sellerNotificationRepository } from "./seller.notification.repository";
import { getDispatcher } from "../../infra/providers/notification.dispatcher";

jest.mock("@booking/shared", () => ({ query: jest.fn() }));
jest.mock("../../templates/seller-booking-confirmed.template", () => ({
  sellerBookingConfirmedTemplate: jest.fn(() => ({ subject: "s", html: "h" })),
}));
jest.mock("../notification/notification.repository", () => ({
  notificationRepository: { create: jest.fn(), markSent: jest.fn(), markFailed: jest.fn() },
}));
jest.mock("./seller.notification.repository", () => ({ sellerNotificationRepository: { create: jest.fn() } }));
jest.mock("../../infra/providers/notification.dispatcher", () => ({ getDispatcher: jest.fn() }));
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const db = query as unknown as jest.Mock<(...a: any[]) => any>;
const notifications = notificationRepository as unknown as Mocked;
const sellerRows = sellerNotificationRepository as unknown as Mocked;
const dispatcher = getDispatcher as unknown as jest.Mock<(...a: any[]) => any>;
const input = { bookingId: "b-1", bookingRef: "BK-1", tenantId: "t-1" } as never;

beforeEach(() => {
  {jest.clearAllMocks()};
  db.mockResolvedValue([{ id: "o-1", email: "o@test.com", first_name: "O" }]);
  notifications.create.mockResolvedValue({ id: "n-1" });
  dispatcher.mockReturnValue({ sendEmail: jest.fn(async () => undefined) });
});

describe("notifySellerOnBookingConfirmed", () => {
  it("records nothing when the tenant has no owner email", async () => {
    db.mockResolvedValue([]);

    await notifySellerOnBookingConfirmed(input);

    expect(sellerRows.create).not.toHaveBeenCalled();
  });

  it("marks the notification sent after the email goes out", async () => {
    await notifySellerOnBookingConfirmed(input);

    expect(notifications.markSent).toHaveBeenCalledWith("n-1");
  });

  it("marks it failed and rethrows when delivery fails", async () => {
    dispatcher.mockReturnValue({ sendEmail: jest.fn(async () => { throw new Error("smtp"); }) });

    await expect(notifySellerOnBookingConfirmed(input)).rejects.toThrow("smtp");
    expect(notifications.markFailed).toHaveBeenCalledWith("n-1", "smtp");
  });
});

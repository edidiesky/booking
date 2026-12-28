/**
 * Redelivery behaviour of WebhookService.
 */
import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { webhookService } from "./webhook.service";
import { paymentRepository } from "../payment/payment.repository";
import { paymentService } from "../payment/payment.service";
import { bookingService } from "../booking/booking.service";
import { AppError } from "../../utils/AppError";

jest.mock("@booking/shared", () => ({
  withTransaction: jest.fn(async (fn: (c: object) => Promise<unknown>) => fn({ query: jest.fn() })),
}));
jest.mock("../../config/redis", () => ({
  __esModule: true,
  default: { setnx: jest.fn(async () => 1), expire: jest.fn(), del: jest.fn() },
}));
jest.mock("../../strategies", () => ({
  paymentStrategies: {
    getAdapter: jest.fn(() => ({
      extractTransactionId: () => "tx-1",
      extractStatus: () => "success",
      extractAmount: () => 30000,
    })),
  },
}));
jest.mock("../payment/payment.repository", () => ({ paymentRepository: { findByTransactionId: jest.fn() } }));
jest.mock("../payment/payment.service", () => ({
  paymentService: { processWebhookSuccess: jest.fn(), processWebhookFailure: jest.fn() },
}));
jest.mock("../booking/booking.service", () => ({ bookingService: { confirmBookingByPayment: jest.fn() } }));
jest.mock("./webhook.repository", () => ({ webhookRepository: { logFailure: jest.fn() } }));
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
jest.mock("../../utils/metrics", () => ({ trackError: jest.fn() }));
jest.mock("../../utils/internalServices.client", () => ({
  isWorkflowDelegationEnabled: jest.fn(() => false),
  paymentOrchestrationClient: {},
}));

type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const payments = paymentRepository as unknown as Mocked;
const paymentSvc = paymentService as unknown as Mocked;
const bookingSvc = bookingService as unknown as Mocked;

const payment = { id: "pay-1", booking_id: "booking-1", tenant_id: "t-1", guest_user_id: "g-1" };
const deliver = () => webhookService.process("paystack" as never, {}, undefined, true);

beforeEach(() => jest.clearAllMocks());

describe("WebhookService.process", () => {
  it("retries a confirmation that failed after payment committed", async () => {
    payments.findByTransactionId
      .mockResolvedValueOnce({ ...payment, status: "pending" })
      .mockResolvedValueOnce({ ...payment, status: "success" });
    bookingSvc.confirmBookingByPayment.mockRejectedValueOnce(new Error("db down"));

    await expect(deliver()).rejects.toThrow("db down");
    await deliver();

    expect(paymentSvc.processWebhookSuccess).toHaveBeenCalledTimes(1);
    expect(bookingSvc.confirmBookingByPayment).toHaveBeenCalledTimes(2);
  });

  it("acknowledges a redelivery for a booking that has moved on", async () => {
    payments.findByTransactionId.mockResolvedValue({ ...payment, status: "success" });
    bookingSvc.confirmBookingByPayment.mockRejectedValueOnce(AppError.conflict("Booking is cancelled."));

    await expect(deliver()).resolves.toBeUndefined();
  });
});

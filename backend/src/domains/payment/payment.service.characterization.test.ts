/** Characterization tests for PaymentService.processWebhookSuccess. */
import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { paymentService } from "./payment.service";
import { paymentRepository } from "./payment.repository";
import { outboxRepository } from "../outbox/outbox.repository";

jest.mock("@booking/shared", () => ({ withTransaction: jest.fn() }));
jest.mock("uuid", () => ({ v4: jest.fn(() => "uuid-1") }));
jest.mock("./payment.repository", () => ({
  paymentRepository: { findByTransactionId: jest.fn(), updateStatus: jest.fn() },
}));
jest.mock("../booking/booking.repository", () => ({ bookingRepository: {} }));
jest.mock("../../strategies", () => ({ paymentStrategies: {} }));
jest.mock("../outbox/outbox.repository", () => ({ outboxRepository: { create: jest.fn() } }));
jest.mock("../audit/audit.repository", () => ({ auditRepository: {} }));
jest.mock("../audit/auditEvent.repository", () => ({ auditEventRepository: { record: jest.fn() } }));
jest.mock("../auth/auth.repository", () => ({ userRepository: { findById: jest.fn(async () => null) } }));
jest.mock("../idempotency/idempotency.repository", () => ({
  idempotencyRepository: {}, IdempotencyConflictError: class extends Error {},
}));
jest.mock("../../utils/requestCoalescer", () => ({ requestCoalescer: {} }));
jest.mock("../../utils/instrumentService", () => ({ instrumentService: (s: unknown) => s }));
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
jest.mock("../../context/requestContext", () => ({ requestContext: { get: jest.fn() } }));
jest.mock("../../utils/metrics", () => ({
  measurePaymentOp: jest.fn(), trackError: jest.fn(),
  paymentInitializedCounter: { inc: jest.fn() }, webhookProcessedCounter: { inc: jest.fn() },
}));
jest.mock("../../messaging/publisher", () => ({
  publishNotifyPaymentConfirmed: jest.fn(), publishNotifyPaymentFailed: jest.fn(),
}));
jest.mock("../../utils/internalServices.client", () => ({
  isWorkflowDelegationEnabled: jest.fn(() => false), paymentOrchestrationClient: {},
}));

type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const payments = paymentRepository as unknown as Mocked;
const outbox = outboxRepository as unknown as Mocked;

const data = (amount: number) => ({
  transactionId: "tx-1", amount, gateway: "paystack" as never, rawPayload: {}, metadata: {},
});

beforeEach(() => {
  {jest.clearAllMocks()};
  payments.findByTransactionId.mockResolvedValue({
    id: "pay-1", booking_id: "booking-1", tenant_id: "t-1", guest_user_id: "g-1", amount_ngn: "30000.00",
  });
});

describe("PaymentService.processWebhookSuccess", () => {
  it("marks the payment successful and writes payment.confirmed to the outbox", async () => {
    await paymentService.processWebhookSuccess(data(30000), {} as never);

    expect(payments.updateStatus).toHaveBeenCalledWith(expect.objectContaining({ status: "success" }), expect.anything());
    expect(outbox.create).toHaveBeenCalledWith("payment.confirmed", expect.anything(), expect.anything());
  });

  // The writes and the throw share the caller's transaction, so a real database
  // rolls the "failed" status back. A database test still has to prove that.
  it("CURRENT BUG: on underpayment, writes 'failed' and then throws inside the same transaction", async () => {
    await expect(paymentService.processWebhookSuccess(data(100), {} as never)).rejects.toThrow("Payment amount mismatch");

    expect(payments.updateStatus).toHaveBeenCalledWith(expect.objectContaining({ status: "failed" }), expect.anything());
  });
});

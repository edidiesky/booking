
import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import {
  escrowRepository,
  type EscrowRecord,
} from "./escrow.repository";
import type { EscrowStatus } from "../../types";
import type { PoolClient } from "pg";

jest.mock("@booking/shared", () => ({
  query: jest.fn(),
  queryOne: jest.fn(),
}));
jest.mock("../../messaging/publisher", () => ({
  publishEscrowReleased: jest.fn(),
  publishEscrowRefunded: jest.fn(),
}));
jest.mock("../../utils/metrics", () => ({
  escrowHeldGauge: { inc: jest.fn(), dec: jest.fn() },
}));
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

const { publishEscrowReleased, publishEscrowRefunded } = jest.requireMock(
  "../../messaging/publisher",
) as {
  publishEscrowReleased: jest.Mock;
  publishEscrowRefunded: jest.Mock;
};
const { escrowHeldGauge } = jest.requireMock("../../utils/metrics") as {
  escrowHeldGauge: { inc: jest.Mock; dec: jest.Mock };
};

function makeEscrow(overrides: Partial<EscrowRecord> = {}): EscrowRecord {
  return {
    id: "escrow-1",
    booking_id: "booking-1",
    tenant_id: "tenant-1",
    amount_ngn: 50000,
    platform_fee_ngn: 5000,
    host_payout_ngn: 45000,
    status: "held" as EscrowStatus,
    held_at: new Date(),
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  };
}

function makeClient(rows: object[] = []): PoolClient {
  return {
    query: jest.fn().mockResolvedValue({ rows } as never),
  } as unknown as PoolClient;
}

describe("escrowRepository – money paths", () => {
  beforeEach(() => {jest.clearAllMocks()});

  it("create holds escrow and increments gauge", async () => {
    const client = makeClient([makeEscrow()]);
    const result = await escrowRepository.create(
      {
        bookingId: "booking-1",
        tenantId: "tenant-1",
        amountNgn: 50000,
        platformFeeNgn: 5000,
        hostPayoutNgn: 45000,
      },
      client,
    );
    expect(result.id).toBe("escrow-1");
    expect(escrowHeldGauge.inc).toHaveBeenCalledWith(
      { tenant_id: "tenant-1" },
      45000,
    );
  });

  it("release transitions held → released", async () => {
    const client = makeClient([
      makeEscrow({ status: "released", released_at: new Date() }),
    ]);
    const result = await escrowRepository.release("booking-1", client);
    expect(result?.status).toBe("released");
    expect(publishEscrowReleased).toHaveBeenCalled();
    expect(escrowHeldGauge.dec).toHaveBeenCalled();
  });

  it("release returns null when nothing held", async () => {
    const client = makeClient([]);
    expect(await escrowRepository.release("booking-1", client)).toBeNull();
  });

  it.each([
    { kind: "full", amount: 50000, status: "refunded" as const },
    { kind: "partial", amount: 20000, status: "partially_refunded" as const },
  ])("initiateRefund $kind → $status", async ({ amount, status }) => {
    const client = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [makeEscrow()] } as never)
        .mockResolvedValueOnce({ rows: [makeEscrow({ status, refund_amount_ngn: amount })] } as never),
    } as unknown as PoolClient;
    const result = await escrowRepository.initiateRefund("booking-1", amount, client);
    expect(result?.status).toBe(status);
    expect(publishEscrowRefunded).toHaveBeenCalled();
  });

});
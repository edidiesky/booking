import { describe, it, expect, jest, beforeEach } from "@jest/globals";

jest.mock("@booking/shared", () => ({ queryOne: jest.fn() }));
jest.mock("../../utils/metrics", () => ({ trackError: jest.fn() }));
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn() },
}));

import { queryOne } from "@booking/shared";
import { trackError } from "../../utils/metrics";
import { invoiceRepository } from "./invoice.repository";

const mockQueryOne = queryOne as jest.MockedFunction<typeof queryOne>;
const mockTrackError = trackError as jest.MockedFunction<typeof trackError>;

describe("invoiceRepository", () => {
  beforeEach(() => {
    {jest.clearAllMocks()};
  });

  describe("reserveInvoiceNumber", () => {
    it.each([
      { name: "a guest invoice", type: "guest_invoice" as const, row: { nextval: "42" }, prefix: "INV", seq: "000042" },
      { name: "a host statement", type: "host_statement" as const, row: { nextval: "7" }, prefix: "PAY", seq: "000007" },
      { name: "a missing nextval", type: "guest_invoice" as const, row: null, prefix: "INV", seq: "000000" },
    ])("formats $name", async ({ type, row, prefix, seq }) => {
      mockQueryOne.mockResolvedValue(row as never);

      const result = await invoiceRepository.reserveInvoiceNumber(type);

      expect(result).toBe(`${prefix}-${new Date().getFullYear()}-${seq}`);
    });

    it("reads host statements from their own sequence", async () => {
      mockQueryOne.mockResolvedValue({ nextval: "7" } as never);

      await invoiceRepository.reserveInvoiceNumber("host_statement");

      expect(mockQueryOne).toHaveBeenCalledWith(expect.stringContaining("host_statement_seq"));
    });

  });

  describe("insert", () => {
    it("relies on ON CONFLICT (booking_id, type) to make re-generation idempotent", async () => {
      mockQueryOne.mockResolvedValue({
        id: "inv-1",
        pdf_url: "https://x/new.pdf",
      } as never);

      await invoiceRepository.insert({
        invoiceNumber: "INV-2026-000001",
        type: "guest_invoice",
        bookingId: "b-1",
        tenantId: "t-1",
        amountNgn: 50000,
        pdfUrl: "https://x/new.pdf",
      });

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining(
          "ON CONFLICT (booking_id, type) DO UPDATE SET pdf_url",
        ),
        expect.any(Array),
      );
    });

    it("tracks the failure and rethrows on insert error", async () => {
      mockQueryOne.mockRejectedValue(new Error("unique violation"));

      await expect(
        invoiceRepository.insert({
          invoiceNumber: "X",
          type: "guest_invoice",
          bookingId: "b-1",
          tenantId: "t-1",
          amountNgn: 50000,
          pdfUrl: "x",
        }),
      ).rejects.toThrow("unique violation");

      expect(mockTrackError).toHaveBeenCalledWith(
        "invoice_create_failed",
        "invoice_repository",
        "high",
      );
    });
  });
});

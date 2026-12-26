import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { propertyImportService } from "./propertyImport.service";
import { importBatchRepository } from "@booking/shared";
import { getRabbitMQChannel } from "../../messaging/connection";

jest.mock("cloudinary", () => ({ v2: { utils: { api_sign_request: jest.fn() } } }));
jest.mock("nanoid", () => ({ nanoid: jest.fn() }));
jest.mock("@booking/shared", () => ({
  PROPERTY_IMPORT_QUEUE: { exchange: "x", routingKey: "k" },
  importBatchRepository: { create: jest.fn(), fail: jest.fn(), findForTenant: jest.fn() },
  importFolderForTenant: jest.fn(),
  isImportFileForTenant: jest.fn((id: string, tenant: string) => id.startsWith(`${tenant}/`)),
  logger: { error: jest.fn() },
}));
jest.mock("../../messaging/connection", () => ({ getRabbitMQChannel: jest.fn() }));
type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const batches = importBatchRepository as unknown as Mocked;
const channel = getRabbitMQChannel as unknown as jest.Mock<(...a: any[]) => any>;
const input = { tenantId: "t-1", userId: "u-1", filePublicId: "t-1/file.csv" };

beforeEach(() => {
  {jest.clearAllMocks()};
  batches.create.mockResolvedValue({ id: "b-1", status: "queued" });
  channel.mockReturnValue({ assertExchange: jest.fn(), publish: jest.fn() });
});

describe("propertyImportService", () => {
  it("rejects a file outside the tenant's folder", async () => {
    await expect(propertyImportService.startImport({ ...input, filePublicId: "t-2/file.csv" }))
      .rejects.toMatchObject({ statusCode: 400 });
    expect(batches.create).not.toHaveBeenCalled();
  });

  it("maps a duplicate-file unique violation to 409", async () => {
    batches.create.mockRejectedValueOnce({ code: "23505" });

    await expect(propertyImportService.startImport(input)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("fails the batch when the publish cannot start", async () => {
    channel.mockReturnValue({ assertExchange: jest.fn(async () => { throw new Error("broker down"); }) });

    await expect(propertyImportService.startImport(input)).rejects.toMatchObject({ statusCode: 503 });
    expect(batches.fail).toHaveBeenCalledWith("b-1", expect.anything());
  });

  it("does not return another tenant's batch", async () => {
    batches.findForTenant.mockResolvedValue(null);

    await expect(propertyImportService.getImport("t-1", "b-9")).rejects.toMatchObject({ statusCode: 404 });
    expect(batches.findForTenant).toHaveBeenCalledWith("b-9", "t-1");
  });
});

import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { auditService } from "./audit.service";
import { auditRepository } from "./audit.repository";

jest.mock("./audit.repository", () => ({
  auditRepository: { listByTenant: jest.fn(), listByUser: jest.fn() },
}));
type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const repo = auditRepository as unknown as Mocked;

beforeEach(() => {jest.clearAllMocks()});

describe("auditService", () => {
  it("splits the actions filter and keeps the tenant scope", async () => {
    await auditService.listTenantAuditLogs("tenant-1", { page: 2, limit: 10, actions: "login,logout" });

    expect(repo.listByTenant).toHaveBeenCalledWith(
      "tenant-1", 2, 10, expect.objectContaining({ actions: ["login", "logout"] }),
    );
  });

  it("lists only the requesting user's entries", async () => {
    await auditService.listMyAuditLogs("user-1", 1, 20);

    expect(repo.listByUser).toHaveBeenCalledWith("user-1", 1, 20);
  });
});

import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { userPermissionRepository } from "./user-permission.repository";
import { query } from "@booking/shared";

jest.mock("@booking/shared", () => ({ query: jest.fn(async () => []), queryOne: jest.fn() }));
jest.mock("../../utils/metrics", () => ({ trackError: jest.fn() }));
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
jest.mock("../../context/requestContext", () => ({ requestContext: { get: jest.fn() } }));
const db = query as unknown as jest.Mock<(...a: any[]) => any>;

beforeEach(() => {jest.clearAllMocks()});

describe("userPermissionRepository", () => {
  it("revokes exactly one user, tenant and permission", async () => {
    await userPermissionRepository.revoke("u-1", "t-1", "p-1");

    expect(db).toHaveBeenCalledWith(expect.stringContaining("DELETE FROM user_permissions"), ["u-1", "t-1", "p-1"]);
  });

  it("matches a null tenant for platform-wide permissions", async () => {
    await userPermissionRepository.getPermissionIdsByUser("u-1", null);

    expect(db).toHaveBeenCalledWith(expect.stringContaining("IS NOT DISTINCT FROM"), ["u-1", null]);
  });
});

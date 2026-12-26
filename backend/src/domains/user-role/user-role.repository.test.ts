import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { userRoleRepository } from "./user-role.repository";
import { query } from "@booking/shared";

jest.mock("@booking/shared", () => ({ query: jest.fn(), queryOne: jest.fn() }));
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
jest.mock("../../context/requestContext", () => ({ requestContext: { get: jest.fn() } }));
const db = query as unknown as jest.Mock<(...a: any[]) => any>;

beforeEach(() => {jest.clearAllMocks()});

describe("userRoleRepository", () => {
  it("returns only active role ids, null-safe on tenant", async () => {
    db.mockResolvedValue([{ role_id: "r-1" }]);

    const ids = await userRoleRepository.getRoleIdsByUserId("u-1", null);

    expect(ids).toEqual(["r-1"]);
    expect(db).toHaveBeenCalledWith(expect.stringContaining("is_active = true"), ["u-1", null]);
  });

  it("assigns through the database function when a client is given", async () => {
    const client = { query: jest.fn<(...args: any[]) => any>().mockResolvedValue({ rows: [{ id: "ur-1" }] }) };

    await userRoleRepository.assign({ userId: "u-1", tenantId: "t-1", roleId: "r-1", assignedBy: "a-1" }, client as never);

    expect(client.query).toHaveBeenCalledWith(expect.stringContaining("app.assign_user_role"), expect.anything());
  });
});

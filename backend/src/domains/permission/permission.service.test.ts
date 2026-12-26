import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { permissionService } from "./permission.service";
import { permissionRepository } from "./permission.repository";
import { rolePermissionRepository } from "../role/role-permission.repository";
import { roleRepository } from "../role/role.repository";
import { permissionResolver } from "./permission.resolver";
import { auditRepository } from "../audit/audit.repository";

jest.mock("./permission.repository", () => ({
  permissionRepository: { findAll: jest.fn(), findById: jest.fn(), findByIds: jest.fn() },
}));
jest.mock("../role/role-permission.repository", () => ({
  rolePermissionRepository: { findByRoleId: jest.fn(), add: jest.fn(), remove: jest.fn(), exists: jest.fn() },
}));
jest.mock("../role/role.repository", () => ({
  roleRepository: { findById: jest.fn() },
}));
jest.mock("./permission.resolver", () => ({
  permissionResolver: { invalidateAllInTenant: jest.fn() },
}));
jest.mock("../audit/audit.repository", () => ({
  auditRepository: { log: jest.fn() },
}));
jest.mock("../audit/auditEvent.repository", () => ({
  auditEventRepository: { record: jest.fn() },
}));
jest.mock("@booking/shared", () => ({ withTransaction: jest.fn(async (fn: (c: object) => Promise<unknown>) => fn({})) }));
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));
jest.mock("../../context/requestContext", () => ({ requestContext: { get: jest.fn() } }));
type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const roles = roleRepository as unknown as Mocked;
const perms = permissionRepository as unknown as Mocked;
const links = rolePermissionRepository as unknown as Mocked;
const resolver = permissionResolver as unknown as Mocked;
const audit = auditRepository as unknown as Mocked;

const ROLE = "11111111-1111-4111-8111-111111111111";
const PERM = "22222222-2222-4222-8222-222222222222";
const body = { roleId: ROLE, permissionId: PERM };

beforeEach(() => {
  jest.clearAllMocks();
  roles.findById.mockResolvedValue({ id: ROLE, tenant_id: "t-1", is_system: false });
  perms.findById.mockResolvedValue({ id: PERM, resource: "booking", action: "read" });
  links.exists.mockResolvedValue(false);
  links.findByRoleId.mockResolvedValue([]);
});

describe("permissionService.addPermissionToRole", () => {
  it("adds the permission, drops cached permissions and audits", async () => {
    await permissionService.addPermissionToRole(body, "admin-1", "t-1");

    expect(links.add).toHaveBeenCalledWith(ROLE, PERM);
    expect(resolver.invalidateAllInTenant).toHaveBeenCalledWith("t-1");
    expect(audit.log).toHaveBeenCalled();
  });

  it.each([
    { name: "the role is a system role", role: { is_system: true }, already: false, status: 403 },
    { name: "the permission is already assigned", role: { is_system: false }, already: true, status: 409 },
  ])("refuses when $name", async ({ role, already, status }) => {
    roles.findById.mockResolvedValue({ id: ROLE, tenant_id: "t-1", ...role });
    links.exists.mockResolvedValue(already);

    await expect(permissionService.addPermissionToRole(body, "admin-1", "t-1")).rejects.toMatchObject({
      statusCode: status,
    });
    expect(links.add).not.toHaveBeenCalled();
  });

  it("rejects ids that are not UUIDs", async () => {
    await expect(
      permissionService.addPermissionToRole({ roleId: "x", permissionId: PERM }, "admin-1"),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("permissionService reads and removal", () => {
  it("returns an empty list without querying permissions", async () => {
    await expect(permissionService.getByRole(ROLE)).resolves.toEqual([]);
    expect(perms.findByIds).not.toHaveBeenCalled();
  });

  it("never removes from a system role", async () => {
    roles.findById.mockResolvedValue({ id: ROLE, is_system: true });

    await expect(permissionService.removePermissionFromRole(body, "admin-1")).rejects.toMatchObject({
      statusCode: 403,
    });
    expect(links.remove).not.toHaveBeenCalled();
  });
});

import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { roleService } from "./role.service";
import { roleRepository } from "./role.repository";
import { rolePermissionRepository } from "./role-permission.repository";
import { permissionRepository } from "../permission/permission.repository";
import { userRoleRepository } from "../user-role/user-role.repository";
import { userPermissionRepository } from "../user-permission/user-permission.repository";
import { userRepository } from "../auth/auth.repository";
import { permissionResolver } from "../permission/permission.resolver";

jest.mock("./role.repository", () => ({
  roleRepository: { findById: jest.fn(), findBySlug: jest.fn(), create: jest.fn() },
}));
jest.mock("./role-permission.repository", () => ({
  rolePermissionRepository: { findByRoleId: jest.fn(), add: jest.fn(), remove: jest.fn() },
}));
jest.mock("../permission/permission.repository", () => ({
  permissionRepository: { findAll: jest.fn(), findById: jest.fn(), findByIds: jest.fn() },
}));
jest.mock("../user-role/user-role.repository", () => ({
  userRoleRepository: { findActiveByRole: jest.fn(), assign: jest.fn(), deactivate: jest.fn(), findByUserAndTenant: jest.fn() },
}));
jest.mock("../user-permission/user-permission.repository", () => ({
  userPermissionRepository: { upsert: jest.fn(), revoke: jest.fn(), findByUserAndTenant: jest.fn() },
}));
jest.mock("../auth/auth.repository", () => ({
  userRepository: { findById: jest.fn() },
}));
jest.mock("../permission/permission.resolver", () => ({
  permissionResolver: { invalidate: jest.fn(), resolve: jest.fn() },
}));
jest.mock("../audit/audit.repository", () => ({
  auditRepository: { log: jest.fn() },
}));
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));
jest.mock("../../context/requestContext", () => ({ requestContext: { get: jest.fn() } }));
type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const roles = roleRepository as unknown as Mocked;
const links = rolePermissionRepository as unknown as Mocked;
const perms = permissionRepository as unknown as Mocked;
const userRoles = userRoleRepository as unknown as Mocked;
const overrides = userPermissionRepository as unknown as Mocked;
const users = userRepository as unknown as Mocked;
const resolver = permissionResolver as unknown as Mocked;

const USER = "33333333-3333-4333-8333-333333333333";
const PERM = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  jest.clearAllMocks();
  users.findById.mockResolvedValue({ id: USER, tenant_id: "t-1" });
  roles.findById.mockResolvedValue({ id: "r-1", tenant_id: "t-1" });
  roles.findBySlug.mockResolvedValue({ id: "r-1", tenant_id: "t-1" });
  perms.findAll.mockResolvedValue([]);
  perms.findById.mockResolvedValue({ id: PERM });
  perms.findByIds.mockResolvedValue([{ id: PERM, resource: "booking" }]);
  links.findByRoleId.mockResolvedValue([]);
  userRoles.findActiveByRole.mockResolvedValue([]);
  overrides.upsert.mockResolvedValue({ id: "o-1" });
});

describe("roleService tenant boundaries", () => {
  const outsider = { id: USER, tenant_id: "t-2" };

  it.each([
    {
      name: "assignRole",
      run: () => roleService.assignRole({
        userId: USER, tenantId: "t-1", assignedById: "a-1", body: { userId: USER, roleSlug: "host:staff" },
      }),
    },
    { name: "revokeRole", run: () => roleService.revokeRole({ userId: USER, tenantId: "t-1", requestingUserId: "a-1" }) },
    {
      name: "grantUserPermission",
      run: () => roleService.grantUserPermission({
        tenantId: "t-1", assignedById: "a-1", body: { userId: USER, permissionId: PERM, granted: true },
      }),
    },
  ])("$name refuses a user from another tenant", async ({ run }) => {
    users.findById.mockResolvedValue(outsider);

    await expect(run()).rejects.toMatchObject({ statusCode: 403 });
    expect(resolver.invalidate).not.toHaveBeenCalled();
  });

  it("hides another tenant's role", async () => {
    roles.findById.mockResolvedValue({ id: "r-9", tenant_id: "t-2" });

    await expect(roleService.getRoleDetail("r-9", "t-1")).rejects.toMatchObject({ statusCode: 403 });
  });

  it("stops you revoking your own role", async () => {
    await expect(
      roleService.revokeRole({ userId: "a-1", tenantId: "t-1", requestingUserId: "a-1" }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(userRoles.deactivate).not.toHaveBeenCalled();
  });
});

describe("roleService.updateRolePermissions", () => {
  it("adds and removes only the difference, then invalidates holders", async () => {
    links.findByRoleId.mockResolvedValue([{ permission_id: "old" }]);
    userRoles.findActiveByRole.mockResolvedValue([{ user_id: "u-9" }]);

    await roleService.updateRolePermissions("r-1", "t-1", "a-1", { permissionIds: [PERM] });

    expect(links.add).toHaveBeenCalledWith("r-1", PERM);
    expect(links.remove).toHaveBeenCalledWith("r-1", "old");
    expect(resolver.invalidate).toHaveBeenCalledWith("u-9", "t-1");
  });

  it.each([
    { name: "a shared system role", role: { tenant_id: null, is_system: true } },
    { name: "another tenant's role", role: { tenant_id: "t-2", is_system: false } },
  ])("refuses to change $name", async ({ role }) => {
    roles.findById.mockResolvedValue({ id: "r-9", ...role });

    await expect(
      roleService.updateRolePermissions("r-9", "t-1", "a-1", { permissionIds: [PERM] }),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(links.add).not.toHaveBeenCalled();
    expect(links.remove).not.toHaveBeenCalled();
  });
});

describe("roleService.createCustomRole", () => {
  it("creates a non-system role owned by the tenant, with a slug", async () => {
    roles.create.mockResolvedValue({ id: "r-1" });

    await roleService.createCustomRole("t-1", "a-1", { name: "Front Desk!", permissionIds: [PERM] });

    expect(roles.create).toHaveBeenCalledWith(
      expect.objectContaining({ slug: "front-desk", is_system: false, tenant_id: "t-1" }),
    );
  });

  it("rejects unknown permission ids before creating anything", async () => {
    perms.findByIds.mockResolvedValue([]);

    await expect(
      roleService.createCustomRole("t-1", "a-1", { name: "Desk", permissionIds: [PERM] }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(roles.create).not.toHaveBeenCalled();
  });
});

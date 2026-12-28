import { describe, it, expect } from "@jest/globals";
import { randomUUID } from "crypto";
import { asApp, asOwner, seedBookingFor } from "../../test-support/helpers/rls";

describe("database protection for role permissions", () => {
  it("KNOWN GAP: only roleService protects system roles; the database itself does not", async () => {
    const { tenantId } = await seedBookingFor();
    const roleId = randomUUID();
    const permissionId = randomUUID();
    await asOwner(async (c) => {
      await c.query(`INSERT INTO roles (id, name, slug, description, is_system) VALUES ($1, 'S', $2, 'd', true)`, [
        roleId, `sys-${roleId}`,
      ]);
      await c.query(`INSERT INTO permissions (id, resource, action) VALUES ($1, $2, 'read')`, [
        permissionId, `r-${permissionId}`,
      ]);
    });

    const inserted = await asApp({ tenantId }, async (c) =>
      (await c.query(`INSERT INTO role_permissions (role_id, permission_id) VALUES ($1, $2)`, [roleId, permissionId]))
        .rowCount);

    expect(inserted).toBe(1);
  });
});

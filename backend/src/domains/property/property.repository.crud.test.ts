import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { makeProperty, PROPERTY_ID, TENANT_ID } from "../../__tests__/setup/fixtures";

jest.mock("@booking/shared", () => ({ query: jest.fn(), queryOne: jest.fn() }));

import { query, queryOne } from "@booking/shared";
import { propertyRepository } from "./property.repository";

const mockQuery    = query    as jest.MockedFunction<typeof query>;
const mockQueryOne = queryOne as jest.MockedFunction<typeof queryOne>;

describe("propertyRepository CRUD", () => {
  beforeEach(() => {{jest.clearAllMocks()}});

  describe("findPropertyById", () => {
    it.each([
      { name: "scopes to the tenant when one is given", tenant: TENANT_ID, params: [PROPERTY_ID, TENANT_ID], scoped: true },
      { name: "omits the tenant filter without one", tenant: undefined, params: [PROPERTY_ID], scoped: false },
    ])("$name", async ({ tenant, params, scoped }) => {
      mockQueryOne.mockResolvedValue(makeProperty() as never);

      await propertyRepository.findPropertyById(PROPERTY_ID, tenant);

      const [sql, actual] = mockQueryOne.mock.calls[0] as unknown as [string, unknown[]];
      expect(actual).toEqual(params);
      expect(sql.includes("AND tenant_id")).toBe(scoped);
    });

    it("returns null when nothing matches", async () => {
      mockQueryOne.mockResolvedValue(null);

      const result = await propertyRepository.findPropertyById("missing-id", TENANT_ID);

      expect(result).toBeNull();
    });
  });

  describe("updateProperty", () => {
    it("builds SET clauses only for provided fields", async () => {
      mockQueryOne.mockResolvedValue(makeProperty({ name: "New Name" }) as never);

      await propertyRepository.updateProperty(PROPERTY_ID, TENANT_ID, { name: "New Name" });

      const [sql, params] = mockQueryOne.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain("name = $1");
      expect(sql).not.toContain("status = $");
      expect(params).toContain("New Name");
    });

    it("returns null when the property doesn't belong to the tenant", async () => {
      mockQueryOne.mockResolvedValue(null);

      const result = await propertyRepository.updateProperty(PROPERTY_ID, "wrong-tenant", { name: "X" });

      expect(result).toBeNull();
    });
  });

  describe("deleteProperty", () => {
    it("scopes the delete to id and tenantId together", async () => {
      mockQuery.mockResolvedValue([] as never);

      await propertyRepository.deleteProperty(PROPERTY_ID, TENANT_ID);

      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("DELETE FROM properties"),
        [PROPERTY_ID, TENANT_ID],
      );
    });
  });
});
import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { audienceResolver } from "./audience.resolver";
import { query } from "@booking/shared";

jest.mock("@booking/shared", () => ({ query: jest.fn() }));
const db = query as unknown as jest.Mock<(...a: any[]) => any>;

beforeEach(() => {
  {jest.clearAllMocks()};
  db.mockResolvedValue([]);
});

describe("audienceResolver", () => {
  it("parameterises condition values and appends the tenant scope last", async () => {
    await audienceResolver.resolve(
      { conditions: [{ field: "status", operator: "eq", value: "active'; DROP TABLE users;--" }] } as never,
      "tenant-1",
    );

    const [sql, params] = db.mock.calls[0]!;
    expect(sql).not.toContain("DROP TABLE");
    expect(sql).toContain("u.tenant_id = $2");
    expect(params).toEqual(["active'; DROP TABLE users;--", "tenant-1"]);
  });

  it("applies the limit as a parameter", async () => {
    await audienceResolver.resolve({ conditions: [] } as never, "tenant-1", 5);

    expect(db.mock.calls[0]![1]).toEqual(["tenant-1", 5]);
  });
});

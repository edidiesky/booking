import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { propertySearchController } from "./propertysearch.controller";
import { propertySearchRepository } from "./propertysearch.repository";

jest.mock("express-async-handler", () => ({
  __esModule: true,
  default: (fn: any) => (req: any, res: any, next: any) => Promise.resolve(fn(req, res, next)).catch(next),
}));
jest.mock("./propertysearch.repository", () => ({ propertySearchRepository: { search: jest.fn() } }));
type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const response = () => {
  const res: any = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  return res;
};
const repo = propertySearchRepository as unknown as Mocked;

beforeEach(() => {
  jest.clearAllMocks();
  repo.search.mockResolvedValue({ hits: [], total: 0 });
});

describe("property search controller", () => {
  it("converts query strings to typed filters", async () => {
    await propertySearchController.searchProperties(
      { query: { minPrice: "100", amenities: "wifi,pool", page: "2" }, headers: {} } as never,
      response(), jest.fn(),
    );

    expect(repo.search).toHaveBeenCalledWith(
      expect.objectContaining({ minPrice: 100, amenities: ["wifi", "pool"], page: 2 }),
    );
  });

  it("prefers the tenantId query parameter over the header", async () => {
    await propertySearchController.searchProperties(
      { query: { tenantId: "from-query" }, headers: { "x-tenant-id": "from-header" } } as never,
      response(), jest.fn(),
    );

    expect(repo.search).toHaveBeenCalledWith(expect.objectContaining({ tenantId: "from-query" }));
  });
});

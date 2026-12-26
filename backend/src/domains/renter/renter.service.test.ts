import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { renterService } from "./renter.service";
import { renterRepository } from "./renter.repository";
import { query } from "@booking/shared";

jest.mock("./renter.repository", () => ({ renterRepository: { findByIdForOwner: jest.fn(), listByOwner: jest.fn() } }));
jest.mock("@booking/shared", () => ({ query: jest.fn(async () => []), AppError: { notFound: (message: string) => Object.assign(new Error(message), { statusCode: 404 }) } }));
type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const repo = renterRepository as unknown as Mocked;
const db = query as unknown as jest.Mock;

beforeEach(() => {jest.clearAllMocks()});

describe("renterService", () => {
  it("counts renters with a phone and an emergency contact", async () => {
    repo.listByOwner.mockResolvedValue([{ phone: "1", emergency_contact_name: "A" }, { phone: null }]);

    const { stats } = await renterService.listRenters("t-1");

    expect(stats).toEqual({ total: 2, withPhone: 1, withEmergency: 1 });
  });

  it("looks a renter up only within the caller's tenant", async () => {
    repo.findByIdForOwner.mockResolvedValue(null);

    await expect(renterService.getRenterDetail("r-1", "tenant-1")).rejects.toMatchObject({ statusCode: 404 });
    expect(repo.findByIdForOwner).toHaveBeenCalledWith("r-1", "tenant-1");
    expect(db).not.toHaveBeenCalled();
  });

  it("scopes the occupancy lookup to the same tenant", async () => {
    repo.findByIdForOwner.mockResolvedValue({ id: "r-1", owner_id: "tenant-1" });

    await renterService.getRenterDetail("r-1", "tenant-1");

    expect(db).toHaveBeenCalledWith(expect.stringContaining("b.tenant_id = $2"), ["r-1", "tenant-1"]);
  });
});

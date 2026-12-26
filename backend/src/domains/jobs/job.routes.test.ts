import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import "./job.routes";
import { jobRepository } from "@booking/shared";

jest.mock("express", () => {
  const routes: Record<string, unknown[]> = {};
  return { Router: () => ({ get: (path: string, ...h: unknown[]) => { routes[path] = h; } }), routes };
});
jest.mock("express-async-handler", () => ({
  __esModule: true,
  default: (fn: any) => (req: any, res: any, next: any) => Promise.resolve(fn(req, res, next)).catch(next),
}));
jest.mock("@booking/shared", () => ({ jobRepository: { getState: jest.fn(), subscribe: jest.fn() } }));
jest.mock("../../middleware/auth.middleware", () => ({ authenticate: jest.fn() }));

const { routes } = jest.requireMock("express") as { routes: Record<string, any[]> };
const { authenticate } = jest.requireMock("../../middleware/auth.middleware") as { authenticate: unknown };
const jobs = jobRepository as unknown as Record<string, jest.Mock<(...a: any[]) => any>>;

beforeEach(() => {jest.clearAllMocks()});

describe("job routes", () => {
  it("requires authentication on both routes", () => {
    expect(routes["/:jobType/:jobId"]![0]).toBe(authenticate);
    expect(routes["/:jobType/:jobId/stream"]![0]).toBe(authenticate);
  });

  it("answers 404 for an unknown or expired job", async () => {
    jobs.getState.mockResolvedValue(null);
    const next = jest.fn();

    await routes["/:jobType/:jobId"]![1]({ params: { jobType: "export", jobId: "j-1" } }, {}, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 404 }));
  });
});

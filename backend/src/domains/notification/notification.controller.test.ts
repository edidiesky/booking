import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { GetMyNotificationsHandler, GetTenantNotificationsHandler } from "./notification.controller";
import { notificationRepository } from "./notification.repository";

jest.mock("express-async-handler", () => ({
  __esModule: true,
  default: (fn: any) => (req: any, res: any, next: any) => Promise.resolve(fn(req, res, next)).catch(next),
}));
jest.mock("./notification.repository", () => ({
  notificationRepository: { listByTenant: jest.fn(), listByUser: jest.fn() },
}));
type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const response = () => {
  const res: any = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  return res;
};
const repo = notificationRepository as unknown as Mocked;

beforeEach(() => {jest.clearAllMocks()});

describe("notification controller", () => {
  it("rejects a tenant listing without tenant context", async () => {
    const next = jest.fn();

    await GetTenantNotificationsHandler({ query: {} } as never, response(), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400 }));
    expect(repo.listByTenant).not.toHaveBeenCalled();
  });

  it("lists the signed-in user's notifications with default paging", async () => {
    await GetMyNotificationsHandler({ query: {}, user: { userId: "u-1" } } as never, response(), jest.fn());

    expect(repo.listByUser).toHaveBeenCalledWith("u-1", 1, 50);
  });
});

import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { userNotificationController } from "./user-notification.controller";
import { userNotificationRepository } from "./user-notification.repository";

jest.mock("express-async-handler", () => ({
  __esModule: true,
  default: (fn: any) => (req: any, res: any, next: any) => Promise.resolve(fn(req, res, next)).catch(next),
}));
jest.mock("./user-notification.repository", () => ({
  userNotificationRepository: { markRead: jest.fn() },
}));
type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const response = () => {
  const res: any = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  return res;
};
const repo = userNotificationRepository as unknown as Mocked;

beforeEach(() => jest.clearAllMocks());

describe("user notification controller", () => {
  it("scopes mark-as-read to the signed-in user", async () => {
    await userNotificationController.markUserNotificationRead(
      { params: { id: "n-1" }, user: { userId: "u-1" } } as never, response(), jest.fn(),
    );

    expect(repo.markRead).toHaveBeenCalledWith("n-1", "u-1");
  });

  it("rejects an anonymous caller", async () => {
    const next = jest.fn();

    await userNotificationController.markUserNotificationRead({ params: { id: "n-1" } } as never, response(), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));
  });
});

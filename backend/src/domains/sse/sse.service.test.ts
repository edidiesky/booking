import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { sseManager } from "./sse.service";
import redisClient from "../../config/redis";

jest.mock("../../config/redis", () => {
  const handlers: Record<string, (...a: any[]) => void> = {};
  return {
    __esModule: true,
    handlers,
    default: {
      publish: jest.fn(),
      duplicate: () => ({
        on: (e: string, h: (...a: any[]) => void) => { handlers[e] = h; },
        subscribe: async () => undefined,
      }),
    },
  };
});
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
jest.mock("../../context/requestContext", () => ({ requestContext: { get: jest.fn() } }));
const { handlers } = jest.requireMock("../../config/redis") as { handlers: Record<string, (...a: any[]) => void> };
const redis = redisClient as unknown as Record<string, jest.Mock<(...a: any[]) => any>>;

beforeEach(() => {jest.clearAllMocks()});

describe("SSEManager", () => {
  it("delivers a published event only to the addressed user", () => {
    const mine = { write: jest.fn() };
    const other = { write: jest.fn() };
    sseManager.addConnection("u-1", mine as never);
    sseManager.addConnection("u-2", other as never);

    handlers["message"]!("sse:events", JSON.stringify({ userId: "u-1", event: { type: "t", payload: 1 } }));

    expect(mine.write).toHaveBeenCalledWith("event: t\ndata: 1\n\n");
    expect(other.write).not.toHaveBeenCalled();
  });

  it("swallows a publish failure so the caller's request still succeeds", async () => {
    redis.publish.mockRejectedValueOnce(new Error("redis down"));

    await sseManager.pushToUser("u-1", { type: "t", payload: 1 });

    expect(redis.publish).toHaveBeenCalled();
  });
});

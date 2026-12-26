import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { conversationService } from "./conversation.service";
import { conversationRepository } from "./conversation.repository";

jest.mock("@booking/shared", () => ({
  withTransaction: jest.fn(async (fn: (c: object) => Promise<unknown>) => fn({ tx: true })),
}));
jest.mock("./conversation.repository", () => ({
  conversationRepository: { findOrCreate: jest.fn(), listForHost: jest.fn(), listForGuest: jest.fn() },
}));
type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const repo = conversationRepository as unknown as Mocked;

beforeEach(() => {jest.clearAllMocks()});

describe("conversationService", () => {
  it("finds or creates inside the transaction", async () => {
    const params = { tenantId: "t-1", hostUserId: "h-1", guestUserId: "g-1" };

    await conversationService.startConversation(params);

    expect(repo.findOrCreate).toHaveBeenCalledWith(params, expect.objectContaining({ tx: true }));
  });

  it("lists by the caller's own role", async () => {
    await conversationService.listForGuest("g-1", 1, 20);

    expect(repo.listForGuest).toHaveBeenCalledWith("g-1", 1, 20);
    expect(repo.listForHost).not.toHaveBeenCalled();
  });
});

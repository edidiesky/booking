
import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { expectAppError } from "../../__tests__/helpers/expectAppError";
import { messageService } from "./message.service";
import { messageRepository } from "./message.repository";
import { conversationRepository } from "../conversation/conversation.repository";

jest.mock("@booking/shared", () => ({
  withTransaction: jest.fn(async (fn: (c: object) => Promise<unknown>) => fn({})),
}));
jest.mock("./message.repository");
jest.mock("../conversation/conversation.repository");
jest.mock("../../realtime/socketServer", () => ({
  getIO: jest.fn(() => ({
    to: jest.fn().mockReturnValue({ emit: jest.fn() }),
  })),
}));
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

const mockedMsgRepo = messageRepository as jest.Mocked<typeof messageRepository>;
const mockedConvRepo = conversationRepository as jest.Mocked<
  typeof conversationRepository
>;

const CONV_ID = "conv-1";
const GUEST_ID = "guest-1";
const HOST_ID = "host-1";
const OTHER_ID = "other-1";

describe("MessageService", () => {
  beforeEach(() => {
    {jest.clearAllMocks()};
    mockedConvRepo.findById.mockResolvedValue({
      id: CONV_ID,
      tenant_id: "tenant-1",
      host_user_id: HOST_ID,
      guest_user_id: GUEST_ID,
    } as never);
    mockedConvRepo.assertParticipant.mockReturnValue(true);
  });

  describe("listMessages", () => {
    it("returns messages for a participant", async () => {
      mockedConvRepo.assertParticipant.mockReturnValue(true);
      mockedMsgRepo.listByConversation.mockResolvedValue({
        items: [],
        total: 0,
      } as never);
      const result = await messageService.listMessages(CONV_ID, GUEST_ID, 1, 20);
      expect(mockedConvRepo.assertParticipant).toHaveBeenCalledWith(
        expect.objectContaining({ id: CONV_ID }),
        GUEST_ID,
      );
      expect(result).toEqual({ items: [], total: 0 });
    });

    it("rejects non-participant", async () => {
      mockedConvRepo.assertParticipant.mockReturnValue(false);
      await expectAppError(
        messageService.listMessages(CONV_ID, OTHER_ID, 1, 20),
        404,
      );
    });
  });

  describe("sendMessage", () => {
    it("creates message and fans out to other participant", async () => {
      mockedConvRepo.assertParticipant.mockReturnValue(true);
      mockedConvRepo.findById.mockResolvedValue({
        id: CONV_ID,
        host_user_id: HOST_ID,
        guest_user_id: GUEST_ID,
      } as never);
      const created = {
        id: "msg-1",
        conversation_id: CONV_ID,
        sender_id: GUEST_ID,
        body: "Hello",
      };
      mockedMsgRepo.create.mockResolvedValue(created as never);
      mockedConvRepo.touchLastMessageAt.mockResolvedValue(undefined as never);

      const result = await messageService.sendMessage({
        conversationId: CONV_ID,
        senderId: GUEST_ID,
        body: "Hello",
      });
      expect(result).toEqual(created);
      expect(mockedMsgRepo.create).toHaveBeenCalled();
    });

    it("rejects a non-participant sender", async () => {
      mockedConvRepo.assertParticipant.mockReturnValue(false);
      await expectAppError(
        messageService.sendMessage({
          conversationId: CONV_ID,
          senderId: OTHER_ID,
          body: "Hi",
        }),
        404,
      );
    });
  });

  describe("markRead", () => {
    it("marks messages read for participant", async () => {
      mockedConvRepo.assertParticipant.mockReturnValue(true);
      mockedMsgRepo.markRead.mockResolvedValue(3 as never);
      await messageService.markRead(CONV_ID, GUEST_ID);
      expect(mockedMsgRepo.markRead).toHaveBeenCalledWith(CONV_ID, GUEST_ID);
    });

    it("rejects non-participant", async () => {
      mockedConvRepo.assertParticipant.mockReturnValue(false);
      await expectAppError(messageService.markRead(CONV_ID, OTHER_ID), 404);
    });
  });
});
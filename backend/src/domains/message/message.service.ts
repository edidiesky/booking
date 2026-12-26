import { withTransaction } from "@booking/shared";
import { messageRepository, type Message } from "./message.repository";
import { conversationRepository } from "../conversation/conversation.repository";
import { AppError } from "../../utils/AppError";
import { getIO } from "../../realtime/socketServer";

async function assertParticipantOrThrow(conversationId: string, userId: string) {
  const conversation = await conversationRepository.findById(conversationId);
  if (!conversation) throw AppError.notFound("Conversation not found.");
  if (!conversationRepository.assertParticipant(conversation, userId)) {
    throw AppError.notFound("Conversation not found.");
  }
  return conversation;
}

export class MessageService {
  /**
   * @description List messages
   * @param {string} conversationId - Conversation id
   * @param {string} requestingUserId - Requesting user id
   * @param {number} page - Page
   * @param {number} limit - Limit
   * @returns {Promise<Message[]>} The result of list messages
   */
  async listMessages(
    conversationId: string,
    requestingUserId: string,
    page: number,
    limit: number,
  ): Promise<Message[]> {
    await assertParticipantOrThrow(conversationId, requestingUserId);
    return messageRepository.listByConversation(conversationId, page, limit);
  }

  /**
   * @description steps:
   * @param {{ conversationId: string; senderId: string; body: string; }} params - Params
   * @returns {Promise<Message>} The result of send message
   */
  async sendMessage(params: {
    conversationId: string;
    senderId: string;
    body: string;
  }): Promise<Message> {
    const conversation = await assertParticipantOrThrow(params.conversationId, params.senderId);

    const message = await withTransaction(async (client) => {
      const created = await messageRepository.create(
        {
          conversationId: conversation.id,
          tenantId: conversation.tenant_id,
          senderId: params.senderId,
          body: params.body,
        },
        client,
      );
      await conversationRepository.touchLastMessageAt(conversation.id, client);
      return created;
    });

    const io = getIO();
    io.to(`user:${conversation.host_user_id}`).emit("message:new", message);
    io.to(`user:${conversation.guest_user_id}`).emit("message:new", message);

    return message;
  }

  /**
   * @description Mark read
   * @param {string} conversationId - Conversation id
   * @param {string} readerUserId - Reader user id
   * @returns {Promise<void>} Nothing
   */
  async markRead(conversationId: string, readerUserId: string): Promise<void> {
    const conversation = await assertParticipantOrThrow(conversationId, readerUserId);

    await messageRepository.markRead(conversationId, readerUserId);

    const io = getIO();
    const otherUserId =
      conversation.host_user_id === readerUserId
        ? conversation.guest_user_id
        : conversation.host_user_id;
    io.to(`user:${otherUserId}`).emit("message:read", { conversationId, readByUserId: readerUserId });
  }
};

export const messageService = new MessageService()
import { withTransaction } from "@booking/shared";
import { conversationRepository, type Conversation, type ConversationListRow } from "./conversation.repository";

export class ConversationService {
  /**
   * @description Start conversation
   * @param {object} params - Params
   * @returns {Promise<{ conversation: Conversation; wasCreated: boolean }>} The result of start conversation
   */
  async startConversation(params: {
    tenantId: string;
    hostUserId: string;
    guestUserId: string;
    propertyId?: string;
    bookingId?: string;
  }): Promise<{ conversation: Conversation; wasCreated: boolean }> {
    return withTransaction((client) =>
      conversationRepository.findOrCreate(params, client),
    );
  }

  /**
   * @description List for host
   * @param {string} hostUserId - Host user id
   * @param {number} page - Page
   * @param {number} limit - Limit
   * @returns {Promise<ConversationListRow[]>} The result of list for host
   */
  async listForHost(
    hostUserId: string,
    page: number,
    limit: number,
  ): Promise<ConversationListRow[]> {
    return conversationRepository.listForHost(hostUserId, page, limit);
  }

  /**
   * @description List for guest
   * @param {string} guestUserId - Guest user id
   * @param {number} page - Page
   * @param {number} limit - Limit
   * @returns {Promise<ConversationListRow[]>} The result of list for guest
   */
  async listForGuest(
    guestUserId: string,
    page: number,
    limit: number,
  ): Promise<ConversationListRow[]> {
    return conversationRepository.listForGuest(guestUserId, page, limit);
  }
}

export const conversationService = new ConversationService();

import { sellerNotificationRepository } from "./seller.notification.repository";
export class SellerNotificationService {
  /**
   * @description List by tenant
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  listByTenant(...args: Parameters<typeof sellerNotificationRepository.listByTenant>) {
    return sellerNotificationRepository.listByTenant(...args);
  }

  /**
   * @description Unread count
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  unreadCount(...args: Parameters<typeof sellerNotificationRepository.unreadCount>) {
    return sellerNotificationRepository.unreadCount(...args);
  }

  /**
   * @description Mark read
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  markRead(...args: Parameters<typeof sellerNotificationRepository.markRead>) {
    return sellerNotificationRepository.markRead(...args);
  }

  /**
   * @description Mark all read
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  markAllRead(...args: Parameters<typeof sellerNotificationRepository.markAllRead>) {
    return sellerNotificationRepository.markAllRead(...args);
  }
}

export const sellerNotificationService = new SellerNotificationService();

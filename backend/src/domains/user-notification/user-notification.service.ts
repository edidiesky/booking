import { userNotificationRepository } from "./user-notification.repository";
export class UserNotificationService {
  /**
   * @description List by user
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  listByUser(...args: Parameters<typeof userNotificationRepository.listByUser>) {
    return userNotificationRepository.listByUser(...args);
  }

  /**
   * @description Unread count
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  unreadCount(...args: Parameters<typeof userNotificationRepository.unreadCount>) {
    return userNotificationRepository.unreadCount(...args);
  }

  /**
   * @description Mark read
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  markRead(...args: Parameters<typeof userNotificationRepository.markRead>) {
    return userNotificationRepository.markRead(...args);
  }

  /**
   * @description Mark all read
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  markAllRead(...args: Parameters<typeof userNotificationRepository.markAllRead>) {
    return userNotificationRepository.markAllRead(...args);
  }
}

export const userNotificationService = new UserNotificationService();

import { notificationRepository } from "./notification.repository";
export class NotificationService {
  /**
   * @description List by tenant
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  listByTenant(...args: Parameters<typeof notificationRepository.listByTenant>) {
    return notificationRepository.listByTenant(...args);
  }

  /**
   * @description List by user
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  listByUser(...args: Parameters<typeof notificationRepository.listByUser>) {
    return notificationRepository.listByUser(...args);
  }
}

export const notificationService = new NotificationService();

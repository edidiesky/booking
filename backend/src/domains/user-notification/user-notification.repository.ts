import { query, queryOne } from "@booking/shared";

export interface UserNotification {
  id:          string;
  user_id:     string;
  source:      "campaign" | "system";
  campaign_id: string | null;
  title:       string;
  body:        string;
  is_read:     boolean;
  created_at:  Date;
}

export class UserNotificationRepository {
  /**
   * @description List by user
   * @param {string} userId - User id
   * @param {unknown} [page] - Page
   * @param {unknown} [limit] - Limit
   * @returns {Promise<UserNotification[]>} The query result
   */
  async listByUser(userId: string, page = 1, limit = 30): Promise<UserNotification[]> {
    const offset = (page - 1) * limit;
    return query<UserNotification>(
      `SELECT * FROM user_notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [userId, limit, offset],
    );
  }

  /**
   * @description Unread count
   * @param {string} userId - User id
   * @returns {Promise<number>} The query result
   */
  async unreadCount(userId: string): Promise<number> {
    const row = await queryOne<{ count: string }>(
      `SELECT COUNT(*) AS count FROM user_notifications WHERE user_id = $1 AND is_read = false`,
      [userId],
    );
    return parseInt(row?.count ?? "0", 10);
  }

  /**
   * @description Mark read
   * @param {string} id - Id
   * @param {string} userId - User id
   * @returns {Promise<void>} Nothing
   */
  async markRead(id: string, userId: string): Promise<void> {
    await query(`UPDATE user_notifications SET is_read = true WHERE id = $1 AND user_id = $2`, [id, userId]);
  }

  /**
   * @description Mark all read
   * @param {string} userId - User id
   * @returns {Promise<void>} Nothing
   */
  async markAllRead(userId: string): Promise<void> {
    await query(`UPDATE user_notifications SET is_read = true WHERE user_id = $1 AND is_read = false`, [userId]);
  }
}

export const userNotificationRepository = new UserNotificationRepository();
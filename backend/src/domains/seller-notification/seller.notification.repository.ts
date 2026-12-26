import { query, queryOne } from "@booking/shared";

export type SellerNotificationType =
  | "booking_confirmed"
  | "booking_checked_in"
  | "booking_checked_out";

export interface SellerNotification {
  id: string;
  tenant_id: string;
  booking_id: string | null;
  type: SellerNotificationType;
  title: string;
  body: string;
  is_read: boolean;
  created_at: Date;
}

export class SellerNotificationRepository {
  /**
   * @description List by tenant
   * @param {string} tenantId - Tenant id
   * @param {unknown} [page] - Page
   * @param {unknown} [limit] - Limit
   * @returns {Promise<SellerNotification[]>} The query result
   */
  async listByTenant(
    tenantId: string,
    page = 1,
    limit = 30,
  ): Promise<SellerNotification[]> {
    const offset = (page - 1) * limit;
    return query<SellerNotification>(
      `SELECT * FROM seller_notifications WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [tenantId, limit, offset],
    );
  }

  /**
   * @description Unread count
   * @param {string} tenantId - Tenant id
   * @returns {Promise<number>} The query result
   */
  async unreadCount(tenantId: string): Promise<number> {
    const row = await queryOne<{ count: string }>(
      `SELECT COUNT(*) AS count FROM seller_notifications WHERE tenant_id = $1 AND is_read = false`,
      [tenantId],
    );
    return parseInt(row?.count ?? "0", 10);
  }

  /**
   * @description Mark read
   * @param {string} id - Id
   * @param {string} tenantId - Tenant id
   * @returns {Promise<void>} Nothing
   */
  async markRead(id: string, tenantId: string): Promise<void> {
    await query(
      `UPDATE seller_notifications SET is_read = true WHERE id = $1 AND tenant_id = $2`,
      [id, tenantId],
    );
  }

  /**
   * @description Mark all read
   * @param {string} tenantId - Tenant id
   * @returns {Promise<void>} Nothing
   */
  async markAllRead(tenantId: string): Promise<void> {
    await query(
      `UPDATE seller_notifications SET is_read = true WHERE tenant_id = $1 AND is_read = false`,
      [tenantId],
    );
  }

  /**
   * @description List all for admin
   * @param {unknown} [page] - Page
   * @param {unknown} [limit] - Limit
   * @param {string} [tenantId] - Tenant id
   * @returns {Promise<(SellerNotification & { tenant_name: string })[]>} The query result
   */
  async listAllForAdmin(
    page = 1,
    limit = 30,
    tenantId?: string,
  ): Promise<(SellerNotification & { tenant_name: string })[]> {
    const params: unknown[] = [limit, (page - 1) * limit];
    const tenantClause = tenantId
      ? `AND n.tenant_id = $${params.push(tenantId)}`
      : "";
    return query(
      `SELECT n.*, t.name AS tenant_name
     FROM seller_notifications n
     JOIN tenants t ON t.id = n.tenant_id
     WHERE true ${tenantClause}
     ORDER BY n.created_at DESC LIMIT $1 OFFSET $2`,
      params,
    );
  }

  /**
   * @description Create seller notification
   * @param {object} input - Input
   * @returns {Promise<SellerNotification>} The query result
   */
  async create(input: {
    tenantId: string;
    bookingId: string;
    type: SellerNotificationType;
    title: string;
    body: string;
  }): Promise<SellerNotification> {
    const row = await queryOne<SellerNotification>(
      `INSERT INTO seller_notifications (tenant_id, booking_id, type, title, body)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
      [input.tenantId, input.bookingId, input.type, input.title, input.body],
    );
    return row!;
  }
}

export const sellerNotificationRepository = new SellerNotificationRepository();

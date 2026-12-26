import { query, queryOne } from "@booking/shared";

export interface FavoriteProperty {
  id:            string;
  name:          string;
  images:        string[];
  city:          string;
  property_type: string;
  amenities:     string[];
  from_price:    number | null;
  favorited_at:  Date;
}

export class FavoriteRepository {
  /**
   * @description Add favorite
   * @param {string} guestUserId - Guest user id
   * @param {string} propertyId - Property id
   * @returns {Promise<void>} Nothing
   */
  async add(guestUserId: string, propertyId: string): Promise<void> {
    await query(
      `INSERT INTO favorites (guest_user_id, property_id) VALUES ($1, $2)
       ON CONFLICT (guest_user_id, property_id) DO NOTHING`,
      [guestUserId, propertyId],
    );
  }

  /**
   * @description Remove favorite
   * @param {string} guestUserId - Guest user id
   * @param {string} propertyId - Property id
   * @returns {Promise<void>} Nothing
   */
  async remove(guestUserId: string, propertyId: string): Promise<void> {
    await query(`DELETE FROM favorites WHERE guest_user_id = $1 AND property_id = $2`, [guestUserId, propertyId]);
  }

  /**
   * @description Is favorited
   * @param {string} guestUserId - Guest user id
   * @param {string} propertyId - Property id
   * @returns {Promise<boolean>} The query result
   */
  async isFavorited(guestUserId: string, propertyId: string): Promise<boolean> {
    const row = await queryOne<{ exists: boolean }>(
      `SELECT EXISTS(SELECT 1 FROM favorites WHERE guest_user_id = $1 AND property_id = $2) AS exists`,
      [guestUserId, propertyId],
    );
    return row?.exists ?? false;
  }

  /**
   * @description Which of the given property ids are favorited by this guest, used to annotate a whole listing page in one query instead of one query per card.
   * @param {string} guestUserId - Guest user id
   * @param {string[]} propertyIds - Property ids
   * @returns {Promise<Set<string>>} The query result
   */
  async favoritedIdsAmong(guestUserId: string, propertyIds: string[]): Promise<Set<string>> {
    if (propertyIds.length === 0) return new Set();
    const rows = await query<{ property_id: string }>(
      `SELECT property_id FROM favorites WHERE guest_user_id = $1 AND property_id = ANY($2::uuid[])`,
      [guestUserId, propertyIds],
    );
    return new Set(rows.map((r) => r.property_id));
  }

  /**
   * @description List by guest
   * @param {string} guestUserId - Guest user id
   * @param {unknown} [page] - Page
   * @param {unknown} [limit] - Limit
   * @returns {Promise<FavoriteProperty[]>} The query result
   */
  async listByGuest(guestUserId: string, page = 1, limit = 20): Promise<FavoriteProperty[]> {
    const offset = (page - 1) * limit;
    return query<FavoriteProperty>(
      `SELECT p.id, p.name,
              COALESCE(
                NULLIF(p.images, '{}'),
                (SELECT rt.images FROM room_types rt
                 WHERE rt.property_id = p.id AND rt.status = 'active' AND array_length(rt.images, 1) > 0
                 ORDER BY rt.created_at ASC LIMIT 1)
              ) AS images,
              p.address->>'city' AS city, p.property_type, p.amenities,
              (SELECT MIN(rt.base_price_ngn) FROM room_types rt WHERE rt.property_id = p.id AND rt.status = 'active') AS from_price,
              f.created_at AS favorited_at
       FROM favorites f
       JOIN properties p ON p.id = f.property_id
       WHERE f.guest_user_id = $1 AND p.status = 'active'
       ORDER BY f.created_at DESC
       LIMIT $2 OFFSET $3`,
      [guestUserId, limit, offset],
    );
  }
}

export const favoriteRepository = new FavoriteRepository();
import { PoolClient } from "pg";
import { availabilityLockCounter, trackError } from "../../utils/metrics";
import { requestContext } from "../../context/requestContext";
import logger from "../../utils/logger";
import { query } from "@booking/shared";

export interface AvailabilitySlot {
  id:                 string;
  room_type_id:       string;
  tenant_id:          string;
  date:               string;
  available_count:    number;
  price_override_ngn: number | null;
  is_blocked:         boolean;
}

export interface BookingLock {
  id:           string;
  room_type_id: string;
  check_in:     string;
  check_out:    string;
  rooms_held:   number;
  session_id:   string;
  expires_at:   string;
}

function ctx() { return requestContext.get() ?? {}; }

export class AvailabilityRepository {
  /**
   * @description Seed calendar
   * @param {object} data - Data
   * @param {PoolClient} [client] - Client
   * @returns {Promise<void>} Nothing
   */
  async seedCalendar(
  data: {
    roomTypeId: string;
    tenantId:   string;
    startDate:  string;
    endDate:    string;
    totalRooms: number;
  },
  client?: PoolClient,
): Promise<void> {
  const sql = `INSERT INTO availability_calendar (room_type_id, tenant_id, date, available_count)
               SELECT $1, $2, generate_series($3::date, $4::date, '1 day'::interval)::date, $5
               ON CONFLICT (room_type_id, date) DO NOTHING`;
  const params = [data.roomTypeId, data.tenantId, data.startDate, data.endDate, data.totalRooms];
  try {
    if (client) await client.query(sql, params);
    else        await query(sql, params);
    logger.info("availability_calendar_seeded", {
      event: "availability_calendar_seeded",
      roomTypeId: data.roomTypeId,
      startDate: data.startDate,
      endDate: data.endDate,
      ...ctx(),
    });
  } catch (err) {
    trackError("availability_seed_failed", "availability_repository", "medium");
    throw err;
  }
}

  /**
   * @description Get availability
   * @param {string} roomTypeId - Room type id
   * @param {string} checkIn - Check in
   * @param {string} checkOut - Check out
   * @returns {Promise<AvailabilitySlot[]>} The query result
   */
  async getAvailability(roomTypeId: string, checkIn: string, checkOut: string): Promise<AvailabilitySlot[]> {
    try {
      return await query<AvailabilitySlot>(
        `SELECT
           ac.*,
           ac.available_count - COALESCE(
             (SELECT SUM(bl.rooms_held)
              FROM booking_locks bl
              WHERE bl.room_type_id = ac.room_type_id
                AND bl.expires_at > now()
                AND bl.check_in  < ac.date + INTERVAL '1 day'
                AND bl.check_out > ac.date), 0
           ) AS available_count
         FROM availability_calendar ac
         WHERE ac.room_type_id = $1
           AND ac.date >= $2::date
           AND ac.date <  $3::date
           AND ac.is_blocked = false
         ORDER BY ac.date`,
        [roomTypeId, checkIn, checkOut]
      );
    } catch (err) {
      trackError("availability_fetch_failed", "availability_repository", "medium");
      throw err;
    }
  }

  /**
   * @description Serialize concurrent bookers for the same room type within a transaction. Must be called inside an open transaction; lock is released on COMMIT/ROLLBACK.
   * @param {string} roomTypeId - Room type id
   * @param {PoolClient} client - Client
   * @returns {Promise<void>} Nothing
   */
  async lockRoomType(roomTypeId: string, client: PoolClient): Promise<void> {
    // hashtext → int4; advisory xact lock scopes to this transaction only
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
      `avail:${roomTypeId}`,
    ]);
  }

  /**
   * @description Is available
   * @param {string} roomTypeId - Room type id
   * @param {string} checkIn - Check in
   * @param {string} checkOut - Check out
   * @param {number} roomsNeeded - Rooms needed
   * @param {PoolClient} client - Client
   * @returns {Promise<boolean>} The query result
   */
  async isAvailable(
    roomTypeId: string,
    checkIn: string,
    checkOut: string,
    roomsNeeded: number,
    client: PoolClient,
  ): Promise<boolean> {
    // Date-only nights count (avoids TZ / Invalid Date issues with Date parsing)
    const nightsNeeded = nightsBetween(checkIn, checkOut);
    if (nightsNeeded <= 0) return false;

    const sql = `
      WITH locked_rows AS (
        SELECT
          ac.date,
          ac.available_count - COALESCE(
            (SELECT SUM(bl.rooms_held)
             FROM booking_locks bl
             WHERE bl.room_type_id = ac.room_type_id
               AND bl.expires_at > now()
               AND bl.check_in  < ac.date + INTERVAL '1 day'
               AND bl.check_out > ac.date), 0
          ) AS net_available
        FROM availability_calendar ac
        WHERE ac.room_type_id = $1
          AND ac.date >= $2::date
          AND ac.date <  $3::date
          AND ac.is_blocked = false
        ORDER BY ac.date
        FOR UPDATE OF ac
      )
      SELECT COUNT(*)::int AS nights_available
      FROM locked_rows
      WHERE net_available >= $4`;

    const params = [roomTypeId, checkIn, checkOut, roomsNeeded];
    try {
      const result = (await client.query(sql, params)).rows[0] as {
        nights_available: number;
      };

      const available =
        Number(result?.nights_available ?? 0) >= nightsNeeded;

      logger.debug("availability_check", {
        event: "availability_check",
        roomTypeId,
        checkIn,
        checkOut,
        roomsNeeded,
        nightsNeeded,
        available,
        ...ctx(),
      });

      return available;
    } catch (err) {
      trackError("availability_check_failed", "availability_repository", "high");
      throw err;
    }
  }

  /**
   * @description Acquire lock
   * @param {object} data - Data
   * @param {PoolClient} client - Client
   * @returns {Promise<BookingLock>} The query result
   */
  async acquireLock(data: {
    roomTypeId: string;
    checkIn:    string;
    checkOut:   string;
    roomsHeld:  number;
    sessionId:  string;
  }, client: PoolClient): Promise<BookingLock> {
    try {
      const row = (await client.query(
        `INSERT INTO booking_locks (room_type_id, check_in, check_out, rooms_held, session_id, expires_at)
         VALUES ($1, $2::date, $3::date, $4, $5, now() + INTERVAL '15 minutes')
         RETURNING *`,
        [data.roomTypeId, data.checkIn, data.checkOut, data.roomsHeld, data.sessionId]
      )).rows[0] as BookingLock;
      

      availabilityLockCounter.inc({ action: "acquired" });
      logger.info("booking_lock_acquired", {
        event:      "booking_lock_acquired",
        roomTypeId: data.roomTypeId,
        sessionId:  data.sessionId,
        ...ctx(),
      });

      return row;
    } catch (err) {
      trackError("lock_acquire_failed", "availability_repository", "high");
      logger.error("booking_lock_acquire_failed", {
        event:      "booking_lock_acquire_failed",
        roomTypeId: data.roomTypeId,
        error:      (err as Error).message,
        ...ctx(),
      });
      throw err;
    }
  }

  /**
   * @description Release lock
   * @param {string} sessionId - Session id
   * @param {PoolClient} [client] - Client
   * @returns {Promise<void>} Nothing
   */
  async releaseLock(sessionId: string, client?: PoolClient): Promise<void> {
    const sql = `DELETE FROM booking_locks WHERE session_id = $1`;
    if (client) await client.query(sql, [sessionId]);
    else await query(sql, [sessionId]);
    availabilityLockCounter.inc({ action: "released" });
    logger.info("booking_lock_released", { event: "booking_lock_released", sessionId, ...ctx() });
  }

  /**
   * @description Decrement availability
   * @param {string} roomTypeId - Room type id
   * @param {string} checkIn - Check in
   * @param {string} checkOut - Check out
   * @param {number} roomsBooked - Rooms booked
   * @param {PoolClient} client - Client
   * @returns {Promise<void>} Nothing
   */
  async decrementAvailability(
    roomTypeId:  string,
    checkIn:     string,
    checkOut:    string,
    roomsBooked: number,
    client:      PoolClient
  ): Promise<void> {
    try {
      await client.query(
        `UPDATE availability_calendar
         SET available_count = available_count - $1, updated_at = now()
         WHERE room_type_id = $2 AND date >= $3::date AND date < $4::date`,
        [roomsBooked, roomTypeId, checkIn, checkOut]
      );
    } catch (err) {
      trackError("availability_decrement_failed", "availability_repository", "critical");
      throw err;
    }
  }

  /**
   * @description Increment availability
   * @param {string} roomTypeId - Room type id
   * @param {string} checkIn - Check in
   * @param {string} checkOut - Check out
   * @param {number} rooms - Rooms
   * @param {PoolClient} client - Client
   * @returns {Promise<void>} Nothing
   */
  async incrementAvailability(
    roomTypeId: string,
    checkIn:    string,
    checkOut:   string,
    rooms:      number,
    client:     PoolClient
  ): Promise<void> {
    try {
      await client.query(
        `UPDATE availability_calendar
         SET available_count = available_count + $1, updated_at = now()
         WHERE room_type_id = $2 AND date >= $3::date AND date < $4::date`,
        [rooms, roomTypeId, checkIn, checkOut]
      );
    } catch (err) {
      trackError("availability_increment_failed", "availability_repository", "high");
      throw err;
    }
  }

  /**
   * @description Block dates
   * @param {object} data - Data
   * @returns {Promise<void>} Nothing
   */
  async blockDates(data: { roomTypeId: string; tenantId: string; startDate: string; endDate: string }): Promise<void> {
    try {
      await query(
        `UPDATE availability_calendar SET is_blocked = true, updated_at = now()
         WHERE room_type_id = $1 AND date >= $2::date AND date <= $3::date`,
        [data.roomTypeId, data.startDate, data.endDate]
      );
    } catch (err) {
      trackError("availability_block_failed", "availability_repository", "medium");
      throw err;
    }
  }

  /**
   * @description Unblock dates
   * @param {{ roomTypeId: string; startDate: string; endDate: string }} data - Data
   * @returns {Promise<void>} Nothing
   */
  async unblockDates(data: { roomTypeId: string; startDate: string; endDate: string }): Promise<void> {
    try {
      await query(
        `UPDATE availability_calendar SET is_blocked = false, updated_at = now()
         WHERE room_type_id = $1 AND date >= $2::date AND date <= $3::date`,
        [data.roomTypeId, data.startDate, data.endDate]
      );
    } catch (err) {
      trackError("availability_unblock_failed", "availability_repository", "medium");
      throw err;
    }
  }

  /**
   * @description Purge expired locks
   * @returns {Promise<number>} The query result
   */
  async purgeExpiredLocks(): Promise<number> {
    try {
      const result = await query<{ count: string }>(
        `WITH deleted AS (DELETE FROM booking_locks WHERE expires_at < now() RETURNING id)
         SELECT COUNT(*) AS count FROM deleted`
      );
      return parseInt(result[0]?.count ?? "0", 10);
    } catch (err) {
      trackError("lock_purge_failed", "availability_repository", "low");
      return 0;
    }
  }
}

export const availabilityRepository = new AvailabilityRepository();
/** Inclusive nights between date-only YYYY-MM-DD strings (UTC). */
function nightsBetween(checkIn: string, checkOut: string): number {
  const start = Date.parse(`${checkIn.slice(0, 10)}T00:00:00.000Z`);
  const end = Date.parse(`${checkOut.slice(0, 10)}T00:00:00.000Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return Math.round((end - start) / 86_400_000);
}

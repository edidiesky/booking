/**
 * Real-Postgres tests for the booking race and the late decrement.
 * The container user is a superuser, so RLS is bypassed here and NOT tested.
 */
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import { Pool, type PoolClient } from "pg";
import { randomUUID } from "crypto";
import { availabilityRepository } from "./availability.repository";

const CHECK_IN = "2027-03-10";
const CHECK_OUT = "2027-03-11";
let pool: Pool;
let roomTypeId: string;

beforeAll(() => {
  pool = new Pool({ connectionString: process.env.DATABASE_URL });
});
afterAll(() => pool.end());

beforeEach(async () => {
  const tenantId = randomUUID();
  const propertyId = randomUUID();
  roomTypeId = randomUUID();
  await pool.query(
    `INSERT INTO tenants (id, slug, name, owner_user_id) VALUES ($1, $2, 'T', $3)`,
    [tenantId, `t-${tenantId}`, randomUUID()],
  );
  await pool.query(
    `INSERT INTO properties (id, tenant_id, name, property_type) VALUES ($1, $2, 'P', 'hotel')`,
    [propertyId, tenantId],
  );
  await pool.query(
    `INSERT INTO room_types (id, property_id, tenant_id, name, base_price_ngn) VALUES ($1, $2, $3, 'R', 10000)`,
    [roomTypeId, propertyId, tenantId],
  );
  await pool.query(
    `INSERT INTO availability_calendar (room_type_id, tenant_id, date, available_count) VALUES ($1, $2, $3, 1)`,
    [roomTypeId, tenantId, CHECK_IN],
  );
});

async function inTransaction<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

const tryHold = () =>
  inTransaction(async (c) => {
    await availabilityRepository.lockRoomType(roomTypeId, c);
    if (!(await availabilityRepository.isAvailable(roomTypeId, CHECK_IN, CHECK_OUT, 1, c))) return false;
    await availabilityRepository.acquireLock(
      { roomTypeId, checkIn: CHECK_IN, checkOut: CHECK_OUT, roomsHeld: 1, sessionId: randomUUID() }, c,
    );
    return true;
  });

describe("availabilityRepository (Postgres)", () => {
  it("lets exactly one of 10 concurrent bookers hold the last room", async () => {
    const results = await Promise.all(Array.from({ length: 10 }, tryHold));

    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("does not guard the count itself, so callers must check availability first", async () => {
    for (let i = 0; i < 2; i += 1) {
      await inTransaction((c) =>
        availabilityRepository.decrementAvailability(roomTypeId, CHECK_IN, CHECK_OUT, 1, c),
      );
    }
    const { rows } = await pool.query(
      `SELECT available_count FROM availability_calendar WHERE room_type_id = $1`,
      [roomTypeId],
    );
    expect(rows[0].available_count).toBe(-1);
  });
});

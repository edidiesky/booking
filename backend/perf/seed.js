/**
 * Creates an isolated data set for one benchmark run and writes out/fixtures.json.
 * Connect with the migration/admin role: seeding must bypass RLS.
 */
const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");
const { Client } = require("pg");
const jwt = require("jsonwebtoken");

const GUESTS = 100;
const SPREAD_ROOM_TYPES = 200;
const CONFIRMATIONS = Number(process.env.CONFIRMATIONS || 200);
const PRICE = 10000;

function assertSafeTarget(url) {
  const host = new URL(url).hostname;
  if (!["localhost", "127.0.0.1", "postgres"].includes(host) && process.env.PERF_ALLOW_REMOTE !== "1") {
    throw new Error(`Refusing to seed ${host}. Set PERF_ALLOW_REMOTE=1 only for a disposable staging database.`);
  }
}

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function main() {
  const url = process.env.SEED_DATABASE_URL;
  const secret = process.env.JWT_SECRET;
  if (!url || !secret) throw new Error("SEED_DATABASE_URL and JWT_SECRET are required.");
  assertSafeTarget(url);

  const db = new Client({ connectionString: url });
  await db.connect();
  await db.query("BEGIN");

  const tenantId = randomUUID();
  const propertyId = randomUUID();
  const checkIn = day(30);
  const checkOut = day(31);

  await db.query(
    `INSERT INTO tenants (id, slug, name, owner_user_id, status) VALUES ($1, $2, 'Perf', $3, 'active')`,
    [tenantId, `perf-${tenantId}`, randomUUID()],
  );
  await db.query(
    `INSERT INTO properties (id, tenant_id, name, property_type, status) VALUES ($1, $2, 'Perf', 'hotel', 'active')`,
    [propertyId, tenantId],
  );

  const guests = [];
  for (let i = 0; i < GUESTS; i += 1) {
    const id = randomUUID();
    await db.query(
      `INSERT INTO users (id, email, password_hash, first_name, last_name, user_type, status)
       VALUES ($1, $2, 'not-used', 'Perf', 'Guest', 'guest', 'active')`,
      [id, `perf-${id}@example.invalid`],
    );
    // No sessionId claim, so the middleware skips the session-store checks.
    const token = jwt.sign({ user: { userId: id, userType: "guest", name: "Perf Guest" } }, secret, {
      expiresIn: "8h", issuer: "booking-platform", audience: "booking-client",
    });
    guests.push({ id, token });
  }

  async function roomType(quantity) {
    const id = randomUUID();
    await db.query(
      `INSERT INTO room_types (id, property_id, tenant_id, name, base_price_ngn, quantity, status)
       VALUES ($1, $2, $3, 'Perf', $4, $5, 'active')`,
      [id, propertyId, tenantId, PRICE, quantity],
    );
    await db.query(
      `INSERT INTO availability_calendar (room_type_id, tenant_id, date, available_count) VALUES ($1, $2, $3, $4)`,
      [id, tenantId, checkIn, quantity],
    );
    return id;
  }

  const spread = [];
  for (let i = 0; i < SPREAD_ROOM_TYPES; i += 1) spread.push(await roomType(100000));
  const raceRoom = await roomType(1);
  const confirmRoom = await roomType(CONFIRMATIONS);

  const pending = [];
  for (let i = 0; i < CONFIRMATIONS; i += 1) {
    const bookingId = randomUUID();
    const guest = guests[i % GUESTS].id;
    const reference = `perf_${randomUUID()}`;
    await db.query(
      `INSERT INTO bookings (id, booking_ref, tenant_id, property_id, room_type_id, guest_user_id,
         check_in, check_out, total_amount_ngn, platform_fee_ngn, host_payout_ngn)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [bookingId, `P${bookingId.replace(/-/g, "").slice(0, 18)}`, tenantId, propertyId, confirmRoom, guest,
        checkIn, checkOut, PRICE, PRICE * 0.1, PRICE * 0.9],
    );
    await db.query(
      `INSERT INTO payments (booking_id, tenant_id, guest_user_id, gateway, transaction_id, amount_ngn, idempotency_key)
       VALUES ($1, $2, $3, 'paystack', $4, $5, $4)`,
      [bookingId, tenantId, guest, reference, PRICE],
    );
    pending.push({ bookingId, reference, amountKobo: PRICE * 100 });
  }

  await db.query("COMMIT");
  await db.end();

  fs.mkdirSync(path.join(__dirname, "out"), { recursive: true });
  fs.writeFileSync(
    path.join(__dirname, "out", "fixtures.json"),
    JSON.stringify({ tenantId, propertyId, checkIn, checkOut, guests, spread, raceRoom, confirmRoom, pending }),
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

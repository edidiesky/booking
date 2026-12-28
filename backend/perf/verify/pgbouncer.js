/**
 * Does tenant isolation hold when many clients share PgBouncer server
 * connections in transaction mode?
 *   POOLED_URL        booking_app through PgBouncer (port 6432)
 *   SEED_DATABASE_URL owner, direct to Postgres
 */
const { randomUUID } = require("crypto");
const { Client } = require("pg");

const ROUNDS = Number(process.env.ROUNDS || 500);
const CLIENTS = 40;

async function connect(url) {
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}

async function seed(db) {
  const [tenantId, guestId, propertyId, roomTypeId, bookingId] = Array.from({ length: 5 }, () => randomUUID());
  await db.query(`INSERT INTO tenants (id, slug, name, owner_user_id) VALUES ($1, $2, 'T', $3)`,
    [tenantId, `pool-${tenantId}`, randomUUID()]);
  await db.query(`INSERT INTO users (id, email, password_hash, first_name, last_name, user_type)
    VALUES ($1, $2, 'x', 'G', 'G', 'guest')`, [guestId, `${guestId}@example.invalid`]);
  await db.query(`INSERT INTO properties (id, tenant_id, name, property_type) VALUES ($1, $2, 'P', 'hotel')`,
    [propertyId, tenantId]);
  await db.query(`INSERT INTO room_types (id, property_id, tenant_id, name, base_price_ngn) VALUES ($1, $2, $3, 'R', 1)`,
    [roomTypeId, propertyId, tenantId]);
  await db.query(`INSERT INTO bookings (id, booking_ref, tenant_id, property_id, room_type_id, guest_user_id,
      check_in, check_out, total_amount_ngn, platform_fee_ngn, host_payout_ngn)
    VALUES ($1, $2, $3, $4, $5, $6, '2099-01-01', '2099-01-02', 1, 0, 1)`,
    [bookingId, `B${bookingId.replace(/-/g, "").slice(0, 18)}`, tenantId, propertyId, roomTypeId, guestId]);
  return { tenantId, bookingId };
}

async function main() {
  const owner = await connect(process.env.SEED_DATABASE_URL);
  const tenants = [await seed(owner), await seed(owner)];
  await owner.end();

  const clients = await Promise.all(Array.from({ length: CLIENTS }, () => connect(process.env.POOLED_URL)));
  const backends = new Set();
  const totals = { scoped: 0, wrongRows: 0, unscoped: 0, leakedRows: 0, unscopedErrors: 0 };

  async function transaction(client, tenant) {
    await client.query("BEGIN");
    try {
      if (tenant) await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [tenant.tenantId]);
      backends.add((await client.query("SELECT pg_backend_pid() AS pid")).rows[0].pid);
      const { rows } = await client.query("SELECT id, tenant_id FROM bookings");
      await client.query("COMMIT");
      return rows;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
  }

  await Promise.all(clients.map(async (client, c) => {
    for (let i = 0; i < ROUNDS / CLIENTS; i += 1) {
      const tenant = tenants[(c + i) % 2];
      const rows = await transaction(client, tenant);
      totals.scoped += 1;
      if (rows.length !== 1 || rows[0].id !== tenant.bookingId) totals.wrongRows += 1;

      // Next transaction on a reused connection, with no scope set.
      totals.unscoped += 1;
      try {
        totals.leakedRows += (await transaction(client)).length;
      } catch {
        totals.unscopedErrors += 1;
      }
    }
  }));
  await Promise.all(clients.map((c) => c.end()));

  console.log({ ...totals, clients: CLIENTS, serverConnectionsUsed: backends.size });
  if (backends.size >= CLIENTS) console.log("INCONCLUSIVE: connections were not shared. Is POOLED_URL PgBouncer?");
  else console.log(totals.wrongRows + totals.leakedRows === 0 ? "PASS: no cross-tenant rows" : "FAIL: isolation broke");
  process.exit(totals.wrongRows + totals.leakedRows === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

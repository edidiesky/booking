/** Counts correctness violations for the run described by out/fixtures.json. */
const fs = require("fs");
const path = require("path");
const { Client } = require("pg");

async function verify() {
  const f = JSON.parse(fs.readFileSync(path.join(__dirname, "out", "fixtures.json"), "utf8"));
  const db = new Client({ connectionString: process.env.SEED_DATABASE_URL });
  await db.connect();
  const count = async (sql, params) => Number((await db.query(sql, params)).rows[0].n);

  const result = {
    raceBookings: await count(`SELECT COUNT(*) AS n FROM bookings WHERE room_type_id = $1`, [f.raceRoom]),
    oversoldRooms: await count(
      `SELECT GREATEST(COUNT(*) - 1, 0) AS n FROM bookings
        WHERE room_type_id = $1 AND status IN ('pending_payment', 'confirmed')`,
      [f.raceRoom],
    ),
    confirmationsSent: f.pending.length,
    confirmed: await count(
      `SELECT COUNT(*) AS n FROM bookings WHERE room_type_id = $1 AND status = 'confirmed'`,
      [f.confirmRoom],
    ),
    paidButUnconfirmed: await count(
      `SELECT COUNT(*) AS n FROM payments p JOIN bookings b ON b.id = p.booking_id
        WHERE b.room_type_id = $1 AND p.status = 'success' AND b.status <> 'confirmed'`,
      [f.confirmRoom],
    ),
    negativeCalendarRows: await count(
      `SELECT COUNT(*) AS n FROM availability_calendar WHERE tenant_id = $1 AND available_count < 0`,
      [f.tenantId],
    ),
  };
  await db.end();
  return result;
}

module.exports = { verify };

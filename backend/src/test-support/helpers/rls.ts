import { randomUUID } from "crypto";
import { Client } from "pg";

async function connect(url: string | undefined): Promise<Client> {
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}

/** The owner login: seeds rows without row level security in the way. */
export async function asOwner<T>(fn: (c: Client) => Promise<T>): Promise<T> {
  const client = await connect(process.env["OWNER_DATABASE_URL"]);
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/** The application login inside one transaction, which is always rolled back. */
export async function asApp<T>(
  scope: { tenantId?: string; userId?: string },
  fn: (c: Client) => Promise<T>,
): Promise<T> {
  const client = await connect(process.env["DATABASE_URL"]);
  try {
    await client.query("BEGIN");
    if (scope.tenantId) await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [scope.tenantId]);
    if (scope.userId) await client.query(`SELECT set_config('app.current_user_id', $1, true)`, [scope.userId]);
    return await fn(client);
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
}

export async function seedBookingFor(): Promise<{ tenantId: string; guestId: string; bookingId: string }> {
  const [tenantId, guestId, propertyId, roomTypeId, bookingId] = Array.from({ length: 5 }, () => randomUUID());
  await asOwner(async (c) => {
    await c.query(`INSERT INTO tenants (id, slug, name, owner_user_id) VALUES ($1, $2, 'T', $3)`, [
      tenantId, `t-${tenantId}`, randomUUID(),
    ]);
    await c.query(
      `INSERT INTO users (id, email, password_hash, first_name, last_name, user_type)
       VALUES ($1, $2, 'x', 'G', 'G', 'guest')`,
      [guestId, `${guestId}@example.invalid`],
    );
    await c.query(`INSERT INTO properties (id, tenant_id, name, property_type) VALUES ($1, $2, 'P', 'hotel')`, [
      propertyId, tenantId,
    ]);
    await c.query(
      `INSERT INTO room_types (id, property_id, tenant_id, name, base_price_ngn) VALUES ($1, $2, $3, 'R', 1)`,
      [roomTypeId, propertyId, tenantId],
    );
    await c.query(
      `INSERT INTO bookings (id, booking_ref, tenant_id, property_id, room_type_id, guest_user_id,
         check_in, check_out, total_amount_ngn, platform_fee_ngn, host_payout_ngn)
       VALUES ($1, $2, $3, $4, $5, $6, '2099-01-01', '2099-01-02', 1, 0, 1)`,
      [bookingId, `B${bookingId!.replace(/-/g, "").slice(0, 18)}`, tenantId, propertyId, roomTypeId, guestId],
    );
  });
  return { tenantId: tenantId!, guestId: guestId!, bookingId: bookingId! };
}

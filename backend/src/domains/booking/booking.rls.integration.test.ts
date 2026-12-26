import { describe, it, expect, beforeAll } from "@jest/globals";
import { asApp, seedBookingFor } from "../../test-support/helpers/rls";

type Seeded = Awaited<ReturnType<typeof seedBookingFor>>;
let mine: Seeded;
let theirs: Seeded;

beforeAll(async () => {
  mine = await seedBookingFor();
  theirs = await seedBookingFor();
});

const visibleIds = (scope: { tenantId?: string; userId?: string }) =>
  asApp(scope, async (c) => (await c.query<{ id: string }>("SELECT id FROM bookings")).rows.map((r) => r.id));

describe("row level security on bookings", () => {
  it("runs as a role that cannot bypass it", async () => {
    const role = await asApp({}, async (c) =>
      (await c.query("SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user")).rows[0]);

    expect(role).toEqual({ rolsuper: false, rolbypassrls: false });
  });

  it.each([
    { name: "a tenant only its own bookings", scope: () => ({ tenantId: mine.tenantId }), visible: () => [mine.bookingId] },
    { name: "nothing without a tenant or user scope", scope: () => ({}), visible: () => [] },
    { name: "a guest only their own booking", scope: () => ({ userId: mine.guestId }), visible: () => [mine.bookingId] },
  ])("shows $name, even to an unfiltered query", async ({ scope, visible }) => {
    await expect(visibleIds(scope())).resolves.toEqual(visible());
  });

  it("does not let a tenant update another tenant's booking", async () => {
    const updated = await asApp({ tenantId: mine.tenantId }, async (c) =>
      (await c.query("UPDATE bookings SET status = 'cancelled' WHERE id = $1", [theirs.bookingId])).rowCount);

    expect(updated).toBe(0);
  });
});

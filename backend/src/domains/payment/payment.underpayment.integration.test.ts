import { describe, it, expect } from "@jest/globals";
import { randomUUID } from "crypto";
import { query, withTransaction } from "@booking/shared";
import { paymentService } from "./payment.service";
import { seedTenant, seedProperty, seedRoomType, seedUser, seedBooking } from "../../__tests__/integration/helpers/seeders";

describe("underpayment against a real database", () => {
  it("rolls the payment status and the outbox event back", async () => {
    const tenant = await seedTenant();
    const property = await seedProperty({ tenantId: tenant.id });
    const roomType = await seedRoomType({ propertyId: property.id, tenantId: tenant.id });
    const guest = await seedUser({ userType: "guest" });
    const booking = await seedBooking({
      tenantId: tenant.id, propertyId: property.id, roomTypeId: roomType.id, guestUserId: guest.id,
    });
    const reference = `tx-${randomUUID()}`;
    await query(
      `INSERT INTO payments (booking_id, tenant_id, guest_user_id, gateway, transaction_id, amount_ngn, idempotency_key)
       VALUES ($1, $2, $3, 'paystack', $4, 50000, $4)`,
      [booking.id, tenant.id, guest.id, reference],
    );

    await expect(
      withTransaction((client) =>
        paymentService.processWebhookSuccess(
          { transactionId: reference, amount: 100, gateway: "paystack" as never, rawPayload: {}, metadata: {} },
          client,
        )),
    ).rejects.toMatchObject({ statusCode: 400 });

    const [payment] = await query<{ status: string }>(`SELECT status FROM payments WHERE transaction_id = $1`, [reference]);
    const events = await query(`SELECT 1 FROM outbox_events WHERE payload->>'bookingId' = $1`, [booking.id]);
    expect(payment!.status).not.toBe("failed");
    expect(events).toHaveLength(0);
  });
});

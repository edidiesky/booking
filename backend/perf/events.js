/** Copies every domain event off the broker so it can be compared with the outbox. */
const amqp = require("amqplib");
const { Client } = require("pg");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function tap(bookingIds) {
  const ids = new Set(bookingIds);
  const received = new Set();
  const connection = await amqp.connect(process.env.RABBITMQ_URL);
  connection.on("error", () => {});
  const channel = await connection.createChannel();
  const { queue } = await channel.assertQueue("", { exclusive: true, autoDelete: true });
  for (const exchange of ["booking.events", "payment.events"]) {
    await channel.assertExchange(exchange, "topic", { durable: true });
    await channel.bindQueue(queue, exchange, "#");
  }
  await channel.consume(queue, (message) => {
    const body = JSON.parse(message.content.toString());
    if (ids.has(body.bookingId)) received.add(`${message.fields.routingKey}:${body.bookingId}`);
  }, { noAck: true });

  /** Waits for the outbox to drain, then returns what was written and what arrived. */
  return async function result() {
    const db = new Client({ connectionString: process.env.SEED_DATABASE_URL });
    await db.connect();
    const read = async () => (await db.query(
      `SELECT event_type, status, payload->>'bookingId' AS id FROM outbox_events WHERE payload->>'bookingId' = ANY($1)`,
      [bookingIds])).rows;
    let rows = await read();
    for (let i = 0; i < 60 && rows.some((r) => r.status === "pending"); i += 1) {
      await sleep(2000);
      rows = await read();
    }
    await sleep(1000);
    await db.end();
    await connection.close().catch(() => {});
    // Only events routed to the two exchanges this tap is bound to can be missed here.
    const tapped = /^(booking\.(created|confirmed|cancelled|checked_in|checked_out)|payment\.|escrow\.)/;
    return {
      written: rows.length,
      stuck: rows.filter((r) => r.status !== "processed").length,
      // Marked processed, yet the broker never delivered it.
      lost: rows.filter((r) => r.status === "processed" && tapped.test(r.event_type) && !received.has(`${r.event_type}:${r.id}`)).length,
    };
  };
}

module.exports = { tap };

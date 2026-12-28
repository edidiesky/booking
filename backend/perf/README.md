# Booking benchmarks

Needs k6, a migrated database, and the API running with Redis and RabbitMQ.
Use a disposable database: every run adds data.

```bash
cd backend
export SEED_DATABASE_URL=postgresql://postgres:...@localhost:5432/booking_platform
export JWT_SECRET=...            # same value as the API
export PAYSTACK_SECRET_KEY=...   # same value as the API
export RABBITMQ_URL=amqp://...    # same broker as the API
LABEL=smoke RUNS=1 DURATION=10s node perf/run.js     # check the setup first
LABEL=baseline node perf/run.js
```

Reading the results:

- A smoke run is good when create success is near 100% and confirmations match the number sent.
- Run the API with the restricted `booking_app` database role. A superuser skips RLS and changes what you measure.
- Numbers from one laptop are sandbox figures. Say so when you quote them.
- Keep the machine, VUs and duration identical for before and after.
- "events lost" means marked processed but never delivered. "stuck or dead" means still in the outbox.
- Late payment needs an expired hold and is covered by tests, not by load.

## Before and after

```bash
git worktree add ../booking-before 533d88d
cp -r backend/perf ../booking-before/backend/
cd ../booking-before/backend && npm ci      # start this API, then:
LABEL=before node perf/run.js
```

Stop it, start the current API, and run `LABEL=after node perf/run.js`. Same machine, same database settings.

## Broker outage

Run with `RUNS=1`. Stop RabbitMQ during the webhook phase, wait 60 seconds, start it
again and leave the API running. Read "events stuck or dead".

## PgBouncer

```bash
POOLED_URL=postgresql://booking_app:...@localhost:6432/booking_platform node perf/verify/pgbouncer.js
```

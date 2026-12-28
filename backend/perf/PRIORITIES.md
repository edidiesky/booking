# What to prioritise

The tiers come from reading the code. The test results should confirm or reorder them.

| Priority | Path | Why | What must hold |
|---|---|---|---|
| P0 | Payment webhook → confirm booking | Money is already captured | No paid-but-unconfirmed, no lost events |
| P0 | Create booking | Concurrency on scarce stock | Zero oversold |
| P0 | Cancel, payment initialise | Refunds and charges | No double refund or charge (tests, not load) |
| P1 | Search, availability, property detail, storefront by host | Most of the traffic (assumed) | p95 under 300 ms |
| P1 | Login, refresh, `me` | Every signed-in request depends on them | Low error rate |
| P2 | Dashboards, reports, exports, campaigns | Few users, tolerant of delay | Must not starve P0 and P1 |

## Running

Needs k6, the migrated database, Redis, RabbitMQ and the API. Variables are in README.md.

```bash
SCALE=0.05 RATE=5 node perf/profiles.js load   # smoke: under a minute
node perf/profiles.js load                     # about 13 min: normal traffic
node perf/profiles.js stress                   # about 19 min: 1x to 5x, find the knee
node perf/profiles.js spike                    # about 6 min: 10x burst, then recovery
node perf/profiles.js soak                     # about 2 h: leaks and slow growth
```

`soak` covers "strain": sustained pressure over a long time.

## Reading a result

1. Correctness first. Any oversold room, paid-but-unconfirmed booking or lost event outranks latency.
2. Then dropped iterations: the load generator or the API could not keep up, so latency is understated.
3. Then P0 p99, then P1 p95.
4. High lock waits point at the room-type lock; many active connections point at the pool (20 per process).

## Talking points (fill from your runs)

- "At __ requests per second, booking p95 was __ ms with __ oversold rooms."
- "The first thing to degrade was __, at __x normal load, because __."
- "After a 10x spike, latency returned to normal in __."
- "I fixed __, and p95 went from __ to __ under the same test."

Say where it ran. Laptop numbers are sandbox numbers.

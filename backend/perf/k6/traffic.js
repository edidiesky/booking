/**
 * One weighted traffic mix, four shapes. PROFILE=load|stress|spike|soak
 * RATE is the normal requests per second. SCALE shortens every stage (0.1 for a smoke run).
 * Payment initialisation is left out: it calls the real gateway.
 */
import http from "k6/http";
import crypto from "k6/crypto";
import exec from "k6/execution";
import { check } from "k6";
import { BASE_URL, fixtures, book, summary } from "./common.js";

const PROFILE = __ENV.PROFILE || "load";
const RATE = Number(__ENV.RATE || 50);
const SCALE = Number(__ENV.SCALE || 1);
const secs = (s) => `${Math.max(1, Math.round(s * SCALE))}s`;
const stage = (multiple, seconds) => ({ target: Math.max(1, Math.round(RATE * multiple)), duration: secs(seconds) });

const SHAPES = {
  load: [stage(1, 120), stage(1, 600), stage(0.1, 60)],
  stress: [1, 2, 3, 4, 5].flatMap((m) => [stage(m, 30), stage(m, 180)]).concat(stage(0.1, 60)),
  spike: [stage(1, 120), stage(10, 10), stage(10, 60), stage(1, 10), stage(1, 180)],
  soak: [stage(0.8, 120), stage(0.8, 7200), stage(0.1, 60)],
};
const stages = SHAPES[PROFILE];
if (!stages) throw new Error(`Unknown PROFILE ${PROFILE}`);
const total = stages.reduce((sum, s) => sum + parseInt(s.duration, 10), 0);

const get = (path, name, tier) => http.get(`${BASE_URL}${path}`, { tags: { name, tier } });
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// [weight, request]. Weights are an assumption: replace them with real traffic shares.
const MIX = [
  [35, () => get("/api/v1/properties-search?page=1&limit=20", "search", "hot")],
  [10, () => get("/api/v1/properties", "property_list", "hot")],
  [20, () => get(`/api/v1/properties/${fixtures.propertyId}`, "property_detail", "hot")],
  [25, () => get(`/api/v1/properties/room-types/${pick(fixtures.spread)}/availability?checkIn=${fixtures.checkIn}&checkOut=${fixtures.checkOut}`, "availability", "hot")],
  [10, () => book(pick(fixtures.spread), pick(fixtures.guests), { name: "booking_create", tier: "critical" })],
];
if (__ENV.STOREFRONT_HOST) {
  MIX.push([15, () => get(`/api/v1/storefront/by-host?host=${__ENV.STOREFRONT_HOST}`, "storefront", "hot")]);
}
const weightSum = MIX.reduce((sum, [w]) => sum + w, 0);

const arrival = (executorStages, fn, preAllocatedVUs) => ({
  executor: "ramping-arrival-rate",
  startRate: 1,
  timeUnit: "1s",
  preAllocatedVUs,
  maxVUs: preAllocatedVUs * 10,
  stages: executorStages,
  exec: fn,
});

const thresholds = { dropped_iterations: ["count<1"], "checks{tier:critical}": ["rate>0.999"] };
for (const name of ["search", "property_list", "property_detail", "availability", "booking_create", "webhook"]) {
  const critical = name === "booking_create" || name === "webhook";
  thresholds[`http_req_duration{name:${name}}`] = [critical ? "p(95)<800" : "p(95)<300"];
  thresholds[`http_req_failed{name:${name}}`] = [critical ? "rate<0.001" : "rate<0.01"];
}

export const options = {
  summaryTrendStats: ["med", "p(95)", "p(99)", "max"],
  thresholds,
  scenarios: {
    mix: arrival(stages, "traffic", Math.max(20, RATE)),
    webhooks: arrival(stages.map((s) => ({ ...s, target: Math.max(1, Math.round(s.target * 0.03)) })), "webhook", 20),
    // 50 guests want one room, in the middle of whatever the profile is doing.
    race: { executor: "per-vu-iterations", vus: 50, iterations: 1, startTime: `${Math.round(total / 2)}s`, exec: "race" },
  },
};

export function traffic() {
  let n = Math.random() * weightSum;
  const [, request] = MIX.find(([w]) => (n -= w) < 0) || MIX[0];
  const res = request();
  const name = res.request.url.includes("/bookings") ? "critical" : "hot";
  check(res, { "status is 2xx": (r) => r.status >= 200 && r.status < 300 }, { tier: name });
}

export function webhook() {
  const payment = fixtures.pending[exec.scenario.iterationInTest];
  if (!payment) return; // every seeded payment has been used
  const body = JSON.stringify({
    event: "charge.success",
    data: { reference: payment.reference, amount: payment.amountKobo, status: "success" },
  });
  const res = http.post(`${BASE_URL}/api/v1/webhooks/paystack`, body, {
    tags: { name: "webhook", tier: "critical" },
    headers: {
      "Content-Type": "application/json",
      "x-paystack-signature": crypto.hmac("sha512", __ENV.PAYSTACK_SECRET_KEY, body, "hex"),
    },
  });
  check(res, { "status is 2xx": (r) => r.status === 200 }, { tier: "critical" });
}

export function race() {
  book(fixtures.raceRoom, fixtures.guests[__VU % fixtures.guests.length], { name: "race", tier: "race" });
}

export const handleSummary = summary;

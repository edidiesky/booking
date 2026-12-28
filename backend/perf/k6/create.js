/** Uncontended booking creation: latency and throughput. */
import { check } from "k6";
import { book, fixtures, summary } from "./common.js";

export const options = {
  summaryTrendStats: ["med", "p(95)", "p(99)", "max"],
  scenarios: { create: { executor: "constant-vus", vus: Number(__ENV.VUS || 20), duration: __ENV.DURATION || "60s" } },
  thresholds: { checks: ["rate>0.99"] },
};

export default function () {
  const n = __VU * 1000 + __ITER;
  const res = book(fixtures.spread[n % fixtures.spread.length], fixtures.guests[n % fixtures.guests.length]);
  check(res, { "created (201)": (r) => r.status === 201 });
}

export const handleSummary = summary;

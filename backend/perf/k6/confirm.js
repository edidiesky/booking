/**
 * Signed Paystack webhooks for pre-seeded pending payments.
 * Older commits answer 200 even when processing fails, so run.js counts the
 * real outcome in the database rather than trusting the HTTP status.
 */
import http from "k6/http";
import crypto from "k6/crypto";
import exec from "k6/execution";
import { BASE_URL, fixtures, summary } from "./common.js";

export const options = {
  summaryTrendStats: ["med", "p(95)", "p(99)", "max"],
  scenarios: {
    confirm: {
      executor: "shared-iterations",
      vus: Number(__ENV.VUS || 20),
      iterations: fixtures.pending.length,
      maxDuration: "5m",
    },
  },
};

export default function () {
  const payment = fixtures.pending[exec.scenario.iterationInTest];
  const body = JSON.stringify({
    event: "charge.success",
    data: { reference: payment.reference, amount: payment.amountKobo, status: "success" },
  });
  http.post(`${BASE_URL}/api/v1/webhooks/paystack`, body, {
    headers: {
      "Content-Type": "application/json",
      "x-paystack-signature": crypto.hmac("sha512", __ENV.PAYSTACK_SECRET_KEY, body, "hex"),
    },
  });
}

export const handleSummary = summary;

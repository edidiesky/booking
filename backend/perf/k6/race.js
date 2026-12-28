/** 50 guests ask for the last room at the same moment. */
import { Counter } from "k6/metrics";
import { book, fixtures, summary } from "./common.js";

const created = new Counter("race_created");
const conflict = new Counter("race_conflict");
const unexpected = new Counter("race_unexpected");

export const options = {
  scenarios: { race: { executor: "per-vu-iterations", vus: 50, iterations: 1 } },
};

export default function () {
  const res = book(fixtures.raceRoom, fixtures.guests[__VU % fixtures.guests.length]);
  if (res.status === 201) created.add(1);
  else if (res.status === 409) conflict.add(1);
  else unexpected.add(1);
}

export const handleSummary = summary;

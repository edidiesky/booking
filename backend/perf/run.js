/** Runs every scenario RUNS times on fresh data and writes out/results-<label>.md. */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { verify } = require("./verify");
const { tap } = require("./events");

const RUNS = Number(process.env.RUNS || 3);
const LABEL = process.env.LABEL;
const OUT = path.join(__dirname, "out");

const node = (file) => execFileSync(process.execPath, [path.join(__dirname, file)], { stdio: "inherit" });

function k6(script, name) {
  const file = path.join(OUT, `${name}.json`);
  fs.rmSync(file, { force: true });
  try {
    execFileSync("k6", ["run", "--quiet", "-e", `OUT=${file}`, path.join(__dirname, "k6", script)], { stdio: "inherit" });
  } catch (err) {
    if (err.status !== 99) throw err; // 99 = threshold failed; keep the numbers
    console.warn(`Threshold failed in ${script}`);
  }
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

const median = (values) => {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

const commit = () => {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"]).toString().trim();
  } catch {
    return "unknown";
  }
};

async function main() {
  if (!LABEL) throw new Error("Set LABEL, for example LABEL=baseline-laptop.");
  if (!process.env.RABBITMQ_URL) throw new Error("RABBITMQ_URL is required to count events.");
  if (!process.env.PAYSTACK_SECRET_KEY) throw new Error("PAYSTACK_SECRET_KEY must match the running API.");
  fs.mkdirSync(OUT, { recursive: true });

  const rows = [];
  for (let run = 1; run <= RUNS; run += 1) {
    console.log(`\n=== run ${run}/${RUNS} ===`);
    node("seed.js");
    const create = k6("create.js", "create");
    const race = k6("race.js", "race");
    const fixtures = JSON.parse(fs.readFileSync(path.join(OUT, "fixtures.json"), "utf8"));
    const events = await tap(fixtures.pending.map((p) => p.bookingId));
    const confirm = k6("confirm.js", "confirm");
    const delivered = await events();
    const db = await verify();
    rows.push({
      "create p50 ms": create.http_req_duration.values.med,
      "create p95 ms": create.http_req_duration.values["p(95)"],
      "create p99 ms": create.http_req_duration.values["p(99)"],
      "create req/s": create.http_reqs.values.rate,
      "create success %": create.checks.values.rate * 100,
      "webhook p95 ms": confirm.http_req_duration.values["p(95)"],
      "race: 201s of 50": race.race_created ? race.race_created.values.count : 0,
      "race: unexpected": race.race_unexpected ? race.race_unexpected.values.count : 0,
      "oversold rooms": db.oversoldRooms,
      [`confirmed of ${db.confirmationsSent}`]: db.confirmed,
      "paid but unconfirmed": db.paidButUnconfirmed,
      "negative calendar rows": db.negativeCalendarRows,
      "events written": delivered.written,
      "events stuck or dead": delivered.stuck,
      "events lost": delivered.lost,
    });
  }

  const fmt = (n) => Number(n.toFixed(1)).toString();
  const lines = [
    `# Booking performance: ${LABEL}`,
    "",
    `- Date: ${new Date().toISOString()}`,
    `- Commit: ${commit()}`,
    `- Load generator: ${os.cpus().length} x ${os.cpus()[0].model}, ${Math.round(os.totalmem() / 2 ** 30)} GB, Node ${process.version}`,
    `- VUs: ${process.env.VUS || 20}, create duration: ${process.env.DURATION || "60s"}, runs: ${RUNS}`,
    "",
    "| Metric | Median | Min | Max |",
    "|---|---|---|---|",
    ...Object.keys(rows[0]).map((key) => {
      const values = rows.map((r) => r[key]);
      return `| ${key} | ${fmt(median(values))} | ${fmt(Math.min(...values))} | ${fmt(Math.max(...values))} |`;
    }),
  ];
  fs.writeFileSync(path.join(OUT, `results-${LABEL}.md`), `${lines.join("\n")}\n`);
  console.log(lines.join("\n"));
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

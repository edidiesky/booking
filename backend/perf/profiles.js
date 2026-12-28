/** Runs one traffic profile and reports latency, errors, database pressure and correctness. */
const fs = require("fs");
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const { Client } = require("pg");
const { tap } = require("./events");
const { verify } = require("./verify");

const PROFILE = process.argv[2] || "load";
const OUT = path.join(__dirname, "out");

/** Asynchronous, so the event tap and the database sampler keep running. */
const run = (command, args, env) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", env: { ...process.env, ...env } });
    child.on("error", reject);
    child.on("exit", (code) => resolve(code));
  });

async function sampleDatabase() {
  const db = new Client({ connectionString: process.env.SEED_DATABASE_URL });
  await db.connect();
  const peak = { active: 0, lockWaits: 0 };
  const timer = setInterval(async () => {
    const { rows } = await db.query(
      `SELECT COUNT(*) FILTER (WHERE state = 'active') AS active,
              COUNT(*) FILTER (WHERE wait_event_type = 'Lock') AS waiting
         FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()`,
    );
    peak.active = Math.max(peak.active, Number(rows[0].active));
    peak.lockWaits = Math.max(peak.lockWaits, Number(rows[0].waiting));
  }, 2000);
  return async () => {
    clearInterval(timer);
    await db.end();
    return peak;
  };
}

async function main() {
  for (const name of ["SEED_DATABASE_URL", "JWT_SECRET", "PAYSTACK_SECRET_KEY", "RABBITMQ_URL"]) {
    if (!process.env[name]) throw new Error(`${name} is required.`);
  }
  if ((await run(process.execPath, [path.join(__dirname, "seed.js")], { CONFIRMATIONS: process.env.CONFIRMATIONS || "2000" })) !== 0) {
    throw new Error("Seeding failed.");
  }
  const fixtures = JSON.parse(fs.readFileSync(path.join(OUT, "fixtures.json"), "utf8"));
  const events = await tap(fixtures.pending.map((p) => p.bookingId));
  const database = await sampleDatabase();

  const summaryFile = path.join(OUT, `${PROFILE}.json`);
  fs.rmSync(summaryFile, { force: true });
  const code = await run("k6", ["run", "--quiet", "-e", `PROFILE=${PROFILE}`, "-e", `OUT=${summaryFile}`, path.join(__dirname, "k6", "traffic.js")]);
  if (code !== 0 && code !== 99) throw new Error(`k6 exited with ${code}`);

  const peak = await database();
  const delivered = await events();
  const db = await verify();
  // k6 reports per-tag values only for metrics named in a threshold.
  const metrics = JSON.parse(fs.readFileSync(summaryFile, "utf8"));
  const ms = (v) => (v === undefined ? "-" : v.toFixed(0));
  let commit = "unknown";
  try {
    commit = execFileSync("git", ["rev-parse", "--short", "HEAD"]).toString().trim();
  } catch {}

  const rows = ["search", "property_list", "property_detail", "availability", "booking_create", "webhook"].map((name) => {
    const d = metrics[`http_req_duration{name:${name}}`]?.values ?? {};
    const failed = metrics[`http_req_failed{name:${name}}`]?.values.rate ?? 0;
    return `| ${name} | ${ms(d.med)} | ${ms(d["p(95)"])} | ${ms(d["p(99)"])} | ${(failed * 100).toFixed(2)} |`;
  });
  const report = [
    `# ${PROFILE} test`,
    "",
    `Commit ${commit}, ${new Date().toISOString()}, RATE=${process.env.RATE || 50}, SCALE=${process.env.SCALE || 1}`,
    `Thresholds: ${code === 99 ? "FAILED" : "passed"}`,
    "",
    "| Path | p50 ms | p95 ms | p99 ms | failed % |",
    "|---|---|---|---|---|",
    ...rows,
    "",
    `- Requests per second (average): ${metrics.http_reqs.values.rate.toFixed(1)}`,
    `- Dropped iterations: ${metrics.dropped_iterations?.values.count ?? 0}`,
    `- Peak active DB connections: ${peak.active}, peak waiting on a lock: ${peak.lockWaits}`,
    `- Race for one room: ${db.raceBookings} booked, ${db.oversoldRooms} oversold`,
    `- Paid but unconfirmed: ${db.paidButUnconfirmed}; negative calendar rows: ${db.negativeCalendarRows}`,
    `- Events written ${delivered.written}, stuck ${delivered.stuck}, lost ${delivered.lost}`,
    "",
  ].join("\n");
  fs.writeFileSync(path.join(OUT, `${PROFILE}-${commit}.md`), report);
  console.log(report);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

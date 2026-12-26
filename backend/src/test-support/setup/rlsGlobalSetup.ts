import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";

/**
 * A throwaway database prepared the way the server prepares it: migrated as the
 * owner, then used at runtime as booking_app, which row level security binds.
 */
export default async function globalSetup(): Promise<void> {
  const container: StartedPostgreSqlContainer = await new PostgreSqlContainer("postgres:16-alpine").start();
  const ownerUrl = container.getConnectionUri();
  const appUrl = new URL(ownerUrl);
  appUrl.username = "booking_app";
  appUrl.password = "app-test-password";

  Object.assign(process.env, {
    NODE_ENV: "test",
    DATABASE_URL: ownerUrl,
    MIGRATION_DATABASE_URL: ownerUrl,
    ADMIN_DATABASE_URL: ownerUrl,
    APP_DB_PASSWORD: "app-test-password",
    WORKER_DB_PASSWORD: "worker-test-password",
  });

  const { ensureRoles } = await import("../../migrations/ensureRoles");
  const { runMigrations } = await import("../../migrations/runner");
  await ensureRoles();
  await runMigrations();
  await ensureRoles(); // grants on the tables the migrations just created

  process.env["OWNER_DATABASE_URL"] = ownerUrl;
  process.env["DATABASE_URL"] = appUrl.toString();
  (global as Record<string, unknown>)["__PG_CONTAINER__"] = container;
}

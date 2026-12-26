import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";

export default async function globalTeardown(): Promise<void> {
  const container = (global as Record<string, unknown>)["__PG_CONTAINER__"] as StartedPostgreSqlContainer | undefined;
  await container?.stop();
}

import { Pool } from "pg";
import logger from "../utils/logger";

/**
 * Idempotent. Must run with a connection that can CREATE ROLE
 * (MIGRATION_DATABASE_URL or ADMIN_DATABASE_URL = Postgres owner).
 *
 * PostgreSQL 16 / RDS notes:
 *   - ALTER ROLE on another role requires ADMIN OPTION on that role.
 *   - Altering ANY role that has BYPASSRLS (even just its password)
 *     requires the executing role to have BYPASSRLS too. On RDS the
 *     `postgres` user is NOSUPERUSER and lacks BYPASSRLS, so ALTER on
 *     booking_worker will fail once it exists.
 *   - Therefore: booking_worker is only CREATEd with BYPASSRLS. If it
 *     already exists we try a password sync, but a permission failure
 *     is logged as a notice and does not abort bootstrap.
 */
export async function ensureRoles(): Promise<void> {
  const url =
    process.env.ADMIN_DATABASE_URL ??
    process.env.MIGRATION_DATABASE_URL ??
    process.env.DATABASE_URL;

  if (!url) {
    throw new Error("ADMIN_DATABASE_URL or MIGRATION_DATABASE_URL is required to ensure roles");
  }

  const appPassword = process.env.APP_DB_PASSWORD;
  const workerPassword = process.env.WORKER_DB_PASSWORD;

  if (!appPassword || !workerPassword) {
    throw new Error("APP_DB_PASSWORD and WORKER_DB_PASSWORD must be set");
  }

  
  const esc = (s: string) => s.replace(/'/g, "''");

  const pool = new Pool({ connectionString: url });
  const client = await pool.connect();

  try {
    // 1. PG16: grant ourselves ADMIN OPTION on pre-existing roles
    await client.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'booking_app') THEN
          BEGIN
            GRANT booking_app TO current_user WITH ADMIN OPTION;
          EXCEPTION WHEN insufficient_privilege THEN
            RAISE NOTICE 'could not grant ADMIN OPTION on booking_app to %', current_user;
          END;
        END IF;

        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'booking_worker') THEN
          BEGIN
            GRANT booking_worker TO current_user WITH ADMIN OPTION;
          EXCEPTION WHEN insufficient_privilege THEN
            RAISE NOTICE 'could not grant ADMIN OPTION on booking_worker to %', current_user;
          END;
        END IF;
      END $$;
    `);

    // 2. Create or update the application roles.
    await client.query(`
      DO $$
      BEGIN
        -- booking_app (NOBYPASSRLS): safe to ALTER.
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'booking_app') THEN
          CREATE ROLE booking_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS
            PASSWORD '${esc(appPassword)}';
        ELSE
          BEGIN
            ALTER ROLE booking_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS
              PASSWORD '${esc(appPassword)}';
          EXCEPTION WHEN insufficient_privilege THEN
            RAISE NOTICE 'skipping ALTER ROLE booking_app (insufficient privilege)';
          END;
        END IF;

        -- booking_worker (BYPASSRLS): created with BYPASSRLS, never
        -- altered in a way that requires it. Password sync is best-effort.
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'booking_worker') THEN
          CREATE ROLE booking_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE BYPASSRLS
            PASSWORD '${esc(workerPassword)}';
        ELSE
          BEGIN
            ALTER ROLE booking_worker PASSWORD '${esc(workerPassword)}';
          EXCEPTION WHEN insufficient_privilege THEN
            RAISE NOTICE 'skipping password sync for booking_worker (needs BYPASSRLS)';
          END;
        END IF;
      END $$;
    `);

    // 3. Database / schema / table / sequence / function privileges.
    //    GRANT ... ON DATABASE current_database() is not valid SQL, so
    //    build the statement dynamically.
    await client
      .query(`
        DO $$
        BEGIN
          EXECUTE format(
            'GRANT CONNECT ON DATABASE %I TO booking_app, booking_worker',
            current_database()
          );
        EXCEPTION WHEN insufficient_privilege THEN
          RAISE NOTICE 'could not GRANT CONNECT (already granted or restricted)';
        END $$;
      `)
      .catch(() => {
        // some managed providers restrict GRANT CONNECT; ignore
      });

    await client.query(`
      GRANT USAGE ON SCHEMA public TO booking_app, booking_worker;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO booking_app, booking_worker;
      GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO booking_app, booking_worker;

      ALTER DEFAULT PRIVILEGES IN SCHEMA public
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO booking_app, booking_worker;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public
        GRANT USAGE, SELECT ON SEQUENCES TO booking_app, booking_worker;

      CREATE SCHEMA IF NOT EXISTS app;
      GRANT USAGE ON SCHEMA app TO booking_app, booking_worker;
      GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO booking_app, booking_worker;
      ALTER DEFAULT PRIVILEGES IN SCHEMA app
        GRANT EXECUTE ON FUNCTIONS TO booking_app, booking_worker;
    `);

    // 4. Append-only audit_events.
    await client.query(`
      DO $$
      BEGIN
        IF to_regclass('public.audit_events') IS NOT NULL THEN
          REVOKE UPDATE, DELETE ON public.audit_events FROM booking_app, booking_worker;
        END IF;
      END $$;
    `);

    logger.info("roles_ensured", {
      event: "roles_ensured",
      roles: ["booking_app", "booking_worker"],
    });
  } finally {
    client.release();
    await pool.end();
  }
}
// import { Pool } from "pg";
// import logger from "../utils/logger";

// /**
//  * Idempotent. Must run with a connection that can CREATE ROLE
//  * (MIGRATION_DATABASE_URL or ADMIN_DATABASE_URL = Postgres owner).
//  *
//  * PostgreSQL 16 note:
//  *   Since PG16, ALTER ROLE on another role requires the ADMIN OPTION
//  *   on that role, not just CREATEROLE. On RDS the master user has
//  *   CREATEROLE but not SUPERUSER, so if the roles were created by a
//  *   different user (e.g. the old booking_admin), the master user must
//  *   grant itself ADMIN OPTION before it can ALTER ROLE.
//  */
// export async function ensureRoles(): Promise<void> {
//   const url =
//     process.env.ADMIN_DATABASE_URL ??
//     process.env.MIGRATION_DATABASE_URL ??
//     process.env.DATABASE_URL;

//   if (!url) {
//     throw new Error("ADMIN_DATABASE_URL or MIGRATION_DATABASE_URL is required to ensure roles");
//   }

//   const appPassword = process.env.APP_DB_PASSWORD;
//   const workerPassword = process.env.WORKER_DB_PASSWORD;

//   if (!appPassword || !workerPassword) {
//     throw new Error("APP_DB_PASSWORD and WORKER_DB_PASSWORD must be set");
//   }

//   const pool = new Pool({ connectionString: url });
//   const client = await pool.connect();

//   try {

//     // 1. PG16: grant ourselves ADMIN OPTION on pre-existing roles.
//     //    Wrapped in a DO block so a missing role or missing privilege
//     //    does not abort the whole transaction. If the role does not
//     //    exist yet, the CREATE ROLE branch below will create it and
//     //    the creator automatically gets ADMIN OPTION.

//     await client.query(`
//       DO $$
//       BEGIN
//         IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'booking_app') THEN
//           BEGIN
//             GRANT booking_app TO current_user WITH ADMIN OPTION;
//           EXCEPTION WHEN insufficient_privilege THEN
//             RAISE NOTICE 'could not grant ADMIN OPTION on booking_app to %', current_user;
//           END;
//         END IF;

//         IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'booking_worker') THEN
//           BEGIN
//             GRANT booking_worker TO current_user WITH ADMIN OPTION;
//           EXCEPTION WHEN insufficient_privilege THEN
//             RAISE NOTICE 'could not grant ADMIN OPTION on booking_worker to %', current_user;
//           END;
//         END IF;
//       END $$;
//     `);


//     // 2. Create or update the application roles.

//     await client.query(`
//       DO $$
//       BEGIN
//         IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'booking_app') THEN
//           CREATE ROLE booking_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS
//             PASSWORD '${appPassword.replace(/'/g, "''")}';
//         ELSE
//           ALTER ROLE booking_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS
//             PASSWORD '${appPassword.replace(/'/g, "''")}';
//         END IF;

//         IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'booking_worker') THEN
//           CREATE ROLE booking_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE BYPASSRLS
//             PASSWORD '${workerPassword.replace(/'/g, "''")}';
//         ELSE
//           ALTER ROLE booking_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE BYPASSRLS
//             PASSWORD '${workerPassword.replace(/'/g, "''")}';
//         END IF;
//       END $$;
//     `);


//     // 3. Database / schema / table / sequence / function privileges.

//     await client.query(`
//       GRANT CONNECT ON DATABASE current_database() TO booking_app, booking_worker;
//     `).catch(() => {
//       // some managed providers restrict GRANT CONNECT; ignore if already granted
//     });

//     await client.query(`
//       GRANT USAGE ON SCHEMA public TO booking_app, booking_worker;
//       GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO booking_app, booking_worker;
//       GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO booking_app, booking_worker;

//       ALTER DEFAULT PRIVILEGES IN SCHEMA public
//         GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO booking_app, booking_worker;
//       ALTER DEFAULT PRIVILEGES IN SCHEMA public
//         GRANT USAGE, SELECT ON SEQUENCES TO booking_app, booking_worker;

//       CREATE SCHEMA IF NOT EXISTS app;
//       GRANT USAGE ON SCHEMA app TO booking_app, booking_worker;
//       GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO booking_app, booking_worker;
//       ALTER DEFAULT PRIVILEGES IN SCHEMA app
//         GRANT EXECUTE ON FUNCTIONS TO booking_app, booking_worker;
//     `);


//     // 4. Append-only audit_events.

//     await client.query(`
//       DO $$
//       BEGIN
//         IF to_regclass('public.audit_events') IS NOT NULL THEN
//           REVOKE UPDATE, DELETE ON public.audit_events FROM booking_app, booking_worker;
//         END IF;
//       END $$;
//     `);

//     logger.info("roles_ensured", {
//       event: "roles_ensured",
//       roles: ["booking_app", "booking_worker"],
//     });
//   } finally {
//     client.release();
//     await pool.end();
//   }
// }


import { Pool } from "pg";
import logger from "../utils/logger";

/**
 * Idempotent. Must run with a connection that can CREATE ROLE
 * (MIGRATION_DATABASE_URL or ADMIN_DATABASE_URL = Postgres owner).
 *
 * PostgreSQL 16 note:
 *   - ALTER ROLE requires ADMIN OPTION on the target role.
 *   - Setting BYPASSRLS on another role requires BYPASSRLS on the
 *     executing role. On RDS, `postgres` is NOSUPERUSER and lacks
 *     BYPASSRLS, so we set BYPASSRLS only at CREATE ROLE time and
 *     never try to change it on an existing role.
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

  const pool = new Pool({ connectionString: url });
  const client = await pool.connect();

  try {
    // 1. PG16: grant ourselves ADMIN OPTION on pre-existing roles.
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
    //    BYPASSRLS is set only at CREATE ROLE time. On ALTER ROLE we
    //    omit it because RDS' `postgres` user lacks BYPASSRLS and
    //    cannot grant it to another role.
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'booking_app') THEN
          CREATE ROLE booking_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS
            PASSWORD '${appPassword.replace(/'/g, "''")}';
        ELSE
          ALTER ROLE booking_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS
            PASSWORD '${appPassword.replace(/'/g, "''")}';
        END IF;

        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'booking_worker') THEN
          CREATE ROLE booking_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE BYPASSRLS
            PASSWORD '${workerPassword.replace(/'/g, "''")}';
        ELSE
          ALTER ROLE booking_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
            PASSWORD '${workerPassword.replace(/'/g, "''")}';
        END IF;
      END $$;
    `);

    // 3. Database / schema / table / sequence / function privileges.
    await client.query(`
      GRANT CONNECT ON DATABASE current_database() TO booking_app, booking_worker;
    `).catch(() => {
      // some managed providers restrict GRANT CONNECT; ignore if already granted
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
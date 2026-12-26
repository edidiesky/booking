import { PoolClient } from "pg";
import { query, queryOne } from "@booking/shared";
import { UserType, UserStatus } from "../../types";
import { trackError } from "../../utils/metrics";

export interface User {
  id: string;
  email: string;
  phone?: string;
  password_hash: string;
  first_name?: string;
  last_name?: string;
  profile_image?: string;
  user_type: UserType;
  tenant_id?: string;
  status: UserStatus;
  is_email_verified: boolean;
  is_phone_verified: boolean;
  two_factor_enabled: boolean;
  login_with_pin_enabled: boolean;
  country_code?: string;
  pin_hash?: string;
  last_active_at?: Date;
  created_at: Date;
  updated_at: Date;
  google_id?: string;
  two_factor_secret?: string | null;
  two_factor_backup_codes?: string[] | null;
}

export type UserWithoutHash = Omit<User, "password_hash" | "pin_hash">;

const SELECT_WITHOUT_HASH = `
  id, email, phone, first_name, last_name, profile_image,
  user_type, tenant_id, status, is_email_verified, is_phone_verified,
  two_factor_enabled, login_with_pin_enabled, country_code,
  last_active_at, created_at, updated_at
`;

export class UserRepository {
  /**
   * @description Find by email
   * @param {string} email - Email
   * @param {PoolClient} [client] - Client
   * @returns {Promise<User | null>} The query result
   */
  async findByEmail(email: string, client?: PoolClient): Promise<User | null> {
    const sql = `SELECT * FROM users WHERE email = lower(trim($1)) LIMIT 1`;
    if (client) {
      return (
        ((await client.query(sql, [email])).rows[0] as User | null) ?? null
      );
    }
    return queryOne<User>(sql, [email]);
  }

  /**
   * @description Find by id
   * @param {string} id - Id
   * @returns {Promise<UserWithoutHash | null>} The query result
   */
  async findById(id: string): Promise<UserWithoutHash | null> {
    return queryOne<UserWithoutHash>(
      `SELECT ${SELECT_WITHOUT_HASH} FROM users WHERE id = $1`,
      [id],
    );
  }

  /**
   * @description Find by id with secrets
   * @param {string} id - Id
   * @returns {Promise<User | null>} The query result
   */
  async findByIdWithSecrets(id: string): Promise<User | null> {
    return queryOne<User>(`SELECT * FROM users WHERE id = $1`, [id]);
  }

  /**
   * @description Create user
   * @param {object} data - Data
   * @param {PoolClient} [client] - Client
   * @returns {Promise<UserWithoutHash>} The query result
   */
  async create(
    data: {
      email: string;
      passwordHash: string;
      userType: UserType;
      firstName?: string;
      lastName?: string;
      phone?: string;
      tenantId?: string;
    },
    client?: PoolClient,
  ): Promise<UserWithoutHash> {
    const sql = `
      INSERT INTO users (email, password_hash, user_type, first_name, last_name, phone, tenant_id, is_email_verified)
      VALUES (lower(trim($1)), $2, $3, $4, $5, $6, $7, false)
      RETURNING ${SELECT_WITHOUT_HASH}`;
    const params = [
      data.email,
      data.passwordHash,
      data.userType,
      data.firstName ?? null,
      data.lastName ?? null,
      data.phone ?? null,
      data.tenantId ?? null,
    ];

    try {
      if (client) {
        return (await client.query(sql, params)).rows[0] as UserWithoutHash;
      }
      return (await queryOne<UserWithoutHash>(sql, params))!;
    } catch (err) {
      trackError("user_create_failed", "user_repository", "high");
      throw err;
    }
  }

  /**
   * @description Update by id
   * @param {string} id - Id
   * @param {object} update - Update
   * @param {PoolClient} [client] - Client
   * @returns {Promise<UserWithoutHash | null>} The query result
   */
  async updateById(
    id: string,
    update: Partial<
      Pick<
        User,
        | "status"
        | "is_email_verified"
        | "first_name"
        | "last_name"
        | "phone"
        | "profile_image"
        | "last_active_at"
        | "tenant_id"
        | "is_phone_verified"
        | "two_factor_enabled"
        | "pin_hash"
        | "login_with_pin_enabled"
        | "country_code"
        | "two_factor_secret"
        | "two_factor_backup_codes"
        | "google_id"
      >
    >,
    client?: PoolClient,
  ): Promise<UserWithoutHash | null> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    for (const [key, val] of Object.entries(update)) {
      if (val !== undefined) {
        fields.push(`${key} = $${idx++}`);
        values.push(val);
      }
    }
    if (!fields.length) return null;
    fields.push("updated_at = now()");
    values.push(id);

    const sql = `UPDATE users SET ${fields.join(", ")} WHERE id = $${idx}
                 RETURNING ${SELECT_WITHOUT_HASH}`;

    if (client)
      return (
        ((await client.query(sql, values)).rows[0] as UserWithoutHash | null) ??
        null
      );
    return queryOne<UserWithoutHash>(sql, values);
  }

  /**
   * @description Update password hash
   * @param {string} id - Id
   * @param {string} passwordHash - Password hash
   * @param {PoolClient} [client] - Client
   * @returns {Promise<void>} Nothing
   */
  async updatePasswordHash(
    id: string,
    passwordHash: string,
    client?: PoolClient,
  ): Promise<void> {
    if (client) {
      await client.query(
        `UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2`,
        [passwordHash, id],
      );
    } else {
      await query(
        `UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2`,
        [passwordHash, id],
      );
    }
  }

  /**
   * @description Email exists
   * @param {string} email - Email
   * @returns {Promise<boolean>} The query result
   */
  async emailExists(email: string): Promise<boolean> {
    const row = await queryOne<{ count: string }>(
      `SELECT COUNT(*) AS count FROM users WHERE email = lower(trim($1))`,
      [email],
    );
    return parseInt(row?.count ?? "0", 10) > 0;
  }

  /**
   * @description Find by google id
   * @param {string} googleId - Google id
   * @returns {Promise<User | null>} The query result
   */
  async findByGoogleId(googleId: string): Promise<User | null> {
    return queryOne<User>(`SELECT * FROM users WHERE google_id = $1`, [
      googleId,
    ]);
  }

  /**
   * @description List by type
   * @param {UserType} userType - User type
   * @param {unknown} [page] - Page
   * @param {unknown} [limit] - Limit
   * @returns {Promise<User[]>} The query result
   */
  async listByType(userType: UserType, page = 1, limit = 20): Promise<User[]> {
    const offset = (page - 1) * limit;
    return query<User>(
      `SELECT * FROM users WHERE user_type = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [userType, limit, offset],
    );
  }

  /**
   * @description Count by type
   * @param {UserType} userType - User type
   * @returns {Promise<number>} The query result
   */
  async countByType(userType: UserType): Promise<number> {
    const row = await queryOne<{ count: string }>(
      `SELECT COUNT(*) AS count FROM users WHERE user_type = $1`,
      [userType],
    );
    return parseInt(row?.count ?? "0", 10);
  }

  /**
   * @description Update user type
   * @param {string} userId - User id
   * @param {UserType} userType - User type
   * @returns {Promise<User | null>} The query result
   */
  async updateUserType(
    userId: string,
    userType: UserType,
  ): Promise<User | null> {
    return queryOne<User>(
      `UPDATE users SET user_type = $1, updated_at = now() WHERE id = $2 RETURNING *`,
      [userType, userId],
    );
  }

<<<<<<< HEAD
  /**
   * @description Get guest breakdown
   * @returns {Promise<{ total: number; verified: number; viaGoogle: number; }>} The query result
   */
=======
  /** Returns null when the user is not a guest, so concurrent calls promote once. */
  async promoteGuestToHost(
    userId: string,
    client: PoolClient,
  ): Promise<User | null> {
    const result = await client.query(
      `UPDATE users SET user_type = 'host:admin', updated_at = now()
       WHERE id = $1 AND user_type = 'guest' RETURNING *`,
      [userId],
    );
    return (result.rows[0] as User | undefined) ?? null;
  },

>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7
  async getGuestBreakdown(): Promise<{
    total: number;
    verified: number;
    viaGoogle: number;
  }> {
    const row = await queryOne<{
      total: string;
      verified: string;
      via_google: string;
    }>(
      `SELECT
       COUNT(*) AS total,
       COUNT(*) FILTER (WHERE is_email_verified = true) AS verified,
       COUNT(*) FILTER (WHERE google_id IS NOT NULL) AS via_google
     FROM users WHERE user_type = 'guest'`,
    );
    return {
      total: Number(row?.total ?? 0),
      verified: Number(row?.verified ?? 0),
      viaGoogle: Number(row?.via_google ?? 0),
    };
  }
}

export const userRepository = new UserRepository();

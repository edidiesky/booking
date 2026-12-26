import { PoolClient } from "pg";
import { query, queryOne } from "@booking/shared";

export type ActorType = "user" | "api_key" | "system" | "impersonation";
export type Outcome = "allowed" | "denied";

export interface AuditActor {
  type: ActorType;
  id?: string;
  email?: string;
  name?: string;
}

export interface RecordAuditEventInput {
  tenantId?: string;
  actor: AuditActor;
  action: string;
  targetType?: string;
  targetId?: string;
  affectedUserId?: string;
  affectedUserEmail?: string;
  outcome: Outcome;
  denialReason?: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
  originIp?: string;
  requestId?: string;
  occurredAt?: Date;
}

export interface AuditEventRow {
  id: string;
  sequence: string;
  tenant_id: string;
  actor_type: ActorType;
  actor_id: string | null;
  actor_email: string | null;
  actor_name: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  affected_user_id: string | null;
  affected_user_email: string | null;
  outcome: Outcome;
  denial_reason: string | null;
  changed_fields: string[] | null;
  before_value: Record<string, unknown> | null;
  after_value: Record<string, unknown> | null;
  metadata: Record<string, unknown>;
  origin_ip: string | null;
  origin_country: string | null;
  request_id: string | null;
  occurred_at: Date;
  recorded_at: Date;
}

function diffKeys(
  before?: Record<string, unknown> | null,
  after?: Record<string, unknown> | null,
): string[] {
  if (!before && !after) return [];
  const keys = new Set<string>([
    ...Object.keys(before ?? {}),
    ...Object.keys(after ?? {}),
  ]);
  return [...keys].filter(
    (k) => JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k]),
  );
}

function auditWhere(filters: AuditEventFilters): {
  clause: string;
  params: unknown[];
} {
  const params: unknown[] = [filters.tenantId];
  const conditions = ["tenant_id = $1"];
  const add = (sql: (idx: number) => string, value: unknown) => {
    conditions.push(sql(params.push(value)));
  };

  if (filters.actor)
    add(
      (i) => `(actor_id::text = $${i} OR actor_email = $${i})`,
      filters.actor,
    );
  if (filters.actorType) add((i) => `actor_type = $${i}`, filters.actorType);
  if (filters.action) {
    if (filters.action.endsWith("*")) {
      add((i) => `action LIKE $${i}`, filters.action.slice(0, -1) + "%");
    } else {
      add((i) => `action = $${i}`, filters.action);
    }
  }
  if (filters.outcome) add((i) => `outcome = $${i}`, filters.outcome);
  if (filters.affectedUser) {
    add(
      (i) => `(affected_user_id::text = $${i} OR affected_user_email = $${i})`,
      filters.affectedUser,
    );
  }
  if (filters.targetType) add((i) => `target_type = $${i}`, filters.targetType);
  if (filters.targetId) add((i) => `target_id = $${i}`, filters.targetId);
  if (filters.changedField)
    add((i) => `changed_fields @> ARRAY[$${i}]::text[]`, filters.changedField);
  if (filters.requestId) add((i) => `request_id = $${i}`, filters.requestId);
  if (filters.occurredAfter)
    add((i) => `occurred_at >= $${i}`, filters.occurredAfter);
  if (filters.occurredBefore)
    add((i) => `occurred_at <= $${i}`, filters.occurredBefore);

  return { clause: conditions.join(" AND "), params };
}

export interface AuditEventFilters {
  tenantId: string;
  actor?: string; // matches actor_id or actor_email
  actorType?: ActorType;
  action?: string; // exact, or 'member.*' prefix
  outcome?: Outcome;
  affectedUser?: string;
  targetType?: string;
  targetId?: string;
  changedField?: string;
  requestId?: string;
  occurredAfter?: Date;
  occurredBefore?: Date;
}

export class AuditEventRepository {
  /**
   * @description Record audit event
   * @param {RecordAuditEventInput} input - Input
   * @param {PoolClient} client - Client
   * @returns {Promise<AuditEventRow>} The query result
   */
  async record(
    input: RecordAuditEventInput,
    client: PoolClient,
  ): Promise<AuditEventRow> {
    if (!input.tenantId) {
      // Platform events with no tenant: either skip at call site
      // or introduce a real system tenant. Do not insert NULL.
      throw new Error("auditEventRepository.record requires tenantId");
    }

    const changedFields =
      input.before !== undefined || input.after !== undefined
        ? diffKeys(input.before, input.after)
        : null;

    const { rows } = await client.query<AuditEventRow>(
      `SELECT * FROM app.record_audit_event(
       $1::uuid, $2, $3::uuid, $4, $5,
       $6, $7, $8, $9::uuid, $10,
       $11, $12, $13::text[], $14::jsonb, $15::jsonb,
       $16::jsonb, $17::inet, $18, $19::timestamptz
     )`,
      [
        input.tenantId,
        input.actor.type,
        input.actor.id ?? null,
        input.actor.email ?? null,
        input.actor.name ?? null,
        input.action,
        input.targetType ?? null,
        input.targetId ?? null,
        input.affectedUserId ?? null,
        input.affectedUserEmail ?? null,
        input.outcome,
        input.denialReason ?? null,
        changedFields,
        input.before != null ? JSON.stringify(input.before) : null,
        input.after != null ? JSON.stringify(input.after) : null,
        JSON.stringify(input.metadata ?? {}),
        input.originIp ?? null,
        input.requestId ?? null,
        input.occurredAt ?? new Date(),
      ],
    );
    return rows[0];
  }

  /**
   * @description List audit events
   * @param {AuditEventFilters} filters - Filters
   * @param {number} page - Page
   * @param {number} limit - Limit
   * @returns {Promise<AuditEventRow[]>} The query result
   */
  async list(
    filters: AuditEventFilters,
    page: number,
    limit: number,
  ): Promise<AuditEventRow[]> {
    const { clause, params } = auditWhere(filters);
    const limitIdx = params.push(limit);
    const offsetIdx = params.push((page - 1) * limit);
    return query<AuditEventRow>(
      `SELECT * FROM audit_events WHERE ${clause}
       ORDER BY occurred_at DESC, id DESC
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      params,
    );
  }

  /**
   * @description Count audit event
   * @param {AuditEventFilters} filters - Filters
   * @returns {Promise<number>} The query result
   */
  async count(filters: AuditEventFilters): Promise<number> {
    const { clause, params } = auditWhere(filters);
    const row = await queryOne<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM audit_events WHERE ${clause}`,
      params,
    );
    return row?.count ?? 0;
  }

  /**
   * @description Get by id
   * @param {string} id - Id
   * @param {string} tenantId - Tenant id
   * @returns {Promise<AuditEventRow | null>} The query result
   */
  async getById(id: string, tenantId: string): Promise<AuditEventRow | null> {
    return queryOne<AuditEventRow>(
      `SELECT * FROM audit_events WHERE id = $1 AND tenant_id = $2`,
      [id, tenantId],
    );
  }

  /**
   * @description The one exception to append-only, a narrow, auditable-itself operation.
   * @param {string} userId - User id
   * @param {PoolClient} client - Client
   * @returns {Promise<number>} The query result
   */
  async eraseIdentity(userId: string, client: PoolClient): Promise<number> {
    const result = await client.query<{ erase_audit_identity: number }>(
      `SELECT erase_audit_identity($1)`,
      [userId],
    );
    return result.rows[0]?.erase_audit_identity ?? 0;
  }
}

export const auditEventRepository = new AuditEventRepository();

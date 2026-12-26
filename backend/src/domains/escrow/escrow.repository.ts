import { PoolClient } from "pg";
import { query, queryOne } from "@booking/shared";
import { EscrowStatus } from "../../types";
import {
  publishEscrowReleased,
  publishEscrowRefunded,
} from "../../messaging/publisher";
import { escrowHeldGauge } from "../../utils/metrics";
import logger from "../../utils/logger";

export interface EscrowRecord {
  id: string;
  booking_id: string;
  tenant_id: string;
  amount_ngn: number;
  platform_fee_ngn: number;
  host_payout_ngn: number;
  status: EscrowStatus;
  held_at: Date;
  released_at?: Date;
  refunded_at?: Date;
  refund_amount_ngn?: number;
  created_at: Date;
  updated_at: Date;
  // joined by listByTenant's query only, undefined elsewhere
  booking_ref?: string;
  check_in?: Date;
  check_out?: Date;
}

export class EscrowRepository {
  /**
   * @description Create escrow
   * @param {object} data - Data
   * @param {PoolClient} client - Client
   * @returns {Promise<EscrowRecord>} The query result
   */
  async create(
    data: {
      bookingId: string;
      tenantId: string;
      amountNgn: number;
      platformFeeNgn: number;
      hostPayoutNgn: number;
    },
    client: PoolClient,
  ): Promise<EscrowRecord> {
    const row = (
      await client.query(
        `INSERT INTO escrow_ledger (booking_id, tenant_id, amount_ngn, platform_fee_ngn, host_payout_ngn)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [
          data.bookingId,
          data.tenantId,
          data.amountNgn,
          data.platformFeeNgn,
          data.hostPayoutNgn,
        ],
      )
    ).rows[0] as EscrowRecord;

    escrowHeldGauge.inc({ tenant_id: data.tenantId }, data.hostPayoutNgn);
    logger.info("escrow_held", {
      event: "escrow_held",
      bookingId: data.bookingId,
      amount: data.amountNgn,
    });
    return row;
  }

  /**
   * @description Find by booking id
   * @param {string} bookingId - Booking id
   * @returns {Promise<EscrowRecord | null>} The query result
   */
  async findByBookingId(bookingId: string): Promise<EscrowRecord | null> {
    return queryOne<EscrowRecord>(
      `SELECT * FROM escrow_ledger WHERE booking_id = $1`,
      [bookingId],
    );
  }

  /**
   * @description List by tenant
   * @param {string} tenantId - Tenant id
   * @param {unknown} [page] - Page
   * @param {unknown} [limit] - Limit
   * @returns {Promise<EscrowRecord[]>} The query result
   */
  async listByTenant(
    tenantId: string,
    page = 1,
    limit = 20,
  ): Promise<EscrowRecord[]> {
    const offset = (page - 1) * limit;
    return query<EscrowRecord>(
      `SELECT e.*, b.booking_ref, b.check_in, b.check_out
       FROM escrow_ledger e
       JOIN bookings b ON b.id = e.booking_id
       WHERE e.tenant_id = $1
       ORDER BY e.created_at DESC, e.id DESC
       LIMIT $2 OFFSET $3`,
      [tenantId, limit, offset],
    );
  }

  /**
   * @description Count by tenant
   * @param {string} tenantId - Tenant id
   * @returns {Promise<number>} The query result
   */
  async countByTenant(tenantId: string): Promise<number> {
    const row = await queryOne<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM escrow_ledger WHERE tenant_id = $1`,
      [tenantId],
    );
    return row?.count ?? 0;
  }

  /**
   * @description Release escrow
   * @param {string} bookingId - Booking id
   * @param {PoolClient} client - Client
   * @returns {Promise<EscrowRecord | null>} The query result
   */
  async release(
    bookingId: string,
    client: PoolClient,
  ): Promise<EscrowRecord | null> {
    const row = (
      await client.query(
        `UPDATE escrow_ledger
       SET status = 'released', released_at = now(), updated_at = now()
       WHERE booking_id = $1 AND status = 'held'
       RETURNING *`,
        [bookingId],
      )
    ).rows[0] as EscrowRecord | undefined;

    if (row) {
      escrowHeldGauge.dec(
        { tenant_id: row.tenant_id },
        Number(row.host_payout_ngn),
      );
      publishEscrowReleased({
        escrowId: row.id,
        bookingId,
        tenantId: row.tenant_id,
        hostPayoutNgn: Number(row.host_payout_ngn),
      });
      logger.info("escrow_released", {
        event: "escrow_released",
        bookingId,
        hostPayout: row.host_payout_ngn,
      });
    }

    return row ?? null;
  }

  /**
   * @description Initiate refund
   * @param {string} bookingId - Booking id
   * @param {number} refundAmount - Refund amount
   * @param {PoolClient} client - Client
   * @returns {Promise<EscrowRecord | null>} The query result
   */
  async initiateRefund(
    bookingId: string,
    refundAmount: number,
    client: PoolClient,
  ): Promise<EscrowRecord | null> {
    const escrow = (
      await client.query(
        `SELECT * FROM escrow_ledger WHERE booking_id = $1 AND status = 'held'`,
        [bookingId],
      )
    ).rows[0] as EscrowRecord | undefined;

    if (!escrow) return null;

    const status: EscrowStatus =
      refundAmount >= Number(escrow.amount_ngn)
        ? "refunded"
        : "partially_refunded";

    const row = (
      await client.query(
        `UPDATE escrow_ledger
       SET status = $1, refunded_at = now(), refund_amount_ngn = $2, updated_at = now()
       WHERE booking_id = $3 AND status = 'held'
       RETURNING *`,
        [status, refundAmount, bookingId],
      )
    ).rows[0] as EscrowRecord;

    escrowHeldGauge.dec(
      { tenant_id: escrow.tenant_id },
      Number(escrow.host_payout_ngn),
    );
    publishEscrowRefunded({
      escrowId: row.id,
      bookingId,
      tenantId: row.tenant_id,
      hostPayoutNgn: Number(row.host_payout_ngn),
      refundAmountNgn: refundAmount,
    });

    logger.info("escrow_refund_initiated", {
      event: "escrow_refund_initiated",
      bookingId,
      refundAmount,
      status,
    });
    return row;
  }

  /**
   * @description Get stats for tenant
   * @param {string} tenantId - Tenant id
   * @returns {Promise<EscrowStats>} The query result
   */
  async getStatsForTenant(tenantId: string): Promise<EscrowStats> {
    const row = await queryOne<{
      held_count: string;
      held_amount: number;
      released_count: string;
      released_amount: number;
      refunded_count: string;
      refunded_amount: number;
      current_month_volume: number;
      previous_month_volume: number;
    }>(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'held')     AS held_count,
         COALESCE(SUM(amount_ngn)      FILTER (WHERE status = 'held'), 0)      AS held_amount,
         COUNT(*) FILTER (WHERE status = 'released') AS released_count,
         COALESCE(SUM(host_payout_ngn) FILTER (WHERE status = 'released'), 0)  AS released_amount,
         COUNT(*) FILTER (WHERE status IN ('refunded', 'partially_refunded')) AS refunded_count,
         COALESCE(SUM(refund_amount_ngn) FILTER (WHERE status IN ('refunded', 'partially_refunded')), 0) AS refunded_amount,
         COALESCE(SUM(amount_ngn) FILTER (
           WHERE created_at >= date_trunc('month', now())
         ), 0) AS current_month_volume,
         COALESCE(SUM(amount_ngn) FILTER (
           WHERE created_at >= date_trunc('month', now()) - interval '1 month'
             AND created_at <  date_trunc('month', now())
         ), 0) AS previous_month_volume
       FROM escrow_ledger
       WHERE tenant_id = $1`,
      [tenantId],
    );

    const heldCount = Number(row?.held_count ?? 0);
    const releasedCount = Number(row?.released_count ?? 0);
    const refundedCount = Number(row?.refunded_count ?? 0);
    const currentVolume = Number(row?.current_month_volume ?? 0);
    const previousVolume = Number(row?.previous_month_volume ?? 0);

    // Growth as % change month over month. Guard div-by-zero: if there was
    // no volume last month, treat any current volume as +100% rather than
    // Infinity/NaN, and 0-to-0 as 0% rather than NaN.
    const volumeGrowthPct =
      previousVolume === 0
        ? currentVolume > 0
          ? 100
          : 0
        : ((currentVolume - previousVolume) / previousVolume) * 100;

    return {
      held: { count: heldCount, amountNgn: Number(row?.held_amount ?? 0) },
      released: {
        count: releasedCount,
        amountNgn: Number(row?.released_amount ?? 0),
      },
      refunded: {
        count: refundedCount,
        amountNgn: Number(row?.refunded_amount ?? 0),
      },
      currentMonthVolumeNgn: currentVolume,
      previousMonthVolumeNgn: previousVolume,
      volumeGrowthPct: Math.round(volumeGrowthPct * 10) / 10,
    };
  }

  /**
   * @description List all for admin
   * @param {unknown} [page] - Page
   * @param {unknown} [limit] - Limit
   * @param {string} [tenantId] - Tenant id
   * @returns The query result
   */
  async listAllForAdmin(page = 1, limit = 20, tenantId?: string) {
    const params: unknown[] = [limit, (page - 1) * limit];
    const tenantClause = tenantId
      ? `AND e.tenant_id = $${params.push(tenantId)}`
      : "";
    return query<EscrowRecord & { tenant_name: string; tenant_email: string }>(
      `SELECT e.*, b.booking_ref, b.check_in, b.check_out, t.name AS tenant_name, owner.email AS tenant_email
     FROM escrow_ledger e
     JOIN bookings b     ON b.id     = e.booking_id
     JOIN tenants  t     ON t.id     = e.tenant_id
     JOIN users    owner ON owner.id = t.owner_user_id
     WHERE true ${tenantClause}
     ORDER BY e.created_at DESC LIMIT $1 OFFSET $2`,
      params,
    );
  }

  /**
   * @description Get stats all for admin
   * @returns {Promise<EscrowStats>} The query result
   */
  async getStatsAllForAdmin(): Promise<EscrowStats> {
    const row = await queryOne<{
      held_count: string;
      held_amount: number;
      released_count: string;
      released_amount: number;
      refunded_count: string;
      refunded_amount: number;
      current_month_volume: number;
      previous_month_volume: number;
    }>(
      `SELECT
       COUNT(*) FILTER (WHERE status = 'held')     AS held_count,
       COALESCE(SUM(amount_ngn)      FILTER (WHERE status = 'held'), 0)      AS held_amount,
       COUNT(*) FILTER (WHERE status = 'released') AS released_count,
       COALESCE(SUM(host_payout_ngn) FILTER (WHERE status = 'released'), 0)  AS released_amount,
       COUNT(*) FILTER (WHERE status IN ('refunded', 'partially_refunded')) AS refunded_count,
       COALESCE(SUM(refund_amount_ngn) FILTER (WHERE status IN ('refunded', 'partially_refunded')), 0) AS refunded_amount,
       COALESCE(SUM(amount_ngn) FILTER (WHERE created_at >= date_trunc('month', now())), 0) AS current_month_volume,
       COALESCE(SUM(amount_ngn) FILTER (
         WHERE created_at >= date_trunc('month', now()) - interval '1 month'
           AND created_at <  date_trunc('month', now())
       ), 0) AS previous_month_volume
     FROM escrow_ledger`,
    );

    const current = Number(row?.current_month_volume ?? 0);
    const previous = Number(row?.previous_month_volume ?? 0);
    const volumeGrowthPct =
      previous === 0
        ? current > 0
          ? 100
          : 0
        : ((current - previous) / previous) * 100;

    return {
      held: {
        count: Number(row?.held_count ?? 0),
        amountNgn: Number(row?.held_amount ?? 0),
      },
      released: {
        count: Number(row?.released_count ?? 0),
        amountNgn: Number(row?.released_amount ?? 0),
      },
      refunded: {
        count: Number(row?.refunded_count ?? 0),
        amountNgn: Number(row?.refunded_amount ?? 0),
      },
      currentMonthVolumeNgn: current,
      previousMonthVolumeNgn: previous,
      volumeGrowthPct: Math.round(volumeGrowthPct * 10) / 10,
    };
  }
}

export const escrowRepository = new EscrowRepository();

export interface EscrowStats {
  held: { count: number; amountNgn: number };
  released: { count: number; amountNgn: number };
  refunded: { count: number; amountNgn: number };
  currentMonthVolumeNgn: number;
  previousMonthVolumeNgn: number;
  volumeGrowthPct: number;
  heldCount?: number;
  heldAmountNgn?: number;
  releasedAmountNgn?: number;
  releasedCount?: number;
  refundedAmountNgn?: number;
  refundedCount?: number;
}

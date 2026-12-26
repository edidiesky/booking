import { measurePaymentOp } from "../../utils/metrics";
import { instrumentService } from "../../utils/instrumentService";
import { paymentRepository } from "./payment.repository";
import { Booking, bookingRepository } from "../booking/booking.repository";
import { paymentStrategies } from "../../strategies";
import { outboxRepository } from "../outbox/outbox.repository";
import { auditRepository } from "../audit/audit.repository";
import { userRepository } from "../auth/auth.repository";
import { AppError } from "../../utils/AppError";
import logger from "../../utils/logger";
import { requestContext } from "../../context/requestContext";
import { withTransaction } from "@booking/shared";
import { PaymentGateway } from "../../types";
import {
  paymentInitializedCounter,
  trackError,
  webhookProcessedCounter,
} from "../../utils/metrics";
import { v4 as uuid } from "uuid";
import {
  publishNotifyPaymentConfirmed,
  publishNotifyPaymentFailed,
} from "../../messaging/publisher";
import {
  IdempotencyConflictError,
  idempotencyRepository,
} from "../idempotency/idempotency.repository";
import { requestCoalescer } from "../../utils/requestCoalescer";
import { auditEventRepository } from "../audit/auditEvent.repository";
import {
  isWorkflowDelegationEnabled,
  paymentOrchestrationClient,
} from "../../utils/internalServices.client";
import type { InitializePaymentInput, InitializePaymentResult } from "./payment.dto";
export type { InitializePaymentInput, InitializePaymentResult };

async function runPaymentInitLogic(
  booking: Booking,
  input: InitializePaymentInput,
): Promise<InitializePaymentResult> {
  const { bookingId, guestUserId, email, gateway, callbackUrl, phone } = input;
  const checkpointKey = `pay:${bookingId}:${gateway}`;
  const rls = { tenantId: booking.tenant_id, userId: guestUserId };

  return requestCoalescer.coalesce(checkpointKey, async () => {
    // 1. Find or create payment row (RLS-safe)
    const existing = await withTransaction(async (client) => {
      let row = await paymentRepository.findByIdempotencyKey(
        checkpointKey,
        client,
      );

      if (!row) {
        row = await paymentRepository.findPendingByBookingAndGateway(
          bookingId,
          gateway,
          client,
        );
      }

      if (row && row.status === "pending" && row.transaction_id) {
        return row;
      }

      if (!row) {
        await client.query("SAVEPOINT before_payment_create");
        try {
          row = await paymentRepository.create(
            {
              bookingId,
              tenantId: booking.tenant_id,
              guestUserId,
              gateway,
              amountNgn: Number(booking.total_amount_ngn),
              idempotencyKey: checkpointKey,
              metadata: {},
            },
            client,
          );
          await client.query("RELEASE SAVEPOINT before_payment_create");
        } catch (err) {
          if ((err as { code?: string }).code === "23505") {
            await client.query("ROLLBACK TO SAVEPOINT before_payment_create");
            row = await paymentRepository.findPendingByBookingAndGateway(
              bookingId,
              gateway,
              client,
            );
            if (!row) throw err;
          } else {
            throw err;
          }
        }
      }

      return row;
    }, rls);

    if (existing.status === "pending" && existing.transaction_id) {
      const meta = existing.metadata as { redirectUrl?: string };
      return {
        paymentId: existing.id,
        transactionId: existing.transaction_id,
        redirectUrl: meta.redirectUrl ?? "",
        amountNgn: Number(booking.total_amount_ngn),
      };
    }

    const paymentRowId = existing.id;
    const adapter = paymentStrategies.getAdapter(gateway);

    // 2. Call gateway (outside DB)
    let gatewayResult;
    try {
      gatewayResult = await adapter.process({
        amount: Number(booking.total_amount_ngn),
        callbackUrl,
        currency: "NGN",
        email,
        phone: phone ?? "",
        userId: guestUserId,
        name: guestUserId,
        metadata: {
          bookingId,
          bookingRef: booking.booking_ref,
          tenantId: booking.tenant_id,
        },
      });
    } catch (err) {
      await withTransaction(async (client) => {
        await paymentRepository.updateStatus(
          {
            id: paymentRowId,
            status: "failed",
            metadata: { failureReason: (err as Error).message },
          },
          client,
        );
        await auditEventRepository.record(
          {
            tenantId: booking.tenant_id,
            actor: { type: "user", id: guestUserId },
            action: "payment.initiation_failed",
            targetType: "payment",
            targetId: paymentRowId,
            outcome: "denied",
            denialReason: "gateway_call_failed",
            metadata: { gateway },
            requestId: requestContext.get()?.requestId,
          },
          client,
        );
      }, rls);

      trackError("payment_init_gateway_call_failed", "payment_service", "high");
      throw AppError.badRequest(
        `Payment gateway ${gateway} is currently unavailable.`,
      );
    }

    const { transactionId, success, message, redirectUrl } = gatewayResult;

    // 3. Gateway rejected
    if (!success || !transactionId) {
      await withTransaction(async (client) => {
        await paymentRepository.updateStatus(
          {
            id: paymentRowId,
            status: "failed",
            metadata: {
              failureReason: message ?? "Gateway rejected the request.",
            },
          },
          client,
        );
        await auditEventRepository.record(
          {
            tenantId: booking.tenant_id,
            actor: { type: "user", id: guestUserId },
            action: "payment.initiation_failed",
            targetType: "payment",
            targetId: paymentRowId,
            outcome: "denied",
            denialReason: "gateway_call_failed",
            metadata: { gateway },
            requestId: requestContext.get()?.requestId,
          },
          client,
        );
      }, rls);

      trackError("payment_init_failed", "payment_service", "high");
      throw AppError.badRequest(
        `Payment link creation failed with ${gateway}: ${message}`,
      );
    }

    // 4. Success path
    await withTransaction(async (client) => {
      await paymentRepository.updateStatus(
        {
          id: paymentRowId,
          status: "pending",
          transactionId,
          metadata: { redirectUrl, gateway },
        },
        client,
      );
      await outboxRepository.create(
        "payment.initiated",
        {
          paymentId: paymentRowId,
          bookingId,
          tenantId: booking.tenant_id,
          guestUserId,
          amountNgn: Number(booking.total_amount_ngn),
          transactionId,
          gateway,
        },
        client,
      );
      await auditEventRepository.record(
        {
          tenantId: booking.tenant_id,
          actor: { type: "user", id: guestUserId },
          action: "payment.initiated",
          targetType: "payment",
          targetId: paymentRowId,
          outcome: "allowed",
          metadata: {
            gateway,
            transactionId,
            amountNgn: Number(booking.total_amount_ngn),
          },
          requestId: requestContext.get()?.requestId,
        },
        client,
      );
    }, rls);

    paymentInitializedCounter.inc({ gateway, tenant_id: booking.tenant_id });

    await auditRepository.log({
      action: "payment",
      resource: "payment",
      resourceId: paymentRowId,
      tenantId: booking.tenant_id,
      userId: guestUserId,
      newValue: {
        gateway,
        transactionId,
        amountNgn: Number(booking.total_amount_ngn),
      },
    });

    logger.info("payment_initialized", {
      event: "payment_initialized",
      paymentId: paymentRowId,
      bookingId,
      gateway,
      amount: Number(booking.total_amount_ngn),
      requestId: requestContext.get()?.requestId,
    });

    return {
      paymentId: paymentRowId,
      transactionId: transactionId!,
      redirectUrl: redirectUrl!,
      amountNgn: Number(booking.total_amount_ngn),
    };
  });
}

/**
 * bookings.check_in/out are timestamptz. node-pg returns a JS Date, and JSON.stringify(Date) gives a
 * full timestamp - format to the plain calendar date the orchestrator expects (UTC midnight, matching
 * how the stay is stored and how the generated `nights` column is computed).
 */
function toDateOnly(v: string | Date): string {
  return (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10);
}

export class PaymentServiceImpl {
  /**
   * @description Initialize payment
   * @param {InitializePaymentInput} input - Input
   * @returns {Promise<InitializePaymentResult>} The result of initialize payment
   */
  async initializePayment(
    input: InitializePaymentInput,
  ): Promise<InitializePaymentResult> {
    const { bookingId, guestUserId, gateway, callbackUrl, phone, email } =
      input;

    if (!email?.trim()) {
      throw AppError.badRequest(
        "A valid guest email is required to initialize payment.",
      );
    }

    const booking = await bookingRepository.findByIdForActor(
      bookingId,
      guestUserId,
      null,
    );
    if (!booking) throw AppError.notFound("Booking not found.");

    if (booking.guest_user_id !== guestUserId) {
      throw AppError.forbidden("Access denied.");
    }
    if (booking.status !== "pending_payment") {
      throw AppError.conflict(
        `Booking is in status: ${booking.status}. Cannot initiate payment.`,
      );
    }

    if (isWorkflowDelegationEnabled()) {
      const sagaResult =
        await paymentOrchestrationClient.startBookingPaymentSaga({
          tenantId: booking.tenant_id,
          propertyId: booking.property_id,
          roomTypeId: booking.room_type_id,
          guestUserId,
          guestEmail: email,
          checkIn: toDateOnly(booking.check_in as string | Date),
          checkOut: toDateOnly(booking.check_out as string | Date),
          roomsCount: booking.rooms_count,
          guestCount: booking.guest_count,
          totalAmountNgn: Number(booking.total_amount_ngn),
          platformFeeNgn: Number(booking.platform_fee_ngn),
          hostPayoutNgn: Number(booking.host_payout_ngn),
          gateway,
          callbackUrl,
          phone,
          bookingId, // saga adopts this booking (no duplicate reservation)
        });

      const ctx = sagaResult.context as {
        bookingId?: string;
        paymentId?: string;
        transactionId?: string;
        redirectUrl?: string;
        amountNgn?: number;
      };

      if (!ctx.redirectUrl || !ctx.transactionId) {
        throw AppError.serviceUnavailable(
          "Saga paused but payment redirect details were not returned",
        );
      }

      return {
        paymentId: ctx.paymentId ?? ctx.transactionId,
        transactionId: ctx.transactionId,
        redirectUrl: ctx.redirectUrl,
        amountNgn: ctx.amountNgn ?? Number(booking.total_amount_ngn),
      };
    }
    const endpoint = "/api/v1/payments/initialize";
    const requestHash = idempotencyRepository.buildHash(
      "POST",
      endpoint,
      guestUserId,
      { bookingId, gateway, callbackUrl, phone },
    );

    let claim;
    try {
      claim = await idempotencyRepository.claim(
        requestHash,
        endpoint,
        guestUserId,
      );
    } catch (err) {
      if (err instanceof IdempotencyConflictError) {
        throw AppError.conflict(
          "This payment request is already being processed. Retry in a few seconds.",
        );
      }
      throw err;
    }

    if (!claim) {
      const completed = await idempotencyRepository.find(requestHash);
      if (!completed) {
        throw AppError.conflict("Request state changed, please retry.");
      }
      return completed.response_body as unknown as InitializePaymentResult;
    }

    try {
      const result = await runPaymentInitLogic(booking, input);
      const wrote = await idempotencyRepository.markCompleted(
        claim.row.id,
        claim.ownerToken,
        200,
        result as unknown as Record<string, unknown>,
      );
      if (!wrote) {
        logger.warn("payment_init_completed_after_lease_lost", {
          event: "payment_init_completed_after_lease_lost",
          paymentId: claim.row.id,
        });
      }
      return result;
    } catch (err) {
      await idempotencyRepository.markFailed(
        claim.row.id,
        claim.ownerToken,
        (err as Error).message,
      );
      throw err;
    }
  }

  /**
   * @description Process webhook success
   * @param {object} data - Data
   * @param {import("pg").PoolClient} client - Client
   * @returns {Promise<void>} Nothing
   */
  async processWebhookSuccess(
    data: {
      transactionId: string;
      amount: number;
      gateway: PaymentGateway;
      channel?: string;
      rawPayload: Record<string, unknown>;
      metadata: Record<string, unknown>;
    },
    client: import("pg").PoolClient,
  ): Promise<void> {
    const payment = await paymentRepository.findByTransactionId(
      data.transactionId,
    );
    if (!payment)
      throw AppError.notFound(
        `Payment not found for transaction: ${data.transactionId}`,
      );

    if (data.amount < Number(payment.amount_ngn)) {
      await paymentRepository.updateStatus(
        {
          id: payment.id,
          status: "failed",
          metadata: {
            failureReason: "Amount mismatch",
            receivedAmount: data.amount,
            expectedAmount: Number(payment.amount_ngn),
          },
        },
        client,
      );

      await outboxRepository.create(
        "payment.failed",
        {
          bookingId: payment.booking_id,
          tenantId: payment.tenant_id,
          guestUserId: payment.guest_user_id,
          amountNgn: Number(payment.amount_ngn),
          transactionId: data.transactionId,
          gateway: data.gateway,
        },
        client,
      );

      await auditEventRepository.record(
        {
          tenantId: payment.tenant_id,
          actor: { type: "system" },
          action: "payment.webhook_rejected",
          targetType: "payment",
          targetId: payment.id,
          affectedUserId: payment.guest_user_id,
          outcome: "denied",
          denialReason: "amount_mismatch",
          metadata: {
            gateway: data.gateway,
            transactionId: data.transactionId,
            receivedAmount: data.amount,
            expectedAmount: Number(payment.amount_ngn),
          },
          requestId: requestContext.get()?.requestId,
        },
        client,
      );

      webhookProcessedCounter.inc({
        gateway: data.gateway,
        status: "amount_mismatch",
      });

      // Notify guest of failed payment (amount mismatch)
      void userRepository
        .findById(payment.guest_user_id)
        .then((guest) => {
          if (!guest) return;
          void Promise.allSettled([
            publishNotifyPaymentFailed({
              notificationId: uuid(),
              guestEmail: guest.email,
              guestName:
                [guest.first_name, guest.last_name].filter(Boolean).join(" ") ||
                "Guest",
              bookingRef: payment.booking_id,
              amountNgn: Number(payment.amount_ngn),
              gateway: data.gateway,
              transactionId: data.transactionId,
              tenantId: payment.tenant_id,
              bookingId: payment.booking_id,
              failureReason:
                "Payment amount received did not match the booking amount.",
            }),
          ]);
        })
        .catch((err) =>
          logger.error("notify_payment_failed_publish_error", {
            event: "notify_payment_failed_publish_error",
            transactionId: data.transactionId,
            error: (err as Error).message,
          }),
        );

      throw AppError.badRequest("Payment amount mismatch.");
    }

    await paymentRepository.updateStatus(
      {
        id: payment.id,
        status: "success",
        transactionId: data.transactionId,
        channel: data.channel,
        paidAt: new Date(),
        metadata: {
          gatewayConfirmation: {
            webhookPayload: data.rawPayload,
            receivedAmount: data.amount,
            metadata: data.metadata,
          },
        },
      },
      client,
    );

    await auditEventRepository.record(
      {
        tenantId: payment.tenant_id,
        actor: { type: "system" },
        action: "payment.confirmed",
        targetType: "payment",
        targetId: payment.id,
        affectedUserId: payment.guest_user_id,
        outcome: "allowed",
        metadata: {
          gateway: data.gateway,
          transactionId: data.transactionId,
          amountNgn: Number(payment.amount_ngn),
        },
        requestId: requestContext.get()?.requestId,
      },
      client,
    );

    await outboxRepository.create(
      "payment.confirmed",
      {
        paymentId: payment.id,
        bookingId: payment.booking_id,
        tenantId: payment.tenant_id,
        guestUserId: payment.guest_user_id,
        amountNgn: Number(payment.amount_ngn),
        transactionId: data.transactionId,
        gateway: data.gateway,
      },
      client,
    );

    webhookProcessedCounter.inc({ gateway: data.gateway, status: "success" });

    // Notify guest of successful payment
    void userRepository
      .findById(payment.guest_user_id)
      .then((guest) => {
        if (!guest) return;
        void Promise.allSettled([
          publishNotifyPaymentConfirmed({
            notificationId: uuid(),
            guestEmail: guest.email,
            guestName:
              [guest.first_name, guest.last_name].filter(Boolean).join(" ") ||
              "Guest",
            bookingRef: payment.booking_id,
            amountNgn: Number(payment.amount_ngn),
            gateway: data.gateway,
            transactionId: data.transactionId,
            tenantId: payment.tenant_id,
            bookingId: payment.booking_id,
          }),
        ]);
      })
      .catch((err) =>
        logger.error("notify_payment_confirmed_publish_error", {
          event: "notify_payment_confirmed_publish_error",
          transactionId: data.transactionId,
          error: (err as Error).message,
        }),
      );

    logger.info("webhook_payment_success_committed", {
      event: "webhook_payment_success_committed",
      transactionId: data.transactionId,
      bookingId: payment.booking_id,
    });
  }

  /**
   * @description Process webhook failure
   * @param {object} data - Data
   * @param {import("pg").PoolClient} client - Client
   * @returns {Promise<void>} Nothing
   */
  async processWebhookFailure(
    data: {
      transactionId: string;
      gateway: PaymentGateway;
      rawPayload: Record<string, unknown>;
      metadata: Record<string, unknown>;
    },
    client: import("pg").PoolClient,
  ): Promise<void> {
    const payment = await paymentRepository.findByTransactionId(
      data.transactionId,
    );
    if (!payment)
      throw AppError.notFound(
        `Payment not found for transaction: ${data.transactionId}`,
      );

    await paymentRepository.updateStatus(
      {
        id: payment.id,
        status: "failed",
        metadata: {
          gatewayResponse:
            (data.metadata["gateway_response"] as string) ??
            "Payment failed via webhook",
          rawPayload: data.rawPayload,
        },
      },
      client,
    );

    await outboxRepository.create(
      "payment.failed",
      {
        paymentId: payment.id,
        bookingId: payment.booking_id,
        tenantId: payment.tenant_id,
        guestUserId: payment.guest_user_id,
        amountNgn: Number(payment.amount_ngn),
        transactionId: data.transactionId,
        gateway: data.gateway,
      },
      client,
    );

    await auditEventRepository.record(
      {
        tenantId: payment.tenant_id,
        actor: { type: "system" },
        action: "payment.failed",
        targetType: "payment",
        targetId: payment.id,
        affectedUserId: payment.guest_user_id,
        outcome: "denied",
        denialReason:
          (data.metadata["gateway_response"] as string) ??
          "gateway_reported_failure",
        metadata: { gateway: data.gateway, transactionId: data.transactionId },
        requestId: requestContext.get()?.requestId,
      },
      client,
    );

    webhookProcessedCounter.inc({ gateway: data.gateway, status: "failed" });

    // Notify guest of failed payment
    void userRepository
      .findById(payment.guest_user_id)
      .then((guest) => {
        if (!guest) return;
        void Promise.allSettled([
          publishNotifyPaymentFailed({
            notificationId: uuid(),
            guestEmail: guest.email,
            guestName:
              [guest.first_name, guest.last_name].filter(Boolean).join(" ") ||
              "Guest",
            bookingRef: payment.booking_id,
            amountNgn: Number(payment.amount_ngn),
            gateway: data.gateway,
            transactionId: data.transactionId,
            tenantId: payment.tenant_id,
            bookingId: payment.booking_id,
            failureReason:
              (data.metadata["gateway_response"] as string) ?? undefined,
          }),
        ]);
      })
      .catch((err) =>
        logger.error("notify_payment_failed_publish_error", {
          event: "notify_payment_failed_publish_error",
          transactionId: data.transactionId,
          error: (err as Error).message,
        }),
      );

    logger.info("webhook_payment_failure_committed", {
      event: "webhook_payment_failure_committed",
      transactionId: data.transactionId,
    });
  }

  /**
   * @description Verify payment
   * @param {string} transactionId - Transaction id
   * @param {PaymentGateway} gateway - Gateway
   * @returns {Promise<{ verified: boolean; status: string }>} The result of verify payment
   */
  async verifyPayment(
    transactionId: string,
    gateway: PaymentGateway,
  ): Promise<{ verified: boolean; status: string }> {
    const adapter = paymentStrategies.getAdapter(gateway);
    try {
      const response = await adapter.process({
        amount: 0,
        callbackUrl: "",
        currency: "NGN",
        email: "",
        phone: "",
        userId: "",
        name: "",
        metadata: { verify: transactionId },
      });
      return { verified: response.success, status: response.message };
    } catch {
      throw AppError.serviceUnavailable(
        "Unable to verify payment at this time.",
      );
    }
  }

  /**
   * @description List by tenant
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  listByTenant(...args: Parameters<typeof paymentRepository.listByTenant>) {
    return paymentRepository.listByTenant(...args);
  }

  /**
   * @description Count by tenant
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  countByTenant(...args: Parameters<typeof paymentRepository.countByTenant>) {
    return paymentRepository.countByTenant(...args);
  }

  /**
   * @description Find by id user
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  findByIdUser(...args: Parameters<typeof userRepository.findById>) {
    return userRepository.findById(...args);
  }

  /**
   * @description Find by booking id
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  findByBookingId(...args: Parameters<typeof paymentRepository.findByBookingId>) {
    return paymentRepository.findByBookingId(...args);
  }

  /**
   * @description Get stats for tenant
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  getStatsForTenant(...args: Parameters<typeof paymentRepository.getStatsForTenant>) {
    return paymentRepository.getStatsForTenant(...args);
  }

  /**
   * @description Record audit entry
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  logAudit(...args: Parameters<typeof auditRepository.log>) {
    return auditRepository.log(...args);
  }
}

export const paymentServiceImpl = new PaymentServiceImpl();

export const paymentService = instrumentService(
  paymentServiceImpl,
  measurePaymentOp,
  {
    initializePayment: "initialize",
    processWebhookSuccess: "webhook_success",
    processWebhookFailure: "webhook_failure",
    verifyPayment: "verify",
  },
);

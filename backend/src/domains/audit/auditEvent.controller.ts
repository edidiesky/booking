import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { AppError } from "../../utils/AppError";
import type {
  AuditEventFilters,
  Outcome,
  ActorType,
} from "./auditEvent.repository";
import { buildPaginationMeta } from "../../utils/pagination";
import { auditEventService } from "./auditEvent.service";

export class AuditEventController {
  /**
   * @description List audit events
   * @route GET /api/v1/audit-events
   * @access Private
   * @param {number} req.query as unknown.page - Page
   * @param {number} req.query as unknown.limit - Limit
   * @param {string} [req.query as unknown.actor] - Actor
   * @param {ActorType} [req.query as unknown.actorType] - Actor type
   * @param {string} [req.query as unknown.action] - Action
   * @param {Outcome} [req.query as unknown.outcome] - Outcome
   * @param {string} [req.query as unknown.affectedUser] - Affected user
   * @param {string} [req.query as unknown.targetType] - Target type
   * @param {string} [req.query as unknown.targetId] - Target id
   * @param {string} [req.query as unknown.changedField] - Changed field
   * @param {string} [req.query as unknown.requestId] - Request id
   * @param {string} [req.query as unknown.occurredAfter] - Occurred after
   * @param {string} [req.query as unknown.occurredBefore] - Occurred before
   */
  listAuditEvents = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");

      const q = req.query as unknown as {
        page: number;
        limit: number;
        actor?: string;
        actorType?: ActorType;
        action?: string;
        outcome?: Outcome;
        affectedUser?: string;
        targetType?: string;
        targetId?: string;
        changedField?: string;
        requestId?: string;
        occurredAfter?: string;
        occurredBefore?: string;
      };

      const filters: AuditEventFilters = {
        tenantId: req.tenantId,
        actor: q.actor,
        actorType: q.actorType,
        action: q.action,
        outcome: q.outcome,
        affectedUser: q.affectedUser,
        targetType: q.targetType,
        targetId: q.targetId,
        changedField: q.changedField,
        requestId: q.requestId,
        occurredAfter: q.occurredAfter ? new Date(q.occurredAfter) : undefined,
        occurredBefore: q.occurredBefore ? new Date(q.occurredBefore) : undefined,
      };

      const [events, total] = await Promise.all([
        auditEventService.list(filters, q.page, q.limit),
        auditEventService.count(filters),
      ]);
      res.json({
        success: true,
        data: events,
        meta: buildPaginationMeta(q.page, q.limit, total),
      });
    },
  );

  /**
   * @description Get audit event
   * @route GET /api/v1/audit-events/:id
   * @access Private
   * @param {string} req.params.id - Id
   */
  getAuditEvent = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");

      const event = await auditEventService.getById(
        req.params["id"] as string,
        req.tenantId,
      );
      if (!event) throw AppError.notFound("Audit event not found.");
      res.json({ success: true, data: event });
    },
  );
}

export const auditEventController = new AuditEventController();

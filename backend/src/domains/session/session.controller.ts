
import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { withTransaction } from "@booking/shared";
import { AppError } from "../../utils/AppError";
import { requestContext } from "../../context/requestContext";
import { sessionService } from "./session.service";

async function revokeAndSync(
  sessionId: string,
  userId: string,
  reason: Parameters<typeof sessionService.revoke>[1],
) {
  const revoked = await sessionService.revoke(sessionId, reason);
  if (revoked) await sessionService.bumpSessionVersion(userId);
  return revoked;
}

export class SessionController {
  /**
   * @description List my sessions
   * @route GET /api/v1/sessions/me/sessions
   * @access Private
   */
  listMySessions = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      const sessions = await sessionService.listActive(req.user.userId);
      const data = sessions.map((s) => ({
        ...s,
        isCurrent: s.id === req.sessionId,
      }));
      res.status(200).json({ success: true, data });
    },
  );

  /**
   * @description Admin list user sessions
   * @route GET /api/v1/sessions/admin/users/:userId/sessions
   * @access Private (platform:admin)
   * @param {string} req.params.userId - User id
   */
  adminListUserSessions = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { userId } = req.params as { userId: string };
      const sessions = await sessionService.listForUserAdmin(userId);
      res.status(200).json({ success: true, data: sessions });
    },
  );

  /**
   * @description Revoke session
   * @route DELETE /api/v1/sessions/me/sessions/:sessionId
   * @access Private
   * @param {string} req.params.sessionId - Session id
   */
  revokeSession = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      const { sessionId } = req.params as { sessionId: string };

      const session = await sessionService.findById(sessionId);
      if (!session || session.user_id !== req.user.userId) {
        throw AppError.notFound("Session not found.");
      }

      const revoked = await revokeAndSync(
        sessionId,
        req.user.userId,
        "user_logout",
      );
      if (!revoked) {
        throw AppError.notFound("Session not found or already revoked.");
      }

      const tenantId = req.user.tenantId;
      if (tenantId) {
        await withTransaction(async (client) => {
          await sessionService.recordAuditEvent(
            {
              tenantId,
              actor: { type: "user", id: req.user!.userId },
              action: "session.revoked",
              targetType: "session",
              targetId: sessionId,
              metadata: {
                deviceLabel: session.device_label,
                reason: "user_logout",
              },
              outcome: "allowed",
              requestId: requestContext.get()?.requestId,
            },
            client, // required second arg
          );
        });
      } else {
        await sessionService.logAudit({
          action: "logout",
          resource: "session",
          resourceId: sessionId,
          userId: req.user.userId,
          newValue: { reason: "user_logout", deviceLabel: session.device_label },
        });
      }

      res.status(200).json({ success: true, message: "Device logged out." });
    },
  );

  /**
   * @description Logout other sessions
   * @route POST /api/v1/sessions/me/sessions/logout-others
   * @access Private
   */
  logoutOtherSessions = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user || !req.sessionId) throw AppError.unauthorized();

      const count = await sessionService.revokeAllForUser(
        req.user.userId,
        "user_logout_all",
        req.sessionId,
      );
      await sessionService.bumpSessionVersion(req.user.userId);

      const tenantId = req.user.tenantId;
      if (tenantId) {
        await withTransaction(async (client) => {
          await sessionService.recordAuditEvent(
            {
              tenantId,
              actor: { type: "user", id: req.user!.userId },
              action: "session.logout_others",
              targetType: "user",
              targetId: req.user!.userId,
              metadata: { revokedCount: count },
              outcome: "allowed",
              requestId: requestContext.get()?.requestId,
            },
            client,
          );
        });
      } else {
        await sessionService.logAudit({
          action: "logout",
          resource: "session",
          resourceId: req.user.userId,
          userId: req.user.userId,
          newValue: { reason: "user_logout_all", revokedCount: count },
        });
      }

      res.status(200).json({
        success: true,
        message: `Logged out ${count} other device(s).`,
      });
    },
  );

  /**
   * @description Logout all sessions
   * @route POST /api/v1/sessions/me/sessions/logout-all
   * @access Private
   */
  logoutAllSessions = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();

      const count = await sessionService.revokeAllForUser(
        req.user.userId,
        "user_logout_all",
      );
      await sessionService.bumpSessionVersion(req.user.userId);

      const tenantId = req.user.tenantId;
      if (tenantId) {
        await withTransaction(async (client) => {
          await sessionService.recordAuditEvent(
            {
              tenantId,
              actor: { type: "user", id: req.user!.userId },
              action: "session.logout_all",
              targetType: "user",
              targetId: req.user!.userId,
              metadata: { revokedCount: count },
              outcome: "allowed",
              requestId: requestContext.get()?.requestId,
            },
            client,
          );
        });
      } else {
        await sessionService.logAudit({
          action: "logout",
          resource: "session",
          resourceId: req.user.userId,
          userId: req.user.userId,
          newValue: { reason: "logout_all", revokedCount: count },
        });
      }

      res.status(200).json({
        success: true,
        message: `Logged out ${count} device(s). Please log in again.`,
      });
    },
  );

  /**
   * @description Admin revoke session
   * @route DELETE /api/v1/sessions/admin/sessions/:sessionId
   * @access Private (platform:admin)
   * @param {string} req.params.sessionId - Session id
   */
  adminRevokeSession = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { sessionId } = req.params as { sessionId: string };

      const session = await sessionService.findById(sessionId);
      if (!session) throw AppError.notFound("Session not found.");

      const revoked = await sessionService.adminRevoke(sessionId);
      if (revoked) await sessionService.bumpSessionVersion(session.user_id);

      const tenantId = req.user?.tenantId;
      if (tenantId && req.user) {
        await withTransaction(async (client) => {
          await sessionService.recordAuditEvent(
            {
              tenantId,
              actor: { type: "user", id: req.user!.userId },
              action: "session.admin_revoked",
              targetType: "session",
              targetId: sessionId,
              metadata: {
                targetUserId: session.user_id,
                deviceLabel: session.device_label,
              },
              outcome: "allowed",
              requestId: requestContext.get()?.requestId,
            },
            client,
          );
        });
      }

      res.status(200).json({ success: true, message: "Session revoked." });
    },
  );
}

export const sessionController = new SessionController();

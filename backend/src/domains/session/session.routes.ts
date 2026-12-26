import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { sessionController } from "./session.controller";

const router = Router();

router.get("/me/sessions", authenticate, sessionController.listMySessions);
router.delete("/me/sessions/:sessionId", authenticate, sessionController.revokeSession);
router.post(
  "/me/sessions/logout-others",
  authenticate,
  sessionController.logoutOtherSessions,
);
router.post("/me/sessions/logout-all", authenticate, sessionController.logoutAllSessions);

router.get(
  "/admin/users/:userId/sessions",
  authenticate,
  authorize("platform:admin"),
  sessionController.adminListUserSessions,
);
router.delete(
  "/admin/sessions/:sessionId",
  authenticate,
  authorize("platform:admin"),
  sessionController.adminRevokeSession,
);

export default router;

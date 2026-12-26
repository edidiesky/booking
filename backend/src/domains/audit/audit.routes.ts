import { Router } from "express";
import { authenticate, requireTenantMember } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { listTenantAuditLogsQuerySchema, listMyAuditLogsQuerySchema } from "./audit.validator";
import { auditController } from "./audit.controller";

const router = Router();

router.get("/tenant", authenticate, requireTenantMember, validate(listTenantAuditLogsQuerySchema, "query"), auditController.getTenantAuditLogs);
router.get("/me",     authenticate,                      validate(listMyAuditLogsQuerySchema, "query"),    auditController.getMyAuditLogs);

export default router;
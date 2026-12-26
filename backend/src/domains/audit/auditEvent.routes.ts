import { Router } from "express";
import { authenticate, requireTenantMember } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { listQuerySchema } from "./auditEvent.validator";
import { auditEventController } from "./auditEvent.controller";

const router = Router();

router.get("/",    authenticate, requireTenantMember, validate(listQuerySchema, "query"), auditEventController.listAuditEvents);
router.get("/:id", authenticate, requireTenantMember, auditEventController.getAuditEvent);

export default router;
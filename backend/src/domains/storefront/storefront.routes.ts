import { Router } from "express";
import {
  authenticate,
  requireTenantMember,
} from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/require-permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import {
  ResolveStorefrontByHostHandler,
  GetStorefrontDraftHandler,
  SaveStorefrontDraftHandler,
  PublishStorefrontHandler,
  RollbackStorefrontHandler,
  ListStorefrontVersionsHandler,
} from "./storefront.controller";
import {
  hostQuerySchema,
  saveDraftSchema,
  publishSchema,
  rollbackSchema,
} from "./storefront.schema";

const router = Router();

const editor = [
  authenticate,
  requireTenantMember,
  requirePermission("tenant", "update"),
];

router.get(
  "/by-host",
  validate(hostQuerySchema, "query"),
  ResolveStorefrontByHostHandler,
);

router.get("/draft", ...editor, GetStorefrontDraftHandler);
router.put("/draft", ...editor, validate(saveDraftSchema), SaveStorefrontDraftHandler);
router.post("/publish", ...editor, validate(publishSchema), PublishStorefrontHandler);
router.get("/versions", ...editor, ListStorefrontVersionsHandler);
router.post("/rollback", ...editor, validate(rollbackSchema), RollbackStorefrontHandler);

export default router;

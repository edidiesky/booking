import { Router } from "express";
import {
  authenticate,
  requireTenantMember,
} from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/require-permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { propertyImportController } from "./propertyImport.controller";
import { attachRoomImagesController } from "./attachRoomImages.controller";
import {
  batchIdParamSchema,
  startImportSchema,
  attachRoomImagesSchema,
} from "./propertyImport.validator";

const router = Router();

router.post(
  "/upload-signature",
  authenticate,
  requireTenantMember,
  requirePermission("property", "create"),
  propertyImportController.createUploadSignature,
);

router.post(
  "/",
  authenticate,
  requireTenantMember,
  requirePermission("property", "create"),
  validate(startImportSchema),
  propertyImportController.startImport,
);

router.post(
  "/room-images",
  authenticate,
  requireTenantMember,
  requirePermission("property", "update"),
  validate(attachRoomImagesSchema),
  attachRoomImagesController.attachRoomImages,
);

router.get(
  "/",
  authenticate,
  requireTenantMember,
  requirePermission("property", "read"),
  propertyImportController.listImports,
);

router.get(
  "/:batchId",
  authenticate,
  requireTenantMember,
  requirePermission("property", "read"),
  validate(batchIdParamSchema, "params"),
  propertyImportController.getImport,
);

router.get("/:batchId/stream", authenticate, propertyImportController.streamImport);

export default router;
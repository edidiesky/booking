import { Router } from "express";
import Joi from "joi";
import {
  authenticate,
  authorize,
  requireTenantMember,
} from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
<<<<<<< HEAD
import { tenantController } from "./tenant.controller";
=======
import {
  GetMyTenantHandler,
  UpdateTenantSettingsHandler,
  UpdateTenantProfileHandler,
  UpdateCancellationPolicyHandler,
  ListTenantsHandler,
  SuspendTenantHandler,
  ActivateTenantHandler,
  GetPublicTenantProfileHandler,
  GetAdminTenantDetailHandler,
  ResolveSubdomainHandler,
  ClaimSubdomainHandler,
  AddCustomDomainHandler,
  VerifyCustomDomainHandler,
  RemoveCustomDomainHandler,
  SlugAvailableHandler,
  GetSetupStatusHandler,
} from "./tenant.controller";
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7
import { requirePermission } from "../../middleware/require-permission.middleware";
import { requireInternalSecret } from "../../middleware/internal.middleware";

const updateSettingsSchema = Joi.object({
  timezone: Joi.string().optional(),
  currency: Joi.string().length(3).uppercase().optional(),
  locale: Joi.string().optional(),
});

const updateProfileSchema = Joi.object({
  bio: Joi.string().max(1000).allow("").optional(),
  avatarUrl: Joi.string().uri().allow("").optional(),
  city: Joi.string().max(100).allow("").optional(),
  state: Joi.string().max(100).allow("").optional(),
  country: Joi.string().max(100).allow("").optional(),
});

const cancellationPolicySchema = Joi.object({
  policy: Joi.array()
    .items(
      Joi.object({
        hours_before: Joi.number().integer().min(0).required(),
        refund_pct: Joi.number().min(0).max(100).required(),
      }),
    )
    .min(1)
    .required(),
});

const slugAvailableSchema = Joi.object({
  slug: Joi.string()
    .trim()
    .lowercase()
    .min(3)
    .max(50)
    .pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .required(),
}).required();

const router = Router();

// static routes
<<<<<<< HEAD
router.get("/me", authenticate, tenantController.getMyTenant);
=======
router.get("/me", authenticate, GetMyTenantHandler);
router.get("/me/setup-status", authenticate, requireTenantMember, GetSetupStatusHandler);
router.get(
  "/slug-available",
  authenticate,
  validate(slugAvailableSchema, "query"),
  SlugAvailableHandler,
);
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7
router.patch(
  "/me/settings",
  authenticate,
  requireTenantMember,
  requirePermission("tenant", "update"),
  validate(updateSettingsSchema),
  tenantController.updateTenantSettings,
);
router.patch(
  "/me/profile",
  authenticate,
  requireTenantMember,
  requirePermission("tenant", "update"),
  validate(updateProfileSchema),
  tenantController.updateTenantProfile,
);
router.patch(
  "/me/policy",
  authenticate,
  requireTenantMember,
  requirePermission("tenant", "update"),
  validate(cancellationPolicySchema),
  tenantController.updateCancellationPolicy,
);
router.get("/", authenticate, authorize("platform:admin"), tenantController.listTenants);

router.get("/:tenantId/profile", tenantController.getPublicTenantProfile);

router.patch(
  "/:tenantId/suspend",
  authenticate,
  authorize("platform:admin"),
  tenantController.suspendTenant,
);
router.patch(
  "/:tenantId/activate",
  authenticate,
  authorize("platform:admin"),
  tenantController.activateTenant,
);
router.patch(
  "/me/subdomain",
  authenticate,
  requireTenantMember,
  tenantController.claimSubdomain,
);

router.post(
  "/me/custom-domain",
  authenticate,
  requireTenantMember,
  tenantController.addCustomDomain,
);
router.post(
  "/me/custom-domain/verify",
  authenticate,
  requireTenantMember,
  tenantController.verifyCustomDomain,
);
router.delete(
  "/me/custom-domain",
  authenticate,
  requireTenantMember,
  tenantController.removeCustomDomain,
);

router.get(
  "/:tenantId/admin-detail",
  authenticate,
  authorize("platform:admin"),
  tenantController.getAdminTenantDetail,
);
router.get(
  "/internal/subdomain/:subdomain",
  requireInternalSecret,
  tenantController.resolveSubdomain,
);

router.get(
  "/by-subdomain/:subdomain",
  tenantController.resolveSubdomain,
);

export default router;

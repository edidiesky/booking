import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { tenantService } from "./tenant.service";
import { AppError } from "@booking/shared";
import { CancellationPolicyTier } from "../../types";

export class TenantController {
  /**
   * @description Get my tenant
   * @route GET /api/v1/tenants/me
   * @access Private
   */
  getMyTenant = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const tenantId = req.user?.tenantId;
      if (!tenantId) throw AppError.badRequest("Tenant context required.");
      const tenant = await tenantService.getMyTenant(tenantId);
      res.status(200).json({ success: true, data: tenant });
    },
  );

  /**
   * @description List tenants
   * @route GET /api/v1/tenants
   * @access Private (platform:admin)
   * @param {string} req.query.page - Page
   * @param {string} req.query.limit - Limit
   */
  listTenants = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const tenants = await tenantService.listAll(
        Number(req.query["page"] ?? 1),
        Number(req.query["limit"] ?? 20),
      );
      res.status(200).json({ success: true, data: tenants });
    },
  );

  /**
   * @description Get public tenant profile
   * @route GET /api/v1/tenants/:tenantId/profile
   * @access Public
   * @param {string} req.params.tenantId - Tenant id
   */
  getPublicTenantProfile = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const profile = await tenantService.getPublicProfile(
        req.params["tenantId"] as string,
      );
      res.status(200).json({ success: true, data: profile });
    },
  );

  /**
   * @description Get admin tenant detail
   * @route GET /api/v1/tenants/:tenantId/admin-detail
   * @access Private (platform:admin)
   * @param {string} req.params.tenantId - Tenant id
   */
  getAdminTenantDetail = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const tenantId = req.params["tenantId"] as string;
      const data = await tenantService.getAdminDetail(tenantId);
      res.status(200).json({ success: true, data });
    },
  );

  /**
   * @description Suspend tenant
   * @route PATCH /api/v1/tenants/:tenantId/suspend
   * @access Private (platform:admin)
   * @param {string} req.params.tenantId - Tenant id
   */
  suspendTenant = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const tenantId = req.params["tenantId"] as string;
      const updated = await tenantService.suspend(tenantId, req.user!.userId);
      res.status(200).json({ success: true, data: updated });
    },
  );

  /**
   * @description Activate tenant
   * @route PATCH /api/v1/tenants/:tenantId/activate
   * @access Private (platform:admin)
   * @param {string} req.params.tenantId - Tenant id
   */
  activateTenant = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const tenantId = req.params["tenantId"] as string;
      const updated = await tenantService.activate(tenantId, req.user!.userId);
      res.status(200).json({ success: true, data: updated });
    },
  );

  /**
   * @description Update tenant settings
   * @route PATCH /api/v1/tenants/me/settings
   * @access Private (tenant:update)
   */
  updateTenantSettings = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const updated = await tenantService.updateSettings(
        req.tenantId,
        req.user!.userId,
        req.body,
      );
      res.status(200).json({ success: true, data: updated });
    },
  );

  /**
   * @description Update tenant profile
   * @route PATCH /api/v1/tenants/me/profile
   * @access Private (tenant:update)
   */
  updateTenantProfile = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const updated = await tenantService.updateProfile(
        req.tenantId,
        req.user!.userId,
        req.body,
      );
      res.status(200).json({ success: true, data: updated });
    },
  );

  /**
   * @description Update cancellation policy
   * @route PATCH /api/v1/tenants/me/policy
   * @access Private (tenant:update)
   * @param {CancellationPolicyTier[]} req.body.policy - Policy
   */
  updateCancellationPolicy = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const { policy } = req.body as { policy: CancellationPolicyTier[] };
      const updated = await tenantService.updateCancellationPolicy(
        req.tenantId,
        req.user!.userId,
        policy,
      );
      res.status(200).json({ success: true, data: updated });
    },
  );

<<<<<<< HEAD
  /**
   * @description Claim subdomain
   * @route PATCH /api/v1/tenants/me/subdomain
   * @access Private
   * @param {string} req.body.subdomain - Subdomain
   */
  claimSubdomain = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId || !req.user)
        throw AppError.badRequest("Tenant context required.");
      const { subdomain } = req.body as { subdomain: string };
      if (!subdomain?.trim())
        throw AppError.badRequest("A subdomain is required.");
      const updated = await tenantService.claimSubdomain(
        req.tenantId,
        subdomain,
        req.user.userId,
      );
      res.status(200).json({ success: true, data: updated });
    },
  );
=======
export const GetSetupStatusHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const tenantId = req.tenantId ?? req.user?.tenantId;
    if (!tenantId) throw AppError.badRequest("Tenant context required.");
    const data = await tenantService.getSetupStatus(tenantId);
    res.status(200).json({ success: true, data });
  },
);

export const SlugAvailableHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { slug } = req.query as { slug: string };
    const data = await tenantService.checkSlugAvailable(slug);
    res.status(200).json({ success: true, data });
  },
);

export const ClaimSubdomainHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId || !req.user)
      throw AppError.badRequest("Tenant context required.");
    const { subdomain } = req.body as { subdomain: string };
    if (!subdomain?.trim())
      throw AppError.badRequest("A subdomain is required.");
    const updated = await tenantService.claimSubdomain(
      req.tenantId,
      subdomain,
      req.user.userId,
    );
    res.status(200).json({ success: true, data: updated });
  },
);
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7

  /**
   * @description Resolve subdomain
   * @route GET /api/v1/tenants/internal/subdomain/:subdomain
   * @route GET /api/v1/tenants/by-subdomain/:subdomain
   * @access Internal
   * @param {string} req.params.subdomain - Subdomain
   */
  resolveSubdomain = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { subdomain } = req.params as { subdomain: string };
      const tenant = await tenantService.resolveBySubdomain(subdomain);
      if (!tenant) {
        res
          .status(404)
          .json({ success: false, message: "No tenant for this subdomain." });
        return;
      }
      res
        .status(200)
        .json({
          success: true,
          data: {
            tenantId: tenant.id,
            tenantName: tenant.name,
            tenantSlug: tenant.slug,
          },
        });
    },
  );

  /**
   * @description Add custom domain
   * @route POST /api/v1/tenants/me/custom-domain
   * @access Private
   * @param {string} req.body.domain - Domain
   */
  addCustomDomain = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId || !req.user) throw AppError.badRequest("Tenant context required.");
    const { domain } = req.body as { domain: string };
    if (!domain?.trim()) throw AppError.badRequest("A domain is required.");
    const updated = await tenantService.addCustomDomain(req.tenantId, domain, req.user.userId);
    res.status(200).json({ success: true, data: updated });
  });

  /**
   * @description Verify custom domain
   * @route POST /api/v1/tenants/me/custom-domain/verify
   * @access Private
   */
  verifyCustomDomain = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId || !req.user) throw AppError.badRequest("Tenant context required.");
    const updated = await tenantService.verifyCustomDomain(req.tenantId, req.user.userId);
    res.status(200).json({ success: true, data: updated });
  });

  /**
   * @description Remove custom domain
   * @route DELETE /api/v1/tenants/me/custom-domain
   * @access Private
   */
  removeCustomDomain = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId || !req.user) throw AppError.badRequest("Tenant context required.");
    const updated = await tenantService.removeCustomDomain(req.tenantId, req.user.userId);
    res.status(200).json({ success: true, data: updated });
  });
}

export const tenantController = new TenantController();

import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { campaignService } from "./campaign.service";
import { AppError } from "../../utils/AppError";

export class CampaignController {
  /**
   * @description Create campaign
   * @route POST /api/v1/campaigns
   * @access Private (host:admin)
   */
  createCampaign = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const campaign = await campaignService.create(req.tenantId, req.user.userId, req.body);
    res.status(201).json({ success: true, data: campaign });
  });

  /**
   * @description Set audience
   * @route PUT /api/v1/campaigns/:campaignId/audience
   * @access Private (host:admin)
   * @param {string} req.params.campaignId - Campaign id
   */
  setAudience = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const { campaignId } = req.params as { campaignId: string };
    const preview = await campaignService.setAudience(campaignId, req.tenantId, req.body);
    res.status(200).json({ success: true, data: preview });
  });

  /**
   * @description Preview audience
   * @route GET /api/v1/campaigns/:campaignId/audience-preview
   * @access Private
   * @param {string} req.params.campaignId - Campaign id
   */
  previewAudience = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const { campaignId } = req.params as { campaignId: string };
    const preview = await campaignService.previewAudience(campaignId, req.tenantId);
    res.status(200).json({ success: true, data: preview });
  });

  /**
   * @description Attach template
   * @route POST /api/v1/campaigns/:campaignId/templates
   * @access Private (host:admin)
   * @param {string} req.params.campaignId - Campaign id
   */
  attachTemplate = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const { campaignId } = req.params as { campaignId: string };
    const template = await campaignService.attachTemplate(campaignId, req.tenantId, req.body);
    res.status(200).json({ success: true, data: template });
  });

  /**
   * @description Get campaign detail
   * @route GET /api/v1/campaigns/:campaignId
   * @access Private
   * @param {string} req.params.campaignId - Campaign id
   */
  getCampaignDetail = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const { campaignId } = req.params as { campaignId: string };
    const detail = await campaignService.getDetail(campaignId, req.tenantId);
    res.status(200).json({ success: true, data: detail });
  });

  /**
   * @description List campaigns
   * @route GET /api/v1/campaigns
   * @access Private
   * @param {string} req.query.page - Page
   * @param {string} req.query.limit - Limit
   */
  listCampaigns = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const page  = Number(req.query["page"]  ?? 1);
    const limit = Number(req.query["limit"] ?? 20);
    const campaigns = await campaignService.list(req.tenantId, page, limit);
    res.status(200).json({ success: true, data: campaigns });
  });

  /**
   * @description Prepare send
   * @route POST /api/v1/campaigns/:campaignId/send
   * @access Private (host:admin)
   * @param {string} req.params.campaignId - Campaign id
   */
  prepareSend = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
    const { campaignId } = req.params as { campaignId: string };
    const result = await campaignService.prepareSend(campaignId, req.tenantId);
    res.status(200).json({ success: true, data: result });
  });
}

export const campaignController = new CampaignController();

import { Router } from "express";
import {
  authenticate,
  requireTenantMember,
  authorize,
} from "../../middleware/auth.middleware";
import { campaignController } from "./campaign.controller";

const campaignRouter = Router();

// host:admin only
campaignRouter.post(
  "/",
  authenticate,
  requireTenantMember,
  authorize("host:admin"),
  campaignController.createCampaign,
);
campaignRouter.get(
  "/",
  authenticate,
  requireTenantMember,
  campaignController.listCampaigns,
);
campaignRouter.get(
  "/:campaignId",
  authenticate,
  requireTenantMember,
  campaignController.getCampaignDetail,
);
campaignRouter.put(
  "/:campaignId/audience",
  authenticate,
  requireTenantMember,
  authorize("host:admin"),
  campaignController.setAudience,
);
campaignRouter.get(
  "/:campaignId/audience-preview",
  authenticate,
  requireTenantMember,
  campaignController.previewAudience,
);
campaignRouter.post(
  "/:campaignId/templates",
  authenticate,
  requireTenantMember,
  authorize("host:admin"),
  campaignController.attachTemplate,
);
campaignRouter.post(
  "/:campaignId/send",
  authenticate,
  requireTenantMember,
  authorize("host:admin"),
  campaignController.prepareSend,
);

export default campaignRouter;

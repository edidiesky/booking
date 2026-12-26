import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { AppError } from "@booking/shared";
import { storefrontService } from "./storefront.service";
import type { StorefrontConfig } from "./storefront.schema";

const tenantIdOf = (req: Request): string => {
  const tenantId = req.user?.tenantId;
  if (!tenantId) throw AppError.badRequest("Tenant context required.");
  return tenantId;
};

export const ResolveStorefrontByHostHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const storefront = await storefrontService.resolveByHost(
      req.query["host"] as string,
    );
    if (!storefront) {
      res
        .status(404)
        .json({ success: false, message: "No storefront for this host." });
      return;
    }
    res.status(200).json({ success: true, data: storefront });
  },
);

export const GetStorefrontDraftHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const data = await storefrontService.getEditorState(tenantIdOf(req));
    res.status(200).json({ success: true, data });
  },
);

export const SaveStorefrontDraftHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { config, expectedRev } = req.body as {
      config: StorefrontConfig;
      expectedRev: number;
    };
    const data = await storefrontService.saveDraft(
      tenantIdOf(req),
      req.user!.userId,
      config,
      expectedRev,
    );
    res.status(200).json({ success: true, data });
  },
);

export const PublishStorefrontHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { expectedRev } = req.body as { expectedRev: number };
    const data = await storefrontService.publish(
      tenantIdOf(req),
      req.user!.userId,
      expectedRev,
    );
    res.status(200).json({ success: true, data });
  },
);

export const RollbackStorefrontHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { version } = req.body as { version: number };
    const data = await storefrontService.rollback(
      tenantIdOf(req),
      req.user!.userId,
      version,
    );
    res.status(200).json({ success: true, data });
  },
);

export const ListStorefrontVersionsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const data = await storefrontService.listVersions(tenantIdOf(req));
    res.status(200).json({ success: true, data });
  },
);

import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { storefrontAdminService } from "./storefront.admin.service";
import type { AdminFilter } from "./storefront.admin.schema";

export const ListStorefrontsAdminHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { page, limit, search, filter } = req.query as unknown as {
      page: number;
      limit: number;
      search: string;
      filter: AdminFilter;
    };
    const data = await storefrontAdminService.list({ page, limit, search, filter });
    res.status(200).json({ success: true, data });
  },
);

export const GetStorefrontStatsAdminHandler = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    res.status(200).json({ success: true, data: await storefrontAdminService.stats() });
  },
);

export const GetStorefrontAdminHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const data = await storefrontAdminService.detail(req.params["tenantId"]! as string);
    res.status(200).json({ success: true, data });
  },
);

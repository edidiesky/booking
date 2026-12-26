import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { AppError } from "../../utils/AppError";
import { favoriteService } from "./favorite.service";

export class FavoriteController {
  /**
   * @description Add favorite
   * @route PUT /api/v1/favorites/:propertyId
   * @access Private
   * @param {string} req.params.propertyId - Property id
   */
  addFavorite = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const { propertyId } = req.params as { propertyId: string };
    await favoriteService.add(req.user.userId, propertyId);
    res.status(200).json({ success: true, message: "Added to favorites." });
  });

  /**
   * @description Remove favorite
   * @route DELETE /api/v1/favorites/:propertyId
   * @access Private
   * @param {string} req.params.propertyId - Property id
   */
  removeFavorite = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const { propertyId } = req.params as { propertyId: string };
    await favoriteService.remove(req.user.userId, propertyId);
    res.status(200).json({ success: true, message: "Removed from favorites." });
  });

  /**
   * @description List favorites
   * @route GET /api/v1/favorites
   * @access Private
   * @param {string} req.query.page - Page
   * @param {string} req.query.limit - Limit
   */
  listFavorites = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const page  = Number(req.query["page"]  ?? 1);
    const limit = Number(req.query["limit"] ?? 20);
    const favorites = await favoriteService.listByGuest(req.user.userId, page, limit);
    res.status(200).json({ success: true, data: favorites });
  });

  /**
   * @description List favorited ids
   * @route GET /api/v1/favorites/ids
   * @access Private
   * @param {string} req.query.propertyIds - Property ids
   */
  listFavoritedIds = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const idsParam = (req.query["propertyIds"] as string | undefined) ?? "";
    const propertyIds = idsParam.split(",").filter(Boolean);
    const favorited = await favoriteService.favoritedIdsAmong(req.user.userId, propertyIds);
    res.status(200).json({ success: true, data: Array.from(favorited) });
  });
}

export const favoriteController = new FavoriteController();

import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { reviewService } from "./review.service";
import { AppError } from "@booking/shared";

export class ReviewController {
  /**
   * @description Create review
   * @route POST /api/v1/reviews
   * @access Private
   */
  createReview = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      const review = await reviewService.createReview({
        guestUserId: req.user.userId,
        ...req.body,
      });
      res.status(201).json({ success: true, data: review });
    },
  );

  /**
   * @description Get room type reviews
   * @route GET /api/v1/reviews/room-types/:roomTypeId
   * @access Public
   * @param {string} req.params.roomTypeId - Room type id
   */
  getRoomTypeReviews = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const q = req.query as Record<string, string>;
      const result = await reviewService.getRoomTypeReviews(
        req.params["roomTypeId"] as string,
        {
          rating: q["rating"] ? Number(q["rating"]) : undefined,
          verified: q["verified"] ? q["verified"] === "true" : undefined,
          page: Number(q["page"] ?? 1),
          limit: Number(q["limit"] ?? 10),
        },
      );
      res.status(200).json({ success: true, data: result });
    },
  );

  /**
   * @description Get tenant reviews
   * @route GET /api/v1/reviews/tenant
   * @access Private
   */
  getTenantReviews = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const q = req.query as Record<string, string>;
      const reviews = await reviewService.getTenantReviews(
        req.tenantId,
        Number(q["page"] ?? 1),
        Number(q["limit"] ?? 20),
      );
      res.status(200).json({ success: true, data: reviews });
    },
  );

  /**
   * @description Get tenant review stats
   * @route GET /api/v1/reviews/tenant/stats
   * @access Private
   */
  getTenantReviewStats = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.tenantId) throw AppError.badRequest("Tenant context required.");
      const stats = await reviewService.getTenantReviewStats(req.tenantId);
      res.status(200).json({ success: true, data: stats });
    },
  );

  /**
   * @description Respond to review
   * @route POST /api/v1/reviews/:reviewId/respond
   * @access Private
   * @param {string} req.params.reviewId - Review id
   * @param {string} req.body.text - Text
   */
  respondToReview = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      const review = await reviewService.respondToReview(
        req.params["reviewId"] as string,
        req.body.text,
        req.user.userId,
      );
      res.status(200).json({ success: true, data: review });
    },
  );

  /**
   * @description Mark helpful
   * @route POST /api/v1/reviews/:reviewId/helpful
   * @access Public
   * @param {string} req.params.reviewId - Review id
   * @param {string} req.body.helpful - Helpful
   */
  markHelpful = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const review = await reviewService.markHelpful(
        req.params["reviewId"] as string,
        req.body.helpful,
      );
      res.status(200).json({ success: true, data: review });
    },
  );
}

export const reviewController = new ReviewController();

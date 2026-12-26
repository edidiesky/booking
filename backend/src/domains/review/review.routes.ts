import { Router } from "express";
import {
  authenticate,
  requireTenantMember,
} from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { reviewController } from "./review.controller";
import {
  createReviewSchema,
  respondSchema,
  helpfulSchema,
} from "./review.validator";

const router = Router();
router.post(
  "/",
  authenticate,
  validate(createReviewSchema),
  reviewController.createReview,
);
 // public
router.get("/room-types/:roomTypeId", reviewController.getRoomTypeReviews);
router.get(
  "/tenant",
  authenticate,
  requireTenantMember,
  reviewController.getTenantReviews,
);
router.get(
  "/tenant/stats",
  authenticate,
  requireTenantMember,
  reviewController.getTenantReviewStats,
);
router.post(
  "/:reviewId/respond",
  authenticate,
  requireTenantMember,
  validate(respondSchema),
  reviewController.respondToReview,
);
router.post("/:reviewId/helpful", validate(helpfulSchema), reviewController.markHelpful); 

export default router;
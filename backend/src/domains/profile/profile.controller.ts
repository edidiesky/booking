import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { AppError } from "../../utils/AppError";
import { profileService } from "./profile.service";

export class ProfileController {
  /**
   * @description Get my profile
   * @route GET /api/v1/profile
   * @access Private
   */
  getMyProfile = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      const data = await profileService.getMyProfile(req.user.userId);
      res.status(200).json({ success: true, data });
    },
  );

  /**
   * @description Update my profile
   * @route PATCH /api/v1/profile
   * @access Private
   */
  updateMyProfile = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      const data = await profileService.updateMyProfile(req.user.userId, req.body);
      res.status(200).json({ success: true, data });
    },
  );

  /**
   * @description Get user profile
   * @route GET /api/v1/profile/user/:userId
   * @access Private
   * @param {string} req.params.userId - User id
   */
  getUserProfile = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenantId) throw AppError.unauthorized();
    const { userId } = req.params as { userId: string };

    const targetUser = await profileService.findByIdUser(userId);
    if (!targetUser) throw AppError.notFound("User.");
    if (targetUser.tenant_id !== req.tenantId) {
      throw AppError.forbidden("This user does not belong to your tenant.");
    }

    const profile = await profileService.findByUserIdProfileRecord(userId);

    res.status(200).json({
      success: true,
      data: {
        id: targetUser.id,
        email: targetUser.email,
        firstName: targetUser.first_name,
        lastName: targetUser.last_name,
        phone: targetUser.phone,
        userType: targetUser.user_type,
        createdAt: targetUser.created_at,
        profile: profile ?? null,
      },
    });
  });
}

export const profileController = new ProfileController();

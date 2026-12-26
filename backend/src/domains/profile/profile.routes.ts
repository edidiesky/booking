import { Router } from "express";
import { authenticate, requireTenantMember } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { profileController } from "./profile.controller";
import { updateProfileSchema } from "./profile.validator";

const router = Router();

router.get("/", authenticate, profileController.getMyProfile);
router.patch(
  "/",
  authenticate,
  validate(updateProfileSchema),
  profileController.updateMyProfile,
);
router.get("/user/:userId", authenticate, requireTenantMember, profileController.getUserProfile);


export default router;
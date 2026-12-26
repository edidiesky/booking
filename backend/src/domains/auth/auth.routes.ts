import { Router } from "express";
import { validate } from "../../middleware/validate.middleware";
import { authenticate } from "../../middleware/auth.middleware";
import { authController } from "./auth.controller";
import {
  initiateSchema,
  confirmEmailSchema,
  registerGuestSchema,
  registerHostSchema,
  loginSchema,
  refreshSchema,
  resendOtpSchema,
  verifyEnableTwoFactorSchema,
  disableTwoFactorSchema,
  verifyTwoFactorLoginSchema,
  oauthGoogleSchema,
  verifyLoginEmailOtpSchema,
} from "./auth.validator";

const router = Router();
router.post("/oauth/google", validate(oauthGoogleSchema), authController.googleOAuth);
router.post(
  "/onboarding/initiate",
  validate(initiateSchema),
  authController.initiateOnboarding,
);
router.post(
  "/onboarding/confirm",
  validate(confirmEmailSchema),
  authController.confirmEmail,
);
router.post("/onboarding/resend", validate(resendOtpSchema), authController.resendOtp);
router.post(
  "/register/guest",
  validate(registerGuestSchema),
  authController.registerGuest,
);
router.post(
  "/register/host",
  validate(registerHostSchema),
  authController.registerHost,
);
router.post(
  "/login/verify-email-otp",
  validate(verifyLoginEmailOtpSchema),
  authController.verifyLoginEmailOtp,
);
router.post("/login", validate(loginSchema), authController.login);
router.post("/refresh", validate(refreshSchema), authController.refreshToken);
router.post("/logout", authenticate, authController.logout);
router.get("/me", authenticate, authController.me);
router.patch("/password", authenticate, authController.changePassword);
router.post("/password-reset/request", authController.requestPasswordReset);
router.post("/password-reset/confirm", authController.confirmPasswordReset);
router.post("/2fa/setup", authenticate, authController.setupTwoFactor);
router.post(
  "/2fa/verify-enable",
  authenticate,
  validate(verifyEnableTwoFactorSchema),
  authController.verifyEnableTwoFactor,
);
router.post(
  "/2fa/disable",
  authenticate,
  validate(disableTwoFactorSchema),
  authController.disableTwoFactor,
);
router.post(
  "/2fa/verify-login",
  validate(verifyTwoFactorLoginSchema),
  authController.verifyTwoFactorLogin,
);

export default router;

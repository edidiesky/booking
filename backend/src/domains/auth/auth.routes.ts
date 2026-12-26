import { Router } from "express";
import { validate } from "../../middleware/validate.middleware";
import { authenticate } from "../../middleware/auth.middleware";
<<<<<<< HEAD
import { authController } from "./auth.controller";
=======
import {
  LoginHandler,
  RefreshTokenHandler,
  LogoutHandler,
  MeHandler,
  ChangePasswordHandler,
  RequestPasswordResetHandler,
  ConfirmPasswordResetHandler,
  SetupTwoFactorHandler,
  VerifyEnableTwoFactorHandler,
  DisableTwoFactorHandler,
  VerifyTwoFactorLoginHandler,
  GoogleOAuthHandler,
  VerifyLoginEmailOtpHandler,
  RequestCodeHandler,
  VerifyCodeHandler,
  BecomeHostHandler,
} from "./auth.controller";
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7
import {
  loginSchema,
  refreshSchema,
  verifyEnableTwoFactorSchema,
  disableTwoFactorSchema,
  verifyTwoFactorLoginSchema,
  oauthGoogleSchema,
  verifyLoginEmailOtpSchema,
  requestCodeSchema,
  verifyCodeSchema,
  becomeHostSchema,
} from "./auth.validator";

const router = Router();
router.post("/oauth/google", validate(oauthGoogleSchema), authController.googleOAuth);
router.post(
<<<<<<< HEAD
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
=======
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7
  "/login/verify-email-otp",
  validate(verifyLoginEmailOtpSchema),
  authController.verifyLoginEmailOtp,
);
<<<<<<< HEAD
router.post("/login", validate(loginSchema), authController.login);
router.post("/refresh", validate(refreshSchema), authController.refreshToken);
router.post("/logout", authenticate, authController.logout);
router.get("/me", authenticate, authController.me);
router.patch("/password", authenticate, authController.changePassword);
router.post("/password-reset/request", authController.requestPasswordReset);
router.post("/password-reset/confirm", authController.confirmPasswordReset);
router.post("/2fa/setup", authenticate, authController.setupTwoFactor);
=======
router.post("/code/request", validate(requestCodeSchema), RequestCodeHandler);
router.post("/code/verify", validate(verifyCodeSchema), VerifyCodeHandler);
router.post(
  "/host/setup",
  authenticate,
  validate(becomeHostSchema),
  BecomeHostHandler,
);
router.post("/login", validate(loginSchema), LoginHandler);
router.post("/refresh", validate(refreshSchema), RefreshTokenHandler);
router.post("/logout", authenticate, LogoutHandler);
router.get("/me", authenticate, MeHandler);
router.patch("/password", authenticate, ChangePasswordHandler);
router.post("/password-reset/request", RequestPasswordResetHandler);
router.post("/password-reset/confirm", ConfirmPasswordResetHandler);
router.post("/2fa/setup", authenticate, SetupTwoFactorHandler);
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7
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

import { Router } from "express";
import { validate } from "../../middleware/validate.middleware";
import { authenticate } from "../../middleware/auth.middleware";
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
router.post("/oauth/google", validate(oauthGoogleSchema), GoogleOAuthHandler);
router.post(
  "/login/verify-email-otp",
  validate(verifyLoginEmailOtpSchema),
  VerifyLoginEmailOtpHandler,
);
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
router.post(
  "/2fa/verify-enable",
  authenticate,
  validate(verifyEnableTwoFactorSchema),
  VerifyEnableTwoFactorHandler,
);
router.post(
  "/2fa/disable",
  authenticate,
  validate(disableTwoFactorSchema),
  DisableTwoFactorHandler,
);
router.post(
  "/2fa/verify-login",
  validate(verifyTwoFactorLoginSchema),
  VerifyTwoFactorLoginHandler,
);

export default router;

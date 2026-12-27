import { Router } from "express";
import { validate } from "../../middleware/validate.middleware";
import { authenticate } from "../../middleware/auth.middleware";
import { authController } from "./auth.controller";
import { AuthValidator } from "./auth.validator";

export class AuthRoutes {
  readonly router = Router();

  constructor() {
    this.router.post("/oauth/google", validate(AuthValidator.oauthGoogle), authController.googleOAuth);
    // Email first: a code, then "complete your profile", then "create your workspace".
    this.router.post("/code/request", validate(AuthValidator.requestCode), authController.requestCode);
    this.router.post("/code/verify", validate(AuthValidator.verifyCode), authController.verifyCode);
    this.router.post("/onboarding/profile", authenticate, validate(AuthValidator.profile), authController.completeProfile);
    this.router.post("/host/setup", authenticate, validate(AuthValidator.becomeHost), authController.becomeHost);
    this.router.post("/login", validate(AuthValidator.login), authController.login);
    this.router.post("/login/verify-email-otp", validate(AuthValidator.verifyLoginEmailOtp), authController.verifyLoginEmailOtp);
    this.router.post("/refresh", validate(AuthValidator.refresh), authController.refreshToken);
    this.router.post("/logout", authenticate, authController.logout);
    this.router.get("/me", authenticate, authController.me);
    this.router.patch("/password", authenticate, validate(AuthValidator.changePassword), authController.changePassword);
    this.router.post("/password-reset/request", validate(AuthValidator.passwordResetRequest), authController.requestPasswordReset);
    this.router.post("/password-reset/confirm", validate(AuthValidator.passwordResetConfirm), authController.confirmPasswordReset);
    this.router.post("/2fa/setup", authenticate, authController.setupTwoFactor);
    this.router.post("/2fa/verify-enable", authenticate, validate(AuthValidator.verifyEnableTwoFactor), authController.verifyEnableTwoFactor);
    this.router.post("/2fa/disable", authenticate, validate(AuthValidator.disableTwoFactor), authController.disableTwoFactor);
    this.router.post("/2fa/verify-login", validate(AuthValidator.verifyTwoFactorLogin), authController.verifyTwoFactorLogin);
  }
}

export default new AuthRoutes().router;

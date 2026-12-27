import asyncHandler from "express-async-handler";
import type { Request, Response } from "express";
import { authService } from "./auth.service";
import { onboardingService } from "./onboarding.service";
import { passwordService } from "./password.service";
import { deviceOf } from "../session/device";
import { AppError } from "../../utils/AppError";
import type {
  BecomeHostDto,
  ChangePasswordDto,
  DisableTwoFactorDto,
  EmailDto,
  GoogleOAuthDto,
  LoginInput,
  LogoutDto,
  ProfileDto,
  RefreshDto,
  RequestCodeDto,
  ResetPasswordDto,
  TwoFactorLoginDto,
  VerifyCodeDto,
  VerifyTotpDto,
} from "./auth.dto";

const userIdOf = (req: Request): string => {
  if (!req.user) throw AppError.unauthorized();
  return req.user.userId;
};

export class AuthController {
  /**
   * @description Email a sign-in code
   * @route POST /api/v1/auth/code/request
   * @access Public
   */
  readonly requestCode = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      await onboardingService.requestCode(req.body as RequestCodeDto);
      res
        .status(202)
        .json({
          success: true,
          message: "If the address can receive email, a code is on its way.",
        });
    },
  );

  /**
   * @description Verify the code, creating the account on first use
   * @route POST /api/v1/auth/code/verify
   * @access Public
   */
  readonly verifyCode = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { email, code } = req.body as VerifyCodeDto;
      const result = await onboardingService.verifyCode(
        email,
        code,
        await deviceOf(req),
      );
      res
        .status(200)
        .json({ success: true, message: "Login successful.", data: result });
    },
  );

  /**
   * @description Complete the profile
   * @route POST /api/v1/auth/onboarding/profile
   * @access Private
   */
  readonly completeProfile = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const result = await onboardingService.completeProfile(
        userIdOf(req),
        req.body as ProfileDto,
      );
      res.status(200).json({ success: true, data: result });
    },
  );

  /**
   * @description Create a workspace
   * @route POST /api/v1/auth/host/setup
   * @access Private
   */
  readonly becomeHost = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const userId = userIdOf(req);
      const result = await onboardingService.becomeHost(
        userId,
        req.body as BecomeHostDto,
        await deviceOf(req),
      );
      res
        .status(201)
        .json({ success: true, message: "Workspace created.", data: result });
    },
  );

  /**
   * @description Sign in with Google
   * @route POST /api/v1/auth/oauth/google
   * @access Public
   */
  readonly googleOAuth = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { code, codeVerifier } = req.body as GoogleOAuthDto;
      const result = await authService.loginWithGoogle(
        code,
        codeVerifier,
        await deviceOf(req),
      );
      res
        .status(200)
        .json({ success: true, message: "Login successful.", data: result });
    },
  );

  /**
   * @description Sign in with a password
   * @route POST /api/v1/auth/login
   * @access Public
   */
  readonly login = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const result = await authService.login(req.body as LoginInput);
      res
        .status(200)
        .json({ success: true, message: "Login successful.", data: result });
    },
  );

  /**
   * @description Verify the emailed login code
   * @route POST /api/v1/auth/login/verify-email-otp
   * @access Public
   */
  readonly verifyLoginEmailOtp = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { email, code } = req.body as VerifyCodeDto;
      const result = await authService.verifyLoginEmailOtp(
        email,
        code,
        await deviceOf(req),
      );
      res
        .status(200)
        .json({ success: true, message: "Login successful.", data: result });
    },
  );

  /**
   * @description Finish sign-in with a second factor
   * @route POST /api/v1/auth/2fa/verify-login
   * @access Public
   */
  readonly verifyTwoFactorLogin = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { challengeToken, code } = req.body as TwoFactorLoginDto;
      const result = await authService.verifyTwoFactorLogin(
        challengeToken,
        code,
        await deviceOf(req),
      );
      res
        .status(200)
        .json({ success: true, message: "Login successful.", data: result });
    },
  );

  /**
   * @description Rotate tokens
   * @route POST /api/v1/auth/refresh
   * @access Public
   */
  readonly refreshToken = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { refreshToken } = req.body as RefreshDto;
      const tokens = await authService.refreshToken(refreshToken);
      res.status(200).json({ success: true, ...tokens });
    },
  );

  /**
   * @description Sign out
   * @route POST /api/v1/auth/logout
   * @access Private
   */
  readonly logout = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const userId = userIdOf(req);
      const token =
        req.headers.authorization?.replace("Bearer ", "") ??
        (req.cookies as Record<string, string> | undefined)?.["jwt"] ??
        "";
      const { refreshToken } = req.body as LogoutDto;
      await authService.logout(userId, token, refreshToken, req.sessionId);
      res.clearCookie?.("jwt", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
      });
      res
        .status(200)
        .json({ success: true, message: "Logged out successfully." });
    },
  );

  /**
   * @description Current user
   * @route GET /api/v1/auth/me
   * @access Private
   */
  readonly me = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      res.status(200).json({ success: true, data: req.user });
    },
  );

  /**
   * @description Change password
   * @route PATCH /api/v1/auth/password
   * @access Private
   */
  readonly changePassword = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const result = await passwordService.changePassword(
        userIdOf(req),
        req.body as ChangePasswordDto,
      );
      res.status(200).json({ success: true, ...result });
    },
  );

  /**
   * @description Request a password reset
   * @route POST /api/v1/auth/password-reset/request
   * @access Public
   */
  readonly requestPasswordReset = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { email } = req.body as EmailDto;
      const result = await passwordService.requestPasswordReset(email);
      res.status(200).json({ success: true, message: result.message });
    },
  );

  /**
   * @description Confirm a password reset
   * @route POST /api/v1/auth/password-reset/confirm
   * @access Public
   */
  readonly confirmPasswordReset = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const result = await passwordService.confirmPasswordReset(
        req.body as ResetPasswordDto,
      );
      res.status(200).json({ success: true, message: result.message });
    },
  );

  /**
   * @description Start 2FA setup
   * @route POST /api/v1/auth/2fa/setup
   * @access Private
   */
  readonly setupTwoFactor = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const result = await authService.setupTwoFactor(userIdOf(req));
      res.status(200).json({ success: true, data: result });
    },
  );

  /**
   * @description Enable 2FA
   * @route POST /api/v1/auth/2fa/verify-enable
   * @access Private
   */
  readonly verifyEnableTwoFactor = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { token } = req.body as VerifyTotpDto;
      const result = await authService.verifyAndEnableTwoFactor(
        userIdOf(req),
        token,
      );
      res
        .status(200)
        .json({
          success: true,
          message: result.message,
          data: { backupCodes: result.backupCodes },
        });
    },
  );

  /**
   * @description Disable 2FA
   * @route POST /api/v1/auth/2fa/disable
   * @access Private
   */
  readonly disableTwoFactor = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { password } = req.body as DisableTwoFactorDto;
      const result = await authService.disableTwoFactor(
        userIdOf(req),
        password,
      );
      res.status(200).json({ success: true, message: result.message });
    },
  );
}

export const authController = new AuthController();

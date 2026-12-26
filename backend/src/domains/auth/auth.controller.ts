import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { authService, SessionDeviceMeta } from "./auth.service";
import { AppError } from "../../utils/AppError";
import { extractDeviceInfo } from "../../utils/deviceInfo";

function toDeviceType(device: string): SessionDeviceMeta["deviceType"] {
  const d = device.toLowerCase();
  if (d === "mobile") return "mobile";
  if (d === "tablet") return "tablet";
  if (d === "desktop") return "desktop";
  return "unknown";
}

const NON_GEO_LOCATIONS = new Set(["Unknown Location", "Local Network"]);

function knownOrNull(value: string): string | null {
  const v = value.trim();
  return !v || v.toLowerCase().startsWith("unknown") ? null : v;
}

function toSessionDeviceMeta(
  info: Awaited<ReturnType<typeof extractDeviceInfo>>,
): SessionDeviceMeta {
  const parts = NON_GEO_LOCATIONS.has(info.location)
    ? []
    : info.location.split(",").map((s) => s.trim()).filter(Boolean);
  const city = parts.length >= 2 ? parts[0] : null;
  const country = parts.length >= 1 ? parts[parts.length - 1] : null;

  const browser = knownOrNull(info.browser);
  const os = knownOrNull(info.os);
  const deviceLabel =
    browser && os ? `${browser} on ${os}` : (browser ?? os ?? "Unknown device");

  return {
    deviceLabel,
    deviceType: toDeviceType(info.device),
    os,
    browser,
    ipAddress: info.ipAddress,
    city,
    country,
  };
}

<<<<<<< HEAD
export class AuthController {
  /**
   * @description Initiate onboarding
   * @route POST /api/v1/auth/onboarding/initiate
   * @access Public
   */
  initiateOnboarding = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const result = await authService.initiateOnboarding(
        req.body as Parameters<typeof authService.initiateOnboarding>[0],
      );
      res.status(200).json({
        success: true,
        message: result.message,
        ...(result.debug ? { debug: result.debug } : {}),
      });
    },
  );

  /**
   * @description Register guest
   * @route POST /api/v1/auth/register/guest
   * @access Public
   */
  registerGuest = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const device = toSessionDeviceMeta(await extractDeviceInfo(req));
      const result = await authService.registerGuest(
        req.body as Parameters<typeof authService.registerGuest>[0],
        device,
      );
      res.status(201).json({
        success: true,
        message: "Account created.",
        data: result,
      });
    },
  );

  /**
   * @description Register host
   * @route POST /api/v1/auth/register/host
   * @access Public
   */
  registerHost = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const device = toSessionDeviceMeta(await extractDeviceInfo(req));
      const result = await authService.registerHost(
        req.body as Parameters<typeof authService.registerHost>[0],
        device,
      );
      res.status(201).json({
        success: true,
        message: "Host account and property created.",
        data: result,
      });
    },
  );

  /**
   * @description Verify two factor login
   * @route POST /api/v1/auth/2fa/verify-login
   * @access Public
   * @param {string} req.body.challengeToken - Challenge token
   * @param {string} req.body.code - Code
   */
  verifyTwoFactorLogin = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { challengeToken, code } = req.body as {
        challengeToken: string;
        code: string;
      };
      const device = toSessionDeviceMeta(await extractDeviceInfo(req));
      const result = await authService.verifyTwoFactorLogin(
        challengeToken,
        code,
        device,
      );
      res.status(200).json({
        success: true,
        message: "Login successful.",
        data: result,
      });
    },
  );
=======
export const VerifyTwoFactorLoginHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { challengeToken, code } = req.body as {
      challengeToken: string;
      code: string;
    };
    const device = toSessionDeviceMeta(await extractDeviceInfo(req));
    const result = await authService.verifyTwoFactorLogin(
      challengeToken,
      code,
      device,
    );
    res.status(200).json({
      success: true,
      message: "Login successful.",
      data: result,
    });
  },
);
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7

  /**
   * @description Google o auth
   * @route POST /api/v1/auth/oauth/google
   * @access Public
   * @param {string} req.body.code - Code
   * @param {string} req.body.codeVerifier - Code verifier
   */
  googleOAuth = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { code, codeVerifier } = req.body as {
        code: string;
        codeVerifier: string;
      };
      const device = toSessionDeviceMeta(await extractDeviceInfo(req));
      const result = await authService.loginWithGoogle(
        code,
        codeVerifier,
        device,
      );
      res.status(200).json({
        success: true,
        message: "Login successful.",
        data: result,
      });
    },
  );

<<<<<<< HEAD
  /**
   * @description Verify login email otp
   * @route POST /api/v1/auth/login/verify-email-otp
   * @access Public
   * @param {string} req.body.email - Email
   * @param {string} req.body.code - Code
   */
  verifyLoginEmailOtp = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { email, code } = req.body as { email: string; code: string };
      const device = toSessionDeviceMeta(await extractDeviceInfo(req));
      const tokens = await authService.verifyLoginEmailOtp(email, code, device);
=======
export const RequestCodeHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    await authService.requestCode(
      req.body as Parameters<typeof authService.requestCode>[0],
    );
    res.status(202).json({
      success: true,
      message: "If the address can receive email, a code is on its way.",
    });
  },
);

export const VerifyCodeHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { email, code } = req.body as { email: string; code: string };
    const device = toSessionDeviceMeta(await extractDeviceInfo(req));
    const result = await authService.verifyCode(email, code, device);
    res.status(200).json({
      success: true,
      message: "Login successful.",
      data: result,
    });
  },
);

export const BecomeHostHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const device = toSessionDeviceMeta(await extractDeviceInfo(req));
    const result = await authService.becomeHost(
      req.user.userId,
      req.body as Parameters<typeof authService.becomeHost>[1],
      device,
    );
    res.status(201).json({
      success: true,
      message: "Workspace created.",
      data: result,
    });
  },
);

export const VerifyLoginEmailOtpHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { email, code } = req.body as { email: string; code: string };
    const device = toSessionDeviceMeta(await extractDeviceInfo(req));
    const tokens = await authService.verifyLoginEmailOtp(email, code, device);
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7

      res.status(200).json({
        success: true,
        message: "Login successful.",
        data: tokens,
      });
    },
  );

<<<<<<< HEAD
  /**
   * @description Confirm email
   * @route POST /api/v1/auth/onboarding/confirm
   * @access Public
   */
  confirmEmail = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      await authService.confirmEmail(
        req.body as Parameters<typeof authService.confirmEmail>[0],
      );
      res.status(200).json({
        success: true,
        message: "Email verified. You may now complete registration.",
      });
    },
  );

  /**
   * @description Login auth
   * @route POST /api/v1/auth/login
   * @access Public
   */
  login = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const result = await authService.login(
        req.body as Parameters<typeof authService.login>[0],
      );
      res
        .status(200)
        .json({ success: true, message: "Login successful.", data: result });
    },
  );
=======
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7

  /**
   * @description Refresh token
   * @route POST /api/v1/auth/refresh
   * @access Public
   * @param {string} req.body.refreshToken - Refresh token
   */
  refreshToken = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { refreshToken } = req.body as { refreshToken: string };
      const result = await authService.refreshToken(refreshToken);
      res.status(200).json({
        success: true,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      });
    },
  );

  /**
   * @description Logout auth
   * @route POST /api/v1/auth/logout
   * @access Private
   * @param {string} [req.body.refreshToken] - Refresh token
   */
  logout = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();

      const token =
        req.headers.authorization?.replace("Bearer ", "") ??
        (req.cookies as Record<string, string> | undefined)?.["jwt"] ??
        "";

      const { refreshToken } = req.body as { refreshToken?: string };

      await authService.logout(
        req.user.userId,
        token,
        refreshToken,
        req.sessionId,
      );

      res.clearCookie?.("jwt", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
      });

      res.status(200).json({
        success: true,
        message: "Logged out successfully.",
      });
    },
  );

  /**
   * @description Me auth
   * @route GET /api/v1/auth/me
   * @access Private
   */
  me = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      res.status(200).json({ success: true, data: req.user });
    },
  );

  /**
   * @description Change password
   * @route PATCH /api/v1/auth/password
   * @access Private
   */
  changePassword = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      const result = await authService.changePassword(req.user.userId, req.body);
      res.status(200).json({ success: true, ...result });
    },
  );

  /**
   * @description Request password reset
   * @route POST /api/v1/auth/password-reset/request
   * @access Public
   * @param {string} req.body.email - Email
   */
  requestPasswordReset = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { email } = req.body as { email: string };
      const result = await authService.requestPasswordReset(email);
      res.status(200).json({ success: true, message: result.message });
    },
  );

  /**
   * @description Confirm password reset
   * @route POST /api/v1/auth/password-reset/confirm
   * @access Public
   */
  confirmPasswordReset = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const result = await authService.confirmPasswordReset(req.body);
      res.status(200).json({ success: true, message: result.message });
    },
  );

  /**
   * @description Resend otp
   * @route POST /api/v1/auth/onboarding/resend
   * @access Public
   * @param {string} req.body.email - Email
   */
  resendOtp = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { email } = req.body as { email: string };
      const result = await authService.resendOtp(email);
      res.status(200).json({
        success: true,
        message: result.message,
        ...(result.debug ? { debug: result.debug } : {}),
      });
    },
  );

<<<<<<< HEAD
  /**
   * @description Setup two factor
   * @route POST /api/v1/auth/2fa/setup
   * @access Private
   */
  setupTwoFactor = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      const result = await authService.setupTwoFactor(req.user.userId);
      res.status(200).json({ success: true, data: result });
    },
  );

  /**
   * @description Verify enable two factor
   * @route POST /api/v1/auth/2fa/verify-enable
   * @access Private
   * @param {string} req.body.token - Token
   */
  verifyEnableTwoFactor = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      const { token } = req.body as { token: string };
      const result = await authService.verifyAndEnableTwoFactor(
        req.user.userId,
        token,
      );
      res.status(200).json({
        success: true,
        message: result.message,
        data: { backupCodes: result.backupCodes },
      });
    },
  );
=======
export const SetupTwoFactorHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const result = await authService.setupTwoFactor(req.user.userId);
    res.status(200).json({ success: true, data: result });
  },
);
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7

  /**
   * @description Disable two factor
   * @route POST /api/v1/auth/2fa/disable
   * @access Private
   * @param {string} req.body.password - Password
   */
  disableTwoFactor = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      if (!req.user) throw AppError.unauthorized();
      const { password } = req.body as { password: string };
      const result = await authService.disableTwoFactor(
        req.user.userId,
        password,
      );
      res.status(200).json({ success: true, message: result.message });
    },
  );
}

export const authController = new AuthController();

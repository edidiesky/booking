import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { securityService } from "./security.service";
import { AppError } from "../../utils/AppError";

const VALID_PURPOSES = ["email_verify", "phone_verify", "two_factor_disable"] as const;
type OtpPurpose = typeof VALID_PURPOSES[number];

function assertPurpose(purpose: string): asserts purpose is OtpPurpose {
  if (!VALID_PURPOSES.includes(purpose as OtpPurpose)) {
    throw AppError.badRequest("Invalid verification purpose.");
  }
}

export class SecurityController {
  /**
   * @description Get security status
   * @route GET /api/v1/security/status
   * @access Private
   */
  getSecurityStatus = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const status = await securityService.getStatus(req.user.userId);
    res.status(200).json({ success: true, data: status });
  });

  /**
   * @description Set pin
   * @route POST /api/v1/security/pin
   * @access Private
   */
  setPin = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const result = await securityService.setPin(req.user.userId, req.body);
    res.status(200).json({ success: true, ...result });
  });

  /**
   * @description Change pin
   * @route PATCH /api/v1/security/pin
   * @access Private
   */
  changePin = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const result = await securityService.changePin(req.user.userId, req.body);
    res.status(200).json({ success: true, ...result });
  });

  /**
   * @description Reset pin
   * @route POST /api/v1/security/pin/reset
   * @access Private
   */
  resetPin = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const result = await securityService.resetPin(req.user.userId, req.body);
    res.status(200).json({ success: true, ...result });
  });

  /**
   * @description Request otp
   * @route POST /api/v1/security/otp/:purpose/request
   * @access Private
   * @param {string} req.params.purpose - Purpose
   */
  requestOtp = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const { purpose } = req.params as { purpose: string };
    assertPurpose(purpose);
    const result = await securityService.requestOtp(req.user.userId, purpose);
    res.status(200).json({ success: true, ...result });
  });

  /**
   * @description Verify otp
   * @route POST /api/v1/security/otp/:purpose/verify
   * @access Private
   * @param {string} req.params.purpose - Purpose
   */
  verifyOtp = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const { purpose } = req.params as { purpose: string };
    assertPurpose(purpose);
    const result = await securityService.verifyOtp(req.user.userId, purpose, req.body);
    res.status(200).json({ success: true, ...result });
  });

  /**
   * @description Set login with pin
   * @route PATCH /api/v1/security/login-with-pin
   * @access Private
   * @param {boolean} req.body.enabled - Enabled
   */
  setLoginWithPin = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const { enabled } = req.body as { enabled: boolean };
    const result = await securityService.setLoginWithPin(req.user.userId, Boolean(enabled));
    res.status(200).json({ success: true, ...result });
  });

  /**
   * @description Set country
   * @route PATCH /api/v1/security/country
   * @access Private
   */
  setCountry = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw AppError.unauthorized();
    const result = await securityService.setCountry(req.user.userId, req.body);
    res.status(200).json({ success: true, ...result });
  });
}

export const securityController = new SecurityController();

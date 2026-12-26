import { Router } from "express";
import Joi from "joi";
import asyncHandler from "express-async-handler";
import { authenticate, requireTenantMember } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/require-permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { AppError } from "../../utils/AppError";
import { payoutService } from "./payout.service";

const saveAccountSchema = Joi.object({
  bankCode: Joi.string().trim().pattern(/^\d{3,6}$/).required(),
  accountNumber: Joi.string().trim().pattern(/^\d{10}$/).required().messages({
    "string.pattern.base": "Account number must be 10 digits.",
  }),
}).required();

const router = Router();

router.use(authenticate, requireTenantMember, requirePermission("tenant", "update"));

router.get(
  "/banks",
  asyncHandler(async (_req, res) => {
    res.status(200).json({ success: true, data: await payoutService.listBanks() });
  }),
);

router.get(
  "/account",
  asyncHandler(async (req, res) => {
    const tenantId = req.tenantId ?? req.user?.tenantId;
    if (!tenantId) throw AppError.forbidden("No workspace on this account.");
    res
      .status(200)
      .json({ success: true, data: await payoutService.getAccount(tenantId) });
  }),
);

router.put(
  "/account",
  validate(saveAccountSchema),
  asyncHandler(async (req, res) => {
    const tenantId = req.tenantId ?? req.user?.tenantId;
    if (!tenantId || !req.user) throw AppError.forbidden("No workspace on this account.");
    const { bankCode, accountNumber } = req.body as {
      bankCode: string;
      accountNumber: string;
    };
    const data = await payoutService.saveAccount({
      tenantId,
      userId: req.user.userId,
      bankCode,
      accountNumber,
    });
    res.status(200).json({ success: true, message: "Payout account saved.", data });
  }),
);

export default router;

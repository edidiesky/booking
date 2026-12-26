import { Router } from "express";
import Joi from "joi";
import {
  authenticate,
  requireTenantMember,
} from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { paymentController } from "./payment.controller";
import { requirePermission } from "../../middleware/require-permission.middleware";
import { tenantPaymentsQuerySchema } from "./payment.validator";
import { paymentInitTimer } from "../../middleware/payment-init-timer.middleware";
const initPaymentSchema = Joi.object({
  bookingId: Joi.string().uuid().required(),
  gateway: Joi.string().valid("paystack", "flutterwave").required(),
  callbackUrl: Joi.string().uri().required(),
  phone: Joi.string().optional(),
});

const router = Router();

router.post(
  "/initialize",
  authenticate,
  validate(initPaymentSchema),
  paymentInitTimer,
  paymentController.initializePayment,
);
router.get("/booking/:bookingId", authenticate, paymentController.getPaymentByBooking);
router.get(
  "/tenant",
  authenticate,
  requireTenantMember,
  requirePermission("payment", "read"),
  validate(tenantPaymentsQuerySchema, "query"),
  paymentController.getTenantPayments,
);
router.get(
  "/tenant/stats",
  authenticate,
  requireTenantMember,
  requirePermission("payment", "read"),
  paymentController.getTenantPaymentStats,
);
router.post(
  "/tenant/export",
  authenticate,
  requireTenantMember,
  requirePermission("report", "export"),
  paymentController.exportTenantPayments,
);


export default router;

import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { securityController } from "./security.controller";

const router = Router();

router.get("/status",                  authenticate, securityController.getSecurityStatus);
router.post("/pin",                    authenticate, securityController.setPin);
router.patch("/pin",                   authenticate, securityController.changePin);
router.post("/pin/reset",              authenticate, securityController.resetPin);
router.post("/otp/:purpose/request",   authenticate, securityController.requestOtp);
router.post("/otp/:purpose/verify",    authenticate, securityController.verifyOtp);
router.patch("/login-with-pin",        authenticate, securityController.setLoginWithPin);
router.patch("/country",               authenticate, securityController.setCountry);

export default router;
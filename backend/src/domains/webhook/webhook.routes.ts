import { Router } from "express";
import { webhookController } from "./webhook.controller";

const router = Router();

router.post("/:gateway", webhookController.handleWebhook);

export default router;

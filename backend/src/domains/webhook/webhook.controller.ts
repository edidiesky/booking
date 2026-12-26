import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { webhookService } from "./webhook.service";
import { AppError } from "../../utils/AppError";
import logger from "../../utils/logger";
import { PaymentGateway } from "../../types";

const SIGNATURE_HEADERS: Partial<Record<PaymentGateway, string>> = {
  paystack: "x-paystack-signature",
  flutterwave: "verif-hash",
};

export class WebhookController {
  /**
   * @description Handle webhook
   * @route POST /api/v1/webhooks/:gateway
   * @access Public
   * @param {string} req.params.gateway - Gateway
   * @param {string} req.body.toString - To string
   */
  handleWebhook = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const gateway = req.params["gateway"] as PaymentGateway;
      const validGateways: PaymentGateway[] = ["paystack", "flutterwave"];

      if (!validGateways.includes(gateway)) {
        throw AppError.badRequest(`Unsupported gateway: ${gateway}`);
      }
      const signatureHeader = SIGNATURE_HEADERS[gateway];
      const signature = signatureHeader
        ? (req.headers[signatureHeader] as string)
        : undefined;
  logger.info("webhook_body_debug", {
    isBuffer: Buffer.isBuffer(req.body),
    bodyType: typeof req.body,
    bodyPreview: Buffer.isBuffer(req.body) ? req.body.toString("utf8").slice(0, 80) : JSON.stringify(req.body).slice(0, 80),
  });
      // Errors are not caught: a non-2xx answer makes the gateway redeliver.
      await webhookService.process(gateway, req.body, signature);

      res.status(200).json({ message: "Received." });
    },
  );
}

export const webhookController = new WebhookController();

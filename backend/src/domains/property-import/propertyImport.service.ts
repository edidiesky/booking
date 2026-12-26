import { v2 as cloudinary } from "cloudinary";
import { nanoid } from "nanoid";
import {
  PROPERTY_IMPORT_QUEUE,
  importBatchRepository,
  importFolderForTenant,
  isImportFileForTenant,
  logger,
  type ImportBatchRow,
} from "@booking/shared";
import { AppError } from "../../utils/AppError";

import { getRabbitMQChannel } from "../../messaging/connection";
import type { UploadSignature, ImportSnapshot } from "./propertyImport.dto";
export type { UploadSignature, ImportSnapshot };

export function toSnapshot(b: ImportBatchRow): ImportSnapshot {
  return {
    batchId: b.id,
    status: b.status,
    progress: b.progress,
    fileName: b.file_name,
    totals: b.totals,
    errors: b.errors,
    createdProperties: b.created_properties,
    failureReason: b.failure_reason,
    createdAt: b.created_at,
    completedAt: b.completed_at,
  };
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw AppError.serviceUnavailable("File uploads are not configured.");
  return v;
}

export class PropertyImportService {
  /**
   * @description Signs a Cloudinary upload for one exact public_id inside this tenant's import folder.
   * @param {string} tenantId - Tenant id
   * @returns {UploadSignature} The result of create upload signature
   */
  createUploadSignature(tenantId: string): UploadSignature {
    const cloudName = requireEnv("CLOUDINARY_CLOUD_NAME");
    const apiKey = requireEnv("CLOUDINARY_API_KEY");
    const apiSecret = requireEnv("CLOUDINARY_API_SECRET");
    const timestamp = Math.floor(Date.now() / 1000);
    // Raw files keep the extension as part of the public_id.
    const publicId = `${importFolderForTenant(tenantId)}${nanoid(16)}.csv`;
    const signature = cloudinary.utils.api_sign_request(
      { public_id: publicId, timestamp },
      apiSecret,
    );
    return {
      cloudName,
      apiKey,
      timestamp,
      signature,
      publicId,
      uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/raw/upload`,
    };
  }

  /**
   * @description Start import
   * @param {object} input - Input
   * @returns {Promise<ImportSnapshot>} The result of start import
   */
  async startImport(input: {
    tenantId: string;
    userId: string;
    filePublicId: string;
    fileName?: string;
  }): Promise<ImportSnapshot> {
    if (!isImportFileForTenant(input.filePublicId, input.tenantId)) {
      throw AppError.badRequest("Upload the file again before sending it.");
    }

    let batch: ImportBatchRow;
    try {
      // Committed on its own connection before publishing (see repository).
      batch = await importBatchRepository.create({
        tenantId: input.tenantId,
        createdBy: input.userId,
        filePublicId: input.filePublicId,
        fileName: input.fileName || null,
      });
    } catch (err) {
      if ((err as { code?: string }).code === "23505") {
        throw AppError.conflict("This file is already being imported.");
      }
      throw err;
    }

    const { exchange, routingKey } = PROPERTY_IMPORT_QUEUE;
    try {
      const channel = getRabbitMQChannel();
      // Idempotent. Publishing to an exchange that does not exist yet closes
      // the channel, which happens if the API boots before the worker.
      await channel.assertExchange(exchange, "topic", { durable: true });
      channel.publish(
        exchange,
        routingKey,
        Buffer.from(
          JSON.stringify({
            batchId: batch.id,
            tenantId: input.tenantId,
            userId: input.userId,
            filePublicId: input.filePublicId,
          }),
        ),
        {
          persistent: true,
          contentType: "application/json",
          messageId: batch.id,
        },
      );
    } catch (err) {
      logger.error("property_import_publish_failed", {
        event: "property_import_publish_failed",
        batchId: batch.id,
        error: (err as Error).message,
      });
      // Do not leave a batch stuck in "queued" forever.
      await importBatchRepository.fail(
        batch.id,
        "The import could not be started. Send the file again.",
      );
      throw AppError.serviceUnavailable(
        "The import could not be started. Please try again.",
      );
    }

    return toSnapshot(batch);
  }

  /**
   * @description Get import
   * @param {string} tenantId - Tenant id
   * @param {string} batchId - Batch id
   * @returns {Promise<ImportSnapshot>} The result of get import
   */
  async getImport(tenantId: string, batchId: string): Promise<ImportSnapshot> {
    const batch = await importBatchRepository.findForTenant(batchId, tenantId);
    if (!batch) throw AppError.notFound("Import not found.");
    return toSnapshot(batch);
  }

  /**
   * @description List imports
   * @param {string} tenantId - Tenant id
   * @returns {Promise<ImportSnapshot[]>} The result of list imports
   */
  async listImports(tenantId: string): Promise<ImportSnapshot[]> {
    return (await importBatchRepository.listForTenant(tenantId)).map(
      toSnapshot,
    );
  }

  /**
   * @description Find for tenant import batch
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  findForTenantImportBatch(...args: Parameters<typeof importBatchRepository.findForTenant>) {
    return importBatchRepository.findForTenant(...args);
  }
}

export const propertyImportService = new PropertyImportService();

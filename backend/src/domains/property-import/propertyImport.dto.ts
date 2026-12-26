import type { ImportBatchRow } from "@booking/shared";

export interface UploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  publicId: string;
  uploadUrl: string;
}

export interface ImportSnapshot {
  batchId: string;
  status: ImportBatchRow["status"];
  progress: number;
  fileName: string | null;
  totals: ImportBatchRow["totals"];
  errors: ImportBatchRow["errors"];
  createdProperties: ImportBatchRow["created_properties"];
  failureReason: string | null;
  createdAt: string;
  completedAt: string | null;
}

import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { jobController } from "./job.controller";

const router = Router();

router.get("/:jobType/:jobId", authenticate, jobController.getJobState);

// Live push instead
router.get("/:jobType/:jobId/stream", authenticate, jobController.streamJob);

export default router;

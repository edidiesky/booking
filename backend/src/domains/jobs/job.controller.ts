import asyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { AppError } from "../../utils/AppError";
import { jobService } from "./job.service";

export class JobController {
  /**
   * @description Get job state
   * @route GET /api/v1/jobs/:jobType/:jobId
   * @access Private
   * @param {string} req.params.jobType - Job type
   * @param {string} req.params.jobId - Job id
   */
  getJobState = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { jobType, jobId } = req.params as { jobType: string; jobId: string };
    const state = await jobService.getState(jobType, jobId);
    if (!state) throw AppError.notFound("Job not found or expired.");
    res.status(200).json({ success: true, data: state });
  });

  /**
   * @description Stream job
   * @route GET /api/v1/jobs/:jobType/:jobId/stream
   * @access Private
   * @param {string} req.params.jobType - Job type
   * @param {string} req.params.jobId - Job id
   */
  streamJob = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { jobType, jobId } = req.params as { jobType: string; jobId: string };

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    const send = (payload: unknown) => {
      res.write(`event: job_progress\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    const current = await jobService.getState(jobType, jobId);
    if (current) send(current);

    const unsubscribe = await jobService.subscribe(jobType, jobId, send);

    req.on("close", () => {
      void unsubscribe();
    });
  });
}

export const jobController = new JobController();

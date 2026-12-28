import { describe, it, expect, jest } from "@jest/globals";
import { jobController } from "./job.controller";
import { jobService } from "./job.service";

jest.mock("express-async-handler", () => ({
  __esModule: true,
  default: (fn: any) => (req: any, res: any, next: any) => Promise.resolve(fn(req, res, next)).catch(next),
}));
jest.mock("./job.service", () => ({ jobService: { getState: jest.fn(), subscribe: jest.fn() } }));

type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const jobs = jobService as unknown as Mocked;

describe("jobController.streamJob", () => {
  // Pub/sub keeps no history: an update published before we subscribe is gone.
  it("does not lose a job that finishes while the stream is opening", async () => {
    let stored = { status: "processing" };
    let listener: ((p: unknown) => void) | undefined;
    const finish = () => {
      stored = { status: "completed" };
      listener?.(stored);
    };
    jobs.getState!.mockImplementation(async () => {
      const snapshot = stored;
      finish(); // the worker completes right after this read
      return snapshot;
    });
    jobs.subscribe!.mockImplementation(async (_type: string, _id: string, onMessage: (p: unknown) => void) => {
      listener = onMessage;
      return async () => undefined;
    });
    const res = { setHeader: jest.fn(), flushHeaders: jest.fn(), write: jest.fn<(chunk: string) => boolean>() };

    await jobController.streamJob(
      { params: { jobType: "export", jobId: "j-1" }, on: jest.fn() } as never, res as never, jest.fn(),
    );

    expect(res.write.mock.calls.map((c) => c[0]).join("")).toContain("completed");
  });
});

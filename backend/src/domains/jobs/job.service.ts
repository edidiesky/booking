import { jobRepository } from "@booking/shared";
export class JobService {
  /**
   * @description Get state
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  getState(...args: Parameters<typeof jobRepository.getState>) {
    return jobRepository.getState(...args);
  }

  /**
   * @description Subscribe job
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  subscribe(...args: Parameters<typeof jobRepository.subscribe>) {
    return jobRepository.subscribe(...args);
  }
}

export const jobService = new JobService();

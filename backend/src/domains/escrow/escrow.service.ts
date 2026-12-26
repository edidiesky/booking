import { escrowRepository } from "./escrow.repository";
import { auditRepository } from "../audit/audit.repository";
export class EscrowService {
  /**
   * @description List by tenant
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  listByTenant(...args: Parameters<typeof escrowRepository.listByTenant>) {
    return escrowRepository.listByTenant(...args);
  }

  /**
   * @description Count by tenant
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  countByTenant(...args: Parameters<typeof escrowRepository.countByTenant>) {
    return escrowRepository.countByTenant(...args);
  }

  /**
   * @description Get stats for tenant
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  getStatsForTenant(...args: Parameters<typeof escrowRepository.getStatsForTenant>) {
    return escrowRepository.getStatsForTenant(...args);
  }

  /**
   * @description Find by booking id
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  findByBookingId(...args: Parameters<typeof escrowRepository.findByBookingId>) {
    return escrowRepository.findByBookingId(...args);
  }

  /**
   * @description Record audit entry
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  logAudit(...args: Parameters<typeof auditRepository.log>) {
    return auditRepository.log(...args);
  }
}

export const escrowService = new EscrowService();

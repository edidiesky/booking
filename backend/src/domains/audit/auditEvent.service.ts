import { auditEventRepository } from "./auditEvent.repository";
export class AuditEventService {
  /**
   * @description List audit events
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  list(...args: Parameters<typeof auditEventRepository.list>) {
    return auditEventRepository.list(...args);
  }

  /**
   * @description Count audit event
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  count(...args: Parameters<typeof auditEventRepository.count>) {
    return auditEventRepository.count(...args);
  }

  /**
   * @description Get by id
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  getById(...args: Parameters<typeof auditEventRepository.getById>) {
    return auditEventRepository.getById(...args);
  }
}

export const auditEventService = new AuditEventService();

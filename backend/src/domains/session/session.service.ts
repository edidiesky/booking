import { sessionRepository } from "./session.repository";
import { sessionVersionRepository } from "../auth/sessionVersion.repository";
import { auditEventRepository } from "../audit/auditEvent.repository";
import { auditRepository } from "../audit/audit.repository";
export class SessionService {
  /**
   * @description Revoke session
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  revoke(...args: Parameters<typeof sessionRepository.revoke>) {
    return sessionRepository.revoke(...args);
  }

  /**
   * @description Bump session version
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  bumpSessionVersion(...args: Parameters<typeof sessionVersionRepository.bump>) {
    return sessionVersionRepository.bump(...args);
  }

  /**
   * @description List active
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  listActive(...args: Parameters<typeof sessionRepository.listActive>) {
    return sessionRepository.listActive(...args);
  }

  /**
   * @description List for user admin
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  listForUserAdmin(...args: Parameters<typeof sessionRepository.listForUserAdmin>) {
    return sessionRepository.listForUserAdmin(...args);
  }

  /**
   * @description Find by id
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  findById(...args: Parameters<typeof sessionRepository.findById>) {
    return sessionRepository.findById(...args);
  }

  /**
   * @description Record audit event
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  recordAuditEvent(...args: Parameters<typeof auditEventRepository.record>) {
    return auditEventRepository.record(...args);
  }

  /**
   * @description Record audit entry
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  logAudit(...args: Parameters<typeof auditRepository.log>) {
    return auditRepository.log(...args);
  }

  /**
   * @description Revoke all for user
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  revokeAllForUser(...args: Parameters<typeof sessionRepository.revokeAllForUser>) {
    return sessionRepository.revokeAllForUser(...args);
  }

  /**
   * @description Admin revoke
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  adminRevoke(...args: Parameters<typeof sessionRepository.adminRevoke>) {
    return sessionRepository.adminRevoke(...args);
  }
}

export const sessionService = new SessionService();

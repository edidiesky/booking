import { auditRepository } from "./audit.repository";
import type { ListTenantAuditLogsQuery } from "./audit.dto";
export type { ListTenantAuditLogsQuery };

export class AuditService {
  /**
   * @description List tenant audit logs
   * @param {string} tenantId - Tenant id
   * @param {ListTenantAuditLogsQuery} q - Q
   * @returns The result of list tenant audit logs
   */
  async listTenantAuditLogs(tenantId: string, q: ListTenantAuditLogsQuery) {
    return auditRepository.listByTenant(tenantId, q.page, q.limit, {
      actions:  q.actions ? q.actions.split(",") : undefined,
      search:   q.search,
      dateFrom: q.dateFrom,
      dateTo:   q.dateTo,
    });
  }

  /**
   * @description List my audit logs
   * @param {string} userId - User id
   * @param {number} page - Page
   * @param {number} limit - Limit
   * @returns The result of list my audit logs
   */
  async listMyAuditLogs(userId: string, page: number, limit: number) {
    return auditRepository.listByUser(userId, page, limit);
  }
}

export const auditService = new AuditService();
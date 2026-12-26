export interface ListTenantAuditLogsQuery {
  page:      number;
  limit:     number;
  actions?:  string;
  search?:   string;
  dateFrom?: string;
  dateTo?:   string;
}

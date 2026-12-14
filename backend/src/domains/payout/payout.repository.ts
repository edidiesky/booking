import { queryOne } from "@booking/shared";

export interface PayoutAccountRow {
  tenant_id: string;
  provider: string;
  recipient_code: string;
  bank_code: string;
  bank_name: string;
  account_name: string;
  account_number_last4: string;
  updated_at: Date;
}

export const payoutRepository = {
  findByTenant(tenantId: string): Promise<PayoutAccountRow | null> {
    return queryOne<PayoutAccountRow>(
      `SELECT * FROM tenant_payout_accounts WHERE tenant_id = $1`,
      [tenantId],
    );
  },

  upsert(input: {
    tenantId: string;
    recipientCode: string;
    bankCode: string;
    bankName: string;
    accountName: string;
    last4: string;
    updatedBy: string;
  }): Promise<PayoutAccountRow | null> {
    return queryOne<PayoutAccountRow>(
      `INSERT INTO tenant_payout_accounts
         (tenant_id, recipient_code, bank_code, bank_name, account_name,
          account_number_last4, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (tenant_id) DO UPDATE SET
         recipient_code       = EXCLUDED.recipient_code,
         bank_code            = EXCLUDED.bank_code,
         bank_name            = EXCLUDED.bank_name,
         account_name         = EXCLUDED.account_name,
         account_number_last4 = EXCLUDED.account_number_last4,
         updated_by           = EXCLUDED.updated_by,
         updated_at           = now()
       RETURNING *`,
      [
        input.tenantId,
        input.recipientCode,
        input.bankCode,
        input.bankName,
        input.accountName,
        input.last4,
        input.updatedBy,
      ],
    );
  },
};

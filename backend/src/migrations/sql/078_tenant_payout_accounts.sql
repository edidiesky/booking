/* 078: one payout destination per tenant.

   Only the last 4 digits of the account number are stored. The provider
   recipient code is what transfers use, so the full number never needs to
   live in our database. Same RLS shape as 076, including the NULLIF wrap. */

CREATE TABLE IF NOT EXISTS tenant_payout_accounts (
  tenant_id            UUID        PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  provider             TEXT        NOT NULL DEFAULT 'paystack',
  recipient_code       TEXT        NOT NULL,
  bank_code            TEXT        NOT NULL,
  bank_name            TEXT        NOT NULL,
  account_name         TEXT        NOT NULL,
  account_number_last4 CHAR(4)     NOT NULL,
  updated_by           UUID,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE tenant_payout_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_payout_accounts FORCE  ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON tenant_payout_accounts;
CREATE POLICY tenant_isolation ON tenant_payout_accounts
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

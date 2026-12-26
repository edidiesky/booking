/* 076: seller-customisable storefront.

   storefront_drafts   one editable draft per tenant, optimistic-locked by rev.
   storefront_versions immutable published snapshots, exactly one is_live per tenant.

   Drafts are private (tenant_isolation only). Live versions are readable by
   anyone, same pattern as 071, so guests can load a storefront without a
   tenant session.

   The tenant_isolation policies wrap the setting in NULLIF: after a
   tenant-scoped transaction ends, a reused pooled connection reports the
   setting as '' (not NULL), and ''::uuid throws, which would break every
   guest read on that connection. */

CREATE TABLE IF NOT EXISTS storefront_drafts (
  tenant_id  UUID        PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  config     JSONB       NOT NULL,
  rev        INTEGER     NOT NULL DEFAULT 1,
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS storefront_versions (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  version      INTEGER     NOT NULL,
  source_rev   INTEGER     NOT NULL,
  config       JSONB       NOT NULL,
  is_live      BOOLEAN     NOT NULL DEFAULT false,
  published_by UUID,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, version)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_storefront_one_live_per_tenant
  ON storefront_versions (tenant_id) WHERE is_live;

ALTER TABLE storefront_drafts   ENABLE ROW LEVEL SECURITY;
ALTER TABLE storefront_drafts   FORCE  ROW LEVEL SECURITY;
ALTER TABLE storefront_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE storefront_versions FORCE  ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON storefront_drafts;
CREATE POLICY tenant_isolation ON storefront_drafts
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS tenant_isolation ON storefront_versions;
CREATE POLICY tenant_isolation ON storefront_versions
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS public_read_live ON storefront_versions;
CREATE POLICY public_read_live ON storefront_versions
  FOR SELECT
  USING (is_live);

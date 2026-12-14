/* 077: platform-admin monitoring of storefronts.

   Admins need to see every tenant, but tenants, storefront_* and properties are
   FORCE ROW LEVEL SECURITY, so a plain SELECT under booking_app sees nothing
   without a tenant session. Same convention as 074/075: read-only SECURITY
   DEFINER functions, execute granted to the app roles only.

   What is exposed is what the public already sees plus operational health.
   Draft content is deliberately NOT returned: a seller's work in progress is
   private until they publish. */

CREATE OR REPLACE FUNCTION public.storefront_admin_rows()
RETURNS TABLE (
  tenant_id               uuid,
  tenant_name             text,
  owner_email             text,
  tenant_status           text,
  subdomain               text,
  custom_domain           text,
  custom_domain_status    text,
  live_version            integer,
  live_published_at       timestamptz,
  draft_updated_at        timestamptz,
  has_unpublished_changes boolean,
  active_listings         integer,
  created_at              timestamptz,
  health                  text[]
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH listings AS (
    SELECT p.tenant_id AS tid, count(*)::int AS n
    FROM properties p
    WHERE p.status = 'active'
    GROUP BY p.tenant_id
  ),
  base AS (
    SELECT
      t.id                          AS tid,
      t.name                        AS tname,
      u.email                       AS owner_email,
      t.status::text                AS tstatus,
      t.subdomain                   AS subdomain,
      t.custom_domain               AS custom_domain,
      t.custom_domain_status::text  AS domain_status,
      v.version                     AS live_version,
      v.published_at                AS live_published_at,
      d.updated_at                  AS draft_updated_at,
      (d.rev IS NOT NULL AND d.rev IS DISTINCT FROM v.source_rev) AS unpublished,
      COALESCE(l.n, 0)              AS listings,
      t.created_at                  AS created_at
    FROM tenants t
    LEFT JOIN users u               ON u.id = t.owner_user_id
    LEFT JOIN storefront_versions v ON v.tenant_id = t.id AND v.is_live
    LEFT JOIN storefront_drafts d   ON d.tenant_id = t.id
    LEFT JOIN listings l            ON l.tid = t.id
  )
  SELECT
    b.tid, b.tname, b.owner_email, b.tstatus, b.subdomain, b.custom_domain,
    b.domain_status, b.live_version, b.live_published_at, b.draft_updated_at,
    b.unpublished, b.listings, b.created_at,
    array_remove(ARRAY[
      CASE WHEN b.tstatus <> 'active' THEN 'suspended' END,
      CASE WHEN b.subdomain IS NULL AND b.domain_status <> 'verified' THEN 'no_address' END,
      CASE WHEN b.domain_status = 'failed'  THEN 'domain_failed' END,
      CASE WHEN b.domain_status = 'pending' THEN 'domain_pending' END,
      CASE WHEN b.listings = 0 THEN 'no_listings' END
    ], NULL)
  FROM base b;
$$;

CREATE OR REPLACE FUNCTION public.storefront_admin_overview(
  p_search text,
  p_filter text,
  p_limit  integer,
  p_offset integer
)
RETURNS TABLE (
  tenant_id               uuid,
  tenant_name             text,
  owner_email             text,
  tenant_status           text,
  subdomain               text,
  custom_domain           text,
  custom_domain_status    text,
  live_version            integer,
  live_published_at       timestamptz,
  draft_updated_at        timestamptz,
  has_unpublished_changes boolean,
  active_listings         integer,
  created_at              timestamptz,
  health                  text[],
  total_count             bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.*, count(*) OVER () AS total_count
  FROM public.storefront_admin_rows() r
  WHERE (
      p_search IS NULL
      OR r.tenant_name   ILIKE '%' || p_search || '%'
      OR r.subdomain     ILIKE '%' || p_search || '%'
      OR r.custom_domain ILIKE '%' || p_search || '%'
      OR r.owner_email   ILIKE '%' || p_search || '%'
    )
    AND CASE p_filter
      WHEN 'attention'      THEN cardinality(r.health) > 0
      WHEN 'customised'     THEN r.live_version IS NOT NULL
      WHEN 'default'        THEN r.live_version IS NULL
      WHEN 'domain_issues'  THEN r.health && ARRAY['domain_failed', 'domain_pending']
      ELSE true
    END
  ORDER BY (cardinality(r.health) > 0) DESC, r.created_at DESC, r.tenant_id
  LIMIT p_limit OFFSET p_offset;
$$;

CREATE OR REPLACE FUNCTION public.storefront_admin_stats()
RETURNS TABLE (
  total          integer,
  reachable      integer,
  customised     integer,
  needs_attention integer,
  domain_pending integer,
  domain_failed  integer,
  no_listings    integer,
  suspended      integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    count(*)::int,
    count(*) FILTER (WHERE NOT ('suspended' = ANY(r.health)) AND NOT ('no_address' = ANY(r.health)))::int,
    count(*) FILTER (WHERE r.live_version IS NOT NULL)::int,
    count(*) FILTER (WHERE cardinality(r.health) > 0)::int,
    count(*) FILTER (WHERE 'domain_pending' = ANY(r.health))::int,
    count(*) FILTER (WHERE 'domain_failed'  = ANY(r.health))::int,
    count(*) FILTER (WHERE 'no_listings'    = ANY(r.health))::int,
    count(*) FILTER (WHERE 'suspended'      = ANY(r.health))::int
  FROM public.storefront_admin_rows() r;
$$;

/* Detail: the row, the config guests currently see, and the publish history. */
CREATE OR REPLACE FUNCTION public.storefront_admin_detail(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'tenant',     to_jsonb(r),
    'liveConfig', (SELECT v.config FROM storefront_versions v
                   WHERE v.tenant_id = p_tenant_id AND v.is_live),
    'versions',   COALESCE((
      SELECT jsonb_agg(h ORDER BY h.version DESC)
      FROM (
        SELECT v.version, v.is_live AS "isLive", v.published_at AS "publishedAt",
               u.email AS "publishedBy"
        FROM storefront_versions v
        LEFT JOIN users u ON u.id = v.published_by
        WHERE v.tenant_id = p_tenant_id
        ORDER BY v.version DESC
        LIMIT 50
      ) h
    ), '[]'::jsonb)
  )
  FROM public.storefront_admin_rows() r
  WHERE r.tenant_id = p_tenant_id;
$$;

REVOKE ALL ON FUNCTION public.storefront_admin_rows()                          FROM PUBLIC;
REVOKE ALL ON FUNCTION public.storefront_admin_overview(text, text, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.storefront_admin_stats()                         FROM PUBLIC;
REVOKE ALL ON FUNCTION public.storefront_admin_detail(uuid)                    FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.storefront_admin_overview(text, text, integer, integer),
                          public.storefront_admin_stats(),
                          public.storefront_admin_detail(uuid)
  TO booking_app, booking_worker;

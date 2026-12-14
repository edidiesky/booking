import {
  AppError,
  redisClient,
  requestContext,
  withTransaction,
} from "@booking/shared";
import { tenantRepository } from "../tenant/tenant.repository";
import { auditEventRepository } from "../audit/auditEvent.repository";
import { storefrontRepository } from "./storefront.repository";
import {
  DEFAULT_STOREFRONT_CONFIG,
  type StorefrontConfig,
} from "./storefront.schema";

const HOST_CACHE_TTL_S = 60;
const MISS_TTL_S = 30;
const MISS = "__none__";

export interface PublicStorefront {
  tenantId: string;
  tenantName: string;
  avatarUrl: string | null;
  bio: string | null;
  city: string | null;
  config: StorefrontConfig;
}

const hostKey = (host: string) => `storefront:host:${host}`;

export const normalizeHost = (raw: string): string =>
  raw.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");

const findByHost = (host: string) => {
  const platform = process.env.PLATFORM_DOMAIN;
  if (platform && host.endsWith(`.${platform}`)) {
    const subdomain = host.slice(0, -(platform.length + 1));
    if (subdomain.includes(".")) return Promise.resolve(null);
    return storefrontRepository.findBySubdomain(subdomain);
  }
  return storefrontRepository.findByVerifiedCustomDomain(host);
};

const invalidateHostCache = async (tenantId: string): Promise<void> => {
  const tenant = await tenantRepository.findById(tenantId);
  if (!tenant) return;
  const platform = process.env.PLATFORM_DOMAIN;
  const hosts: string[] = [];
  if (tenant.subdomain && platform) hosts.push(`${tenant.subdomain}.${platform}`);
  if (tenant.custom_domain) hosts.push(tenant.custom_domain);
  if (hosts.length) await redisClient.del(...hosts.map(hostKey));
};

const audit = (
  tenantId: string,
  actorUserId: string,
  action: string,
  after: Record<string, number>,
  client: Parameters<typeof auditEventRepository.record>[1],
) =>
  auditEventRepository.record(
    {
      tenantId,
      actor: { type: "user", id: actorUserId },
      action,
      targetType: "storefront",
      targetId: tenantId,
      after,
      outcome: "allowed",
      requestId: requestContext.get()?.requestId,
    },
    client,
  );

export const storefrontService = {
  async resolveByHost(rawHost: string): Promise<PublicStorefront | null> {
    const host = normalizeHost(rawHost);
    const cached = await redisClient.get(hostKey(host));
    if (cached === MISS) return null;
    if (cached) return JSON.parse(cached) as PublicStorefront;

    const row = await findByHost(host);
    if (!row) {
      await redisClient.set(hostKey(host), MISS, "EX", MISS_TTL_S);
      return null;
    }

    const result: PublicStorefront = {
      tenantId: row.id,
      tenantName: row.name,
      avatarUrl: row.avatar_url,
      bio: row.bio,
      city: row.city,
      config: row.config ?? DEFAULT_STOREFRONT_CONFIG,
    };
    await redisClient.set(
      hostKey(host),
      JSON.stringify(result),
      "EX",
      HOST_CACHE_TTL_S,
    );
    return result;
  },

  async getEditorState(tenantId: string) {
    const [draft, live] = await Promise.all([
      storefrontRepository.findDraft(tenantId),
      storefrontRepository.findLiveVersion(tenantId),
    ]);
    return {
      config: draft?.config ?? DEFAULT_STOREFRONT_CONFIG,
      rev: draft?.rev ?? 0,
      liveVersion: live?.version ?? null,
      hasUnpublishedChanges: draft ? draft.rev !== live?.source_rev : false,
    };
  },

  async saveDraft(
    tenantId: string,
    userId: string,
    config: StorefrontConfig,
    expectedRev: number,
  ) {
    const row =
      expectedRev === 0
        ? await storefrontRepository.insertDraft(tenantId, config, userId)
        : await storefrontRepository.updateDraft(
            tenantId,
            config,
            expectedRev,
            userId,
          );
    if (!row) {
      throw AppError.conflict(
        "The storefront was changed elsewhere. Reload to continue.",
      );
    }
    return { config: row.config, rev: row.rev };
  },

  async publish(tenantId: string, userId: string, expectedRev: number) {
    const version = await withTransaction(async (client) => {
      const draft = await storefrontRepository.lockDraft(tenantId, client);
      if (!draft) throw AppError.badRequest("Nothing to publish yet.");
      if (draft.rev !== expectedRev) {
        throw AppError.conflict(
          "The storefront was changed elsewhere. Reload to continue.",
        );
      }
      const next = await storefrontRepository.nextVersion(tenantId, client);
      await storefrontRepository.clearLive(tenantId, client);
      await storefrontRepository.insertLiveVersion(
        {
          tenantId,
          version: next,
          sourceRev: draft.rev,
          config: draft.config,
          userId,
        },
        client,
      );
      await audit(tenantId, userId, "storefront.published", { version: next }, client);
      return next;
    });
    await invalidateHostCache(tenantId);
    return { version };
  },

  async rollback(tenantId: string, userId: string, version: number) {
    await withTransaction(async (client) => {
      await storefrontRepository.clearLive(tenantId, client);
      const found = await storefrontRepository.setLive(tenantId, version, client);
      if (!found) throw AppError.notFound("Version not found.");
      await audit(tenantId, userId, "storefront.rolled_back", { version }, client);
    });
    await invalidateHostCache(tenantId);
    return { version };
  },

  async listVersions(tenantId: string) {
    const rows = await storefrontRepository.listVersions(tenantId);
    return rows.map((r) => ({
      version: r.version,
      isLive: r.is_live,
      publishedAt: r.published_at,
    }));
  },
};

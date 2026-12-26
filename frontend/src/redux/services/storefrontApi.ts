import { apiSlice } from "./apiSlice";
import { ADMIN_URL, STOREFRONT_URL } from "@/constants/api";
import type { StorefrontConfig } from "@/lib/storefrontTheme";

export interface PublicStorefront {
  tenantId: string;
  tenantName: string;
  avatarUrl: string | null;
  bio: string | null;
  city: string | null;
  config: StorefrontConfig;
}

export interface StorefrontEditorState {
  config: StorefrontConfig;
  rev: number;
  liveVersion: number | null;
  hasUnpublishedChanges: boolean;
}

export interface StorefrontVersion {
  version: number;
  isLive: boolean;
  publishedAt: string;
}

export type StorefrontHealthFlag =
  | "suspended"
  | "no_address"
  | "domain_failed"
  | "domain_pending"
  | "no_listings";

export type StorefrontFilter = "all" | "attention" | "customised" | "default" | "domain_issues";

export interface AdminStorefront {
  tenantId: string;
  tenantName: string;
  ownerEmail: string | null;
  tenantStatus: string;
  subdomain: string | null;
  customDomain: string | null;
  customDomainStatus: "none" | "pending" | "verified" | "failed";
  url: string | null;
  liveVersion: number | null;
  livePublishedAt: string | null;
  draftUpdatedAt: string | null;
  hasUnpublishedChanges: boolean;
  activeListings: number;
  createdAt: string;
  health: StorefrontHealthFlag[];
}

export interface AdminStorefrontList {
  storefronts: AdminStorefront[];
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
}

export interface AdminStorefrontStats {
  total: number;
  reachable: number;
  customised: number;
  needsAttention: number;
  domainPending: number;
  domainFailed: number;
  noListings: number;
  suspended: number;
}

export interface AdminStorefrontDetail {
  storefront: AdminStorefront;
  liveConfig: StorefrontConfig | null;
  versions: { version: number; isLive: boolean; publishedAt: string; publishedBy: string | null }[];
}

interface Envelope<T> {
  success: boolean;
  data: T;
}
const unwrap = <T>(res: Envelope<T>) => res.data;

export const storefrontApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getStorefrontByHost: builder.query<PublicStorefront, string>({
      query: (host) => ({ url: `${STOREFRONT_URL}/by-host`, params: { host } }),
      transformResponse: unwrap<PublicStorefront>,
    }),
    getStorefrontDraft: builder.query<StorefrontEditorState, void>({
      query: () => ({ url: `${STOREFRONT_URL}/draft` }),
      transformResponse: unwrap<StorefrontEditorState>,
      providesTags: ["Storefront"],
    }),
    saveStorefrontDraft: builder.mutation<
      { config: StorefrontConfig; rev: number },
      { config: StorefrontConfig; expectedRev: number }
    >({
      query: (body) => ({ url: `${STOREFRONT_URL}/draft`, method: "PUT", body }),
      transformResponse: unwrap<{ config: StorefrontConfig; rev: number }>,
      invalidatesTags: ["Storefront"],
    }),
    publishStorefront: builder.mutation<{ version: number }, { expectedRev: number }>({
      query: (body) => ({ url: `${STOREFRONT_URL}/publish`, method: "POST", body }),
      transformResponse: unwrap<{ version: number }>,
      invalidatesTags: ["Storefront"],
    }),
    listStorefrontVersions: builder.query<StorefrontVersion[], void>({
      query: () => ({ url: `${STOREFRONT_URL}/versions` }),
      transformResponse: unwrap<StorefrontVersion[]>,
      providesTags: ["Storefront"],
    }),
    listAdminStorefronts: builder.query<
      AdminStorefrontList,
      { page: number; limit: number; search: string; filter: StorefrontFilter }
    >({
      query: (params) => ({ url: `${ADMIN_URL}/storefronts`, params }),
      transformResponse: unwrap<AdminStorefrontList>,
      providesTags: ["Admin"],
    }),
    getAdminStorefrontStats: builder.query<AdminStorefrontStats, void>({
      query: () => ({ url: `${ADMIN_URL}/storefronts/stats` }),
      transformResponse: unwrap<AdminStorefrontStats>,
      providesTags: ["Admin"],
    }),
    getAdminStorefront: builder.query<AdminStorefrontDetail, string>({
      query: (tenantId) => ({ url: `${ADMIN_URL}/storefronts/${tenantId}` }),
      transformResponse: unwrap<AdminStorefrontDetail>,
      providesTags: ["Admin"],
    }),
    rollbackStorefront: builder.mutation<{ version: number }, { version: number }>({
      query: (body) => ({ url: `${STOREFRONT_URL}/rollback`, method: "POST", body }),
      transformResponse: unwrap<{ version: number }>,
      invalidatesTags: ["Storefront"],
    }),
  }),
});

export const {
  useGetStorefrontByHostQuery,
  useGetStorefrontDraftQuery,
  useSaveStorefrontDraftMutation,
  usePublishStorefrontMutation,
  useListStorefrontVersionsQuery,
  useRollbackStorefrontMutation,
  useListAdminStorefrontsQuery,
  useGetAdminStorefrontStatsQuery,
  useGetAdminStorefrontQuery,
} = storefrontApi;

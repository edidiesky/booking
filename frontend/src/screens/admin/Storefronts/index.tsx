import { useState } from "react";
import { motion } from "framer-motion";
import { RefreshCw, Search } from "lucide-react";
import Title from "@/components/dashboard/common/Title";
import StatsOverview from "@/components/dashboard/common/StatsOverview";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/utils/formatDate";
import type { StorefrontFilter } from "@/redux/services/storefrontApi";
import { useAdminStorefronts } from "./hooks/useAdminStorefronts";
import HealthBadges from "./HealthBadges";
import StorefrontAdminDrawer from "./StorefrontAdminDrawer";

const COLUMNS = ["Seller", "Address", "Theme", "Listings", "Health"];

export default function AdminStorefronts() {
  const { page, setPage, filter, setFilter, search, setSearch, list, stats, isLoading, isFetching, isError, refresh } =
    useAdminStorefronts();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const total = stats?.total ?? 0;
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  const domainIssues = (stats?.domainPending ?? 0) + (stats?.domainFailed ?? 0);

  const filters: { key: StorefrontFilter; label: string; count: number | undefined }[] = [
    { key: "all", label: "All", count: stats?.total },
    { key: "attention", label: "Needs attention", count: stats?.needsAttention },
    { key: "customised", label: "Customised", count: stats?.customised },
    { key: "default", label: "Default theme", count: stats ? stats.total - stats.customised : undefined },
    { key: "domain_issues", label: "Domain issues", count: stats ? domainIssues : undefined },
  ];

  const rows = list?.storefronts ?? [];

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="flex w-full flex-col gap-8 p-4"
      >
        <Title
          title="Storefronts"
          description="Every seller's public storefront: whether it is reachable, customised, and healthy. Refreshes every minute."
          action={
            <button
              type="button"
              onClick={refresh}
              aria-label="Refresh"
              className="flex h-9 items-center gap-2 rounded-lg border border-[#e8e6e3] px-3 text-sm text-[#17191c] transition-colors duration-200 hover:bg-[#fafaf9]"
            >
              <RefreshCw size={14} className={isFetching ? "animate-spin" : ""} aria-hidden />
              Refresh
            </button>
          }
        />

        <StatsOverview
          isLoading={!stats}
          cards={[
            { label: "Reachable", sub: "Active with a live address", value: String(stats?.reachable ?? 0), color: "#166534", bg: "#dcfce7", fillPercent: pct(stats?.reachable ?? 0) },
            { label: "Customised", sub: "Published their own theme", value: String(stats?.customised ?? 0), color: "#1e40af", bg: "#dbeafe", fillPercent: pct(stats?.customised ?? 0) },
            { label: "Needs attention", sub: "At least one health flag", value: String(stats?.needsAttention ?? 0), color: "#991b1b", bg: "#fee2e2", fillPercent: pct(stats?.needsAttention ?? 0) },
            { label: "Domain issues", sub: `${stats?.domainPending ?? 0} pending, ${stats?.domainFailed ?? 0} failed`, value: String(domainIssues), color: "#92400e", bg: "#fef3c7", fillPercent: pct(domainIssues) },
          ]}
        />

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-xs">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-[#a3a6af]" aria-hidden />
            <Input
              type="search"
              aria-label="Search storefronts"
              placeholder="Search seller, owner, or domain"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#e8e6e3] pl-9 pr-3 text-sm outline-none lg:text-[13px]"
            />
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter storefronts">
            {filters.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className="h-9 rounded-lg border border-[#e8e6e3] px-3 text-sm text-[#5B5B66] transition-colors duration-200 hover:border-[#c4c6ce] aria-pressed:border-[#17191c] aria-pressed:bg-[#f7f7f5] aria-pressed:font-medium aria-pressed:text-[#17191c]"
              >
                {f.label}
                {f.count !== undefined && <span className="ml-1.5 tabular-nums text-[#a3a6af]">{f.count}</span>}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#e8e6e3]">
          <table className="w-full text-sm lg:text-[13px]">
            <thead>
              <tr className="border-b border-[#e8e6e3]">
                {COLUMNS.map((h) => (
                  <th key={h} scope="col" className="px-5 py-3 text-left text-sm font-normal uppercase text-[#a3a6af]">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-[#f2f0ed]">
                    <td colSpan={COLUMNS.length} className="px-5 py-4">
                      <div className="h-4 w-3/4 animate-pulse rounded bg-[#f2f0ed]" />
                    </td>
                  </tr>
                ))
              ) : isError ? (
                <tr>
                  <td colSpan={COLUMNS.length} className="px-5 py-10 text-center text-[#777b86]">
                    <p role="alert">Could not load storefronts.</p>
                    <button type="button" onClick={refresh} className="mt-2 underline underline-offset-2">Try again</button>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS.length} className="px-5 py-10 text-center text-[#a3a6af]">
                    No storefronts match{search ? ` "${search}"` : " these filters"}.
                  </td>
                </tr>
              ) : (
                rows.map((s) => (
                  <tr
                    key={s.tenantId}
                    onClick={() => setSelectedId(s.tenantId)}
                    className="cursor-pointer border-b border-[#f2f0ed] transition-colors duration-200 last:border-0 hover:bg-[#fafaf9]"
                  >
                    <td className="px-5 py-3">
                      <button type="button" onClick={() => setSelectedId(s.tenantId)} className="text-left font-medium text-[#17191c] hover:underline">
                        {s.tenantName}
                      </button>
                      <div className="text-[#a3a6af]">{s.ownerEmail ?? "No owner"}</div>
                    </td>
                    <td className="px-5 py-3">
                      {s.url ? (
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-[#17191c] underline-offset-2 hover:underline"
                        >
                          {s.url.replace("https://", "")}
                        </a>
                      ) : (
                        <span className="text-[#a3a6af]">None</span>
                      )}
                      {s.customDomain && s.customDomainStatus !== "verified" && (
                        <div className="text-[#a3a6af]">{s.customDomain} ({s.customDomainStatus})</div>
                      )}
                    </td>
                    <td className="px-5 py-3 text-[#777b86]">
                      {s.liveVersion ? (
                        <>
                          <span className="text-[#17191c]">Custom v{s.liveVersion}</span>
                          <div className="text-[#a3a6af]">{s.livePublishedAt ? formatDate(s.livePublishedAt) : ""}</div>
                        </>
                      ) : (
                        "Default"
                      )}
                      {s.hasUnpublishedChanges && <div className="text-[#a3a6af]">Unpublished changes</div>}
                    </td>
                    <td className="px-5 py-3 tabular-nums text-[#17191c]">{s.activeListings}</td>
                    <td className="px-5 py-3"><HealthBadges flags={s.health} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {list && list.totalPages > 1 && (
          <div className="flex items-center justify-between text-sm text-[#777b86]">
            <span className="tabular-nums">{list.totalCount} storefronts</span>
            <div className="flex items-center gap-3">
              <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="h-9 rounded-lg border border-[#e8e6e3] px-3 disabled:opacity-40">
                Previous
              </button>
              <span className="tabular-nums">Page {page} of {list.totalPages}</span>
              <button type="button" disabled={page >= list.totalPages} onClick={() => setPage(page + 1)} className="h-9 rounded-lg border border-[#e8e6e3] px-3 disabled:opacity-40">
                Next
              </button>
            </div>
          </div>
        )}
      </motion.div>

      {selectedId && <StorefrontAdminDrawer tenantId={selectedId} onClose={() => setSelectedId(null)} />}
    </>
  );
}

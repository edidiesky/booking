import { useState, useMemo } from "react";
import {
  Search,
  Map as MapIcon,
  LayoutGrid,
  SlidersHorizontal,
} from "lucide-react";
import PropertyGrid from "@/screens/public/Properties/PropertyGrid";
import SearchMap from "@/screens/public/Search/components/SearchMap";
import FiltersModal, {
  type SearchFiltersState,
} from "@/screens/public/Search/components/FiltersModal";
import StorefrontHeader from "./StorefrontHeader";
import StorefrontSkeletonGrid from "./StorefrontSkeletonGrid";
import { useTenantContext } from "@/hooks/useTenantContext";
import { useApplyStorefrontTheme } from "@/hooks/useApplyStorefrontTheme";
import { useGetPropertiesQuery } from "@/redux/services/propertyApi";
import { PROPERTY_TYPES } from "@/constants/amenities";

const TYPE_TABS = [
  { label: "All", value: "" },
  ...PROPERTY_TYPES.map((t) => ({ label: t.label, value: t.value })),
];

const DEFAULT_FILTERS: SearchFiltersState = {
  placeType: "any",
  amenities: [],
  neighborhoods: [],
};

export default function TenantStorefront() {
  const {
    tenantId,
    tenantName,
    host,
    avatarUrl,
    config,
    isLoading: tenantLoading,
    isUnresolvedHost,
  } = useTenantContext();
  useApplyStorefrontTheme(config, tenantName);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [view, setView] = useState<"list" | "map">("list");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<SearchFiltersState>(DEFAULT_FILTERS);

  const activeFilterCount =
    (filters.placeType !== "any" ? 1 : 0) +
    (filters.minPrice != null ? 1 : 0) +
    (filters.maxPrice != null ? 1 : 0) +
    (filters.bedrooms != null ? 1 : 0) +
    (filters.beds != null ? 1 : 0) +
    (filters.bathrooms != null ? 1 : 0) +
    filters.amenities.length;

  const { data, isLoading: propertiesLoading } = useGetPropertiesQuery(
    {
      tenantId: tenantId ?? undefined,
      search: search || undefined,
      propertyType: typeFilter || undefined,
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
      bedrooms: filters.bedrooms,
      beds: filters.beds,
      bathrooms: filters.bathrooms,
      amenities: filters.amenities.length
        ? filters.amenities.join(",")
        : undefined,
      page: 1,
      limit: 24,
    },
    { skip: !tenantId },
  );

  const properties = useMemo(() => data?.data ?? [], [data]);

  const clearAll = () => {
    setSearch("");
    setTypeFilter("");
    setFilters(DEFAULT_FILTERS);
  };

  if (tenantLoading) {
    return (
      <div className="sf-scope flex min-h-dvh flex-col bg-sf-surface text-sf-text">
        <StorefrontHeader tenantName={null} host={null} />
        <div className="flex-1 max-w-[1600px] mx-auto w-full px-4 lg:px-6 py-8">
          <StorefrontSkeletonGrid />
        </div>
      </div>
    );
  }

  if (isUnresolvedHost) {
    return (
      <div className="sf-scope flex min-h-dvh flex-col bg-sf-surface text-sf-text">
        <StorefrontHeader tenantName={tenantName} host={host} />
        <div className="flex-1 flex flex-col items-center justify-center gap-2 py-24">
          <h1 className="text-lg font-semibold text-sf-text">
            This storefront doesn't exist
          </h1>
          <p className="text-base text-sf-muted">
            This address isn't linked to a seller. Check the link and try again.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="sf-scope flex min-h-dvh flex-col bg-sf-surface text-sf-text">
      <StorefrontHeader tenantName={tenantName} host={host} avatarUrl={avatarUrl} />

      <div className="sticky top-0 z-30 border-b border-sf-border bg-sf-surface">
        <div className="mx-auto w-full px-4" style={{ maxWidth: "1280px" }}>
          <div className="mx-auto flex w-full flex-wrap items-center gap-3 px-4 py-3 lg:px-6">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sf-muted"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${tenantName ?? "listings"}`}
                className="h-10 w-full rounded-sf border border-sf-border bg-sf-surface pl-9 pr-3 text-[13px] outline-none focus:border-sf-muted"
              />
            </div>

            <button
              onClick={() => setFiltersOpen(true)}
              className={`flex h-10 shrink-0 items-center gap-1.5 rounded-sf border px-4 text-[13px] transition-colors ${
                activeFilterCount > 0
                  ? "border-sf-text bg-sf-subtle font-medium text-sf-text"
                  : "border-sf-border text-sf-muted hover:border-sf-muted"
              }`}
            >
              <SlidersHorizontal size={14} />
              Filters
              {activeFilterCount > 0 && (
                <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-xl bg-sf-primary px-1 text-[10px] font-semibold text-sf-on-primary">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <div className="flex items-center gap-2 overflow-x-auto">
              {TYPE_TABS.map((t) => (
                <button
                  key={t.value}
                  onClick={() => setTypeFilter(t.value)}
                  className={`h-9 shrink-0 rounded-sf border px-4 text-[13px] transition-colors ${
                    typeFilter === t.value
                      ? "border-sf-text bg-sf-subtle font-medium text-sf-text"
                      : "border-sf-border text-sf-muted hover:border-sf-muted"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="ml-auto flex items-center gap-1 rounded-sf border border-sf-border p-1">
              <button
                onClick={() => setView("list")}
                className={`flex h-8 w-8 items-center justify-center rounded-sf ${
                  view === "list" ? "bg-sf-primary text-sf-on-primary" : "text-sf-muted"
                }`}
                title="List view"
              >
                <LayoutGrid size={15} />
              </button>
              <button
                onClick={() => setView("map")}
                className={`flex h-8 w-8 items-center justify-center rounded-sf ${
                  view === "map" ? "bg-sf-primary text-sf-on-primary" : "text-sf-muted"
                }`}
                title="Map view"
              >
                <MapIcon size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>

      <FiltersModal
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        value={filters}
        onApply={(next) => setFilters(next)}
        resultCount={properties.length || undefined}
      />

      <div className="mx-auto w-full px-8 py-8 pb-24 lg:px-10" style={{ maxWidth: "1280px" }}>
        <div className="mb-6">
          <h1 className="text-2xl font-semibold text-sf-text lg:text-3xl">
            {config?.headline ?? tenantName}
          </h1>
          {config?.subline && (
            <p className="mt-2 max-w-[60ch] text-base text-sf-muted lg:text-base">
              {config.subline}
            </p>
          )}
          <p className="mt-1 text-base text-sf-muted lg:text-base">
            {properties.length} listing{properties.length === 1 ? "" : "s"} available
          </p>
        </div>

        {view === "list" ? (
          propertiesLoading ? (
            <StorefrontSkeletonGrid />
          ) : (
            <PropertyGrid
              properties={properties}
              isLoading={false}
              search={search}
              typeFilter={typeFilter}
              onClear={clearAll}
            />
          )
        ) : (
          <div className="h-[70vh] rounded-sf-card overflow-hidden border border-sf-border">
            <SearchMap
              properties={properties}
              activeId={activeId}
              onSelect={setActiveId}
              className="h-full"
            />
          </div>
        )}
      </div>
    </div>
  );
}

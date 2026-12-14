import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { useSelector } from "react-redux";
import Header from "@/components/common/Header";
import PropertyCard from "@/components/common/PropertyCard";
import CardLoader from "@/components/common/loader/CardLoader";
import { useSearch } from "./hooks/useSearch";
import FiltersModal from "./components/FiltersModal";
import SearchFilterBar, {
  type SearchBarFilters,
} from "./components/SearchFilterBar";
import SearchMap from "./components/SearchMap";
import PlaceCard from "./components/PlaceCard";
import { useListFavoritedIdsQuery } from "@/redux/services/favoriteApi";
import { selectAccessToken } from "@/redux/slices/authSlice";
import type { PropertyWithRoomTypes } from "@/types/api";

export default function SearchPage() {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const placeId = params.get("place");
  const [viewMode, setViewMode] = useState<"list" | "map">(placeId ? "map" : "list");
  const checkIn = params.get("checkIn") ?? undefined;
  const checkOut = params.get("checkOut") ?? undefined;

  const selectPlace = useCallback(
    (id: string | null) => {
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set("place", id);
        else next.delete("place");
        return next;
      });
      if (id) setViewMode("map");
    },
    [setParams],
  );

  const {
    properties,
    isLoading,
    city,
    setCity,
    search,
    setSearch,
    sort,
    setSort,
    propertyType,
    setPropertyType,
    minPrice,
    setMinPrice,
    maxPrice,
    setMaxPrice,
    guests,
    setGuests,
    filtersState,
    applyFilters,
    activeFilterCount,
  } = useSearch();

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try { await navigator.share({ title: "Search results", url }); } catch { /* user cancelled */ }
    } else {
      await navigator.clipboard.writeText(url);
    }
  };

  const [bar, setBar] = useState<SearchBarFilters>(() => ({
    minPrice,
    maxPrice,
    guests,
    bedrooms: filtersState.bedrooms,
    bathrooms: filtersState.bathrooms,
    propertyType: propertyType || undefined,
    checkIn,
    checkOut,
  }));

  const token = useSelector(selectAccessToken);
  const ids = properties.map((p: PropertyWithRoomTypes) => p.id);
  const { data: favoritedData } = useListFavoritedIdsQuery(ids, {
    skip: !token || ids.length === 0,
  });
  const favoritedSet = useMemo(
    () => new Set(favoritedData?.data ?? []),
    [favoritedData],
  );

  const commitBar = () => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (bar.checkIn && bar.checkOut) {
        next.set("checkIn", bar.checkIn);
        next.set("checkOut", bar.checkOut);
      } else {
        next.delete("checkIn");
        next.delete("checkOut");
      }
      return next;
    });
    setMinPrice(bar.minPrice);
    setMaxPrice(bar.maxPrice);
    setGuests(bar.guests);
    setPropertyType(bar.propertyType ?? "");
    applyFilters({
      ...filtersState,
      bedrooms: bar.bedrooms,
      bathrooms: bar.bathrooms,
      minPrice: bar.minPrice,
      maxPrice: bar.maxPrice,
    });
  };

  const resetBar = () => {
    setBar({});
    setMinPrice(undefined);
    setMaxPrice(undefined);
    setGuests(undefined);
    setPropertyType("");
    applyFilters({
      placeType: "any",
      amenities: [],
      neighborhoods: [],
      bedrooms: undefined,
      beds: undefined,
      bathrooms: undefined,
      minPrice: undefined,
      maxPrice: undefined,
    });
  };

  const moreCount =
    filtersState.amenities.length +
    filtersState.neighborhoods.length +
    (filtersState.beds != null ? 1 : 0);

  return (
    <div className="public-site flex w-full flex-col">
      <Header />
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="flex min-h-dvh flex-col bg-white"
      >
        <SearchFilterBar
          value={bar}
          onChange={setBar}
          onApply={commitBar}
          onReset={resetBar}
          onOpenMoreFilters={() => setFiltersOpen(true)}
          activeMoreCount={moreCount + activeFilterCount}
          city={city}
          onCityChange={setCity}
          search={search}
          onSearchChange={setSearch}
          sort={sort}
          onSortChange={setSort}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onShare={handleShare}
        />

        <FiltersModal
          open={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          value={filtersState}
          onApply={(next) => {
            applyFilters(next);
            setBar((b) => ({
              ...b,
              bedrooms: next.bedrooms,
              bathrooms: next.bathrooms,
              minPrice: next.minPrice,
              maxPrice: next.maxPrice,
              propertyType:
                next.placeType !== "any" ? next.placeType : b.propertyType,
            }));
          }}
          resultCount={properties.length || undefined}
        />

        <div className="mx-auto w-full max-w-screen-2xl flex-1">
          <div className="grid min-h-[calc(100vh-140px)] grid-cols-1 lg:grid-cols-2">
            <div className="max-h-[calc(100vh-140px)] overflow-y-auto px-4 py-6 lg:px-6 lg:py-8">
              <div className={viewMode === "map" ? "hidden lg:block" : "block"}>
              <div className="mb-1 flex items-baseline justify-between gap-3">
                <h1 className="text-[20px] font-semibold text-[#222] lg:text-[22px]">
                  {isLoading
                    ? "Searching stays…"
                    : city
                      ? `${Math.max(properties.length, 1).toLocaleString()} stays in ${city}`
                      : `${Math.max(properties.length, 0).toLocaleString()} stays available`}
                </h1>
              </div>
              <p className="mb-5 text-[13px] text-[#717171]">
                Book your next stay at one of our properties.
              </p>

              {isLoading ? (
                <div className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <CardLoader key={i} type="property_card" />
                  ))}
                </div>
              ) : properties.length === 0 ? (
                <p className="py-20 text-center text-[14px] text-[#717171]">
                  No properties match your filters.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-x-4 gap-y-6">
                  {properties.map((p: PropertyWithRoomTypes, i: number) => (
                    <div
                      key={p.id}
                      onMouseEnter={() => setActiveId(p.id)}
                      onMouseLeave={() => setActiveId(null)}
                      className={
                        activeId === p.id
                          ? "ring-2 ring-brand-ink"
                          : ""
                      }
                    >
                      <PropertyCard
                        property={p}
                        index={i}
                        isFavorited={favoritedSet.has(p.id)}
                        variant="search"
                        onOpen={() => selectPlace(p.id)}
                      />
                    </div>
                  ))}
                </div>
              )}
              </div>
            </div>

            <div className={`sticky top-[57px] h-[calc(100dvh-57px)] p-3 pl-0 lg:block ${viewMode === "map" ? "block" : "hidden"}`}>
              <SearchMap
                properties={properties}
                activeId={activeId}
                selectedId={placeId}
                onSelect={selectPlace}
                className="h-full"
              />
              {placeId && (
                <PlaceCard
                  placeId={placeId}
                  checkIn={checkIn}
                  checkOut={checkOut}
                  onClose={() => selectPlace(null)}
                />
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
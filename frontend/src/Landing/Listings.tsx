import { Link } from "react-router-dom";
import { useProperties } from "../Properties/hooks/useProperties";
import CardLoader from "@/components/common/loader/CardLoader";
import { formatCurrency } from "@/utils/formatCurrency";
import type { PropertyWithRoomTypes } from "@/types/api";

function Tile({ property }: { property: PropertyWithRoomTypes }) {
  const image =
    property.images?.find(Boolean) ??
    property.roomTypes?.flatMap((r) => r.images ?? []).find(Boolean);
  const city = property.address?.city;
  const prices = property.roomTypes?.map((r) => Number(r.base_price_ngn)) ?? [];
  const price = prices.length ? Math.min(...prices) : null;

  return (
    <Link to={`/properties/${property.id}`} className="group block">
      <div className="relative aspect-[4/5] overflow-hidden bg-brand-mist outline outline-1 -outline-offset-1 outline-black/10">
        {image && (
          <img
            src={image}
            alt={property.name}
            loading="lazy"
            className="size-full object-cover"
          />
        )}
        <div className="absolute inset-0 flex items-center justify-center bg-brand-navy/70 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
          <span className="text-sm text-white">View stay</span>
        </div>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-4 text-sm">
        <span className="truncate">
          {property.name}
          {city ? `, ${city}` : ""}
        </span>
        {price != null && (
          <span className="shrink-0 tabular-nums">{formatCurrency(price)}</span>
        )}
      </div>
    </Link>
  );
}

export default function Listing() {
  const { properties, isLoading } = useProperties();

  return (
    <section className="bg-white py-24 lg:py-32">
      <div className="mx-auto max-w-[1280px] px-4 lg:px-0">
        <div className="mb-12 flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="text-4xl lg:text-5xl">Stays worth booking again</h2>
            <p className="mt-3 max-w-[44ch] text-sm text-brand-slate">
              Shortlets, hotels and guesthouses from verified hosts, each
              protected by escrow.
            </p>
          </div>
          <Link
            to="/search"
            className="flex h-11 items-center bg-brand-ink px-6 text-sm font-medium text-white transition-opacity duration-200 hover:opacity-85"
          >
            Browse all stays
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {isLoading
            ? Array.from({ length: 6 }).map((_, i) => (
                <CardLoader key={i} type="property_card" />
              ))
            : (properties ?? [])
                .slice(0, 6)
                .map((p: PropertyWithRoomTypes) => <Tile key={p.id} property={p} />)}
        </div>
      </div>
    </section>
  );
}

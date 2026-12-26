import { Search, SlidersHorizontal } from "lucide-react";
import { themeVars, type StorefrontConfig } from "@/lib/storefrontTheme";

const FAKE_LISTINGS = ["Lekki Penthouse", "Garden Suite"];

/** Static mock of the guest storefront. Same classes and tokens as the real one. */
interface Props {
  config: StorefrontConfig;
  name?: string;
  host?: string;
  listingCount?: number;
}

export default function StorefrontPreview({ config, name = "Your business", host = "yourname.bukkings.space", listingCount = 2 }: Props) {
  return (
    <div
      aria-label="Storefront preview"
      className="sf-scope overflow-hidden rounded-lg border border-black/10 bg-sf-surface text-sf-text"
      style={themeVars(config.tokens)}
    >
      <div className="flex items-center gap-2.5 border-b border-sf-border px-4 py-3">
        <span className="flex size-9 items-center justify-center rounded-sf-card bg-sf-primary text-base font-semibold text-sf-on-primary">
          {name[0]?.toUpperCase()}
        </span>
        <div className="leading-tight">
          <div className="text-base font-semibold">{name}</div>
          <div className="text-sm text-sf-muted">{host}</div>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-sf-border px-4 py-3">
        <div className="relative min-w-0 flex-1">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-sf-muted" aria-hidden />
          <div className="h-9 rounded-sf border border-sf-border pl-9 text-sm leading-9 text-sf-muted">
            Search listings
          </div>
        </div>
        <div className="flex h-9 items-center gap-1.5 rounded-sf border border-sf-border px-3 text-sm text-sf-muted">
          <SlidersHorizontal size={13} aria-hidden /> Filters
        </div>
      </div>

      <div className="flex gap-2 px-4 pt-4">
        <span className="rounded-sf border border-sf-text bg-sf-subtle px-3 py-1.5 text-sm font-medium">All</span>
        <span className="rounded-sf border border-sf-border px-3 py-1.5 text-sm text-sf-muted">Apartment</span>
        <span className="rounded-sf border border-sf-border px-3 py-1.5 text-sm text-sf-muted">Hotel</span>
      </div>

      <div className="px-4 py-5">
        <h2 className="text-xl font-semibold">{config.headline ?? name}</h2>
        {config.subline && <p className="mt-1.5 text-base text-sf-muted">{config.subline}</p>}
        <p className="mt-1 text-sm text-sf-muted">
          {listingCount} listing{listingCount === 1 ? "" : "s"} available
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3">
          {FAKE_LISTINGS.map((name) => (
            <div key={name}>
              <div className="aspect-[4/3] rounded-sf-card bg-sf-subtle" />
              <div className="mt-2 text-sm font-medium">{name}</div>
              <div className="text-sm text-sf-muted">Lagos</div>
            </div>
          ))}
        </div>

        <button
          type="button"
          tabIndex={-1}
          className="mt-4 h-10 rounded-sf bg-sf-primary px-5 text-sm font-medium text-sf-on-primary"
        >
          Book now
        </button>
      </div>
    </div>
  );
}

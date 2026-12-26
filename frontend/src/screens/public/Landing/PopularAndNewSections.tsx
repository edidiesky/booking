import { Link } from "react-router-dom";
import PropertyCard from "@/components/common/PropertyCard";
import InfiniteDragRow from "@/components/common/InfiniteDragRow";
import CardLoader from "@/components/common/loader/CardLoader";
import AnimateTextWord from "@/components/common/AnimateTextWord";
import {
  useGetPopularPropertiesQuery,
  useGetNewPropertiesQuery,
  NewProperty,
  PopularProperty,
} from "@/redux/services/discoveryApi";
import { Property } from "@/types/api";

function DiscoveryRow({
  titleLines,
  subtitle,
  seeAllHref,
  data,
  isLoading,
}: {
  /** One entry per heading line, e.g. ["Popular", "Right Now"] */
  titleLines: string[];
  subtitle: string;
  seeAllHref: string;
  data: Property[] | NewProperty[] | PopularProperty[];
  isLoading: boolean;
}) {
  // Continue the word stagger across lines
  let wordOffset = 0;

  return (
    <section className="mx-auto w-full px-4 py-16 lg:px-0 lg:py-20" style={{ maxWidth: "1280px" }}>
      <div className="mb-10 grid w-full grid-cols-1 items-end gap-6 lg:mb-14 lg:grid-cols-2">
        <div className="flex flex-col gap-8 pb-4">
          <h2 className="family2 text-4xl capitalize text-[var(--dark-1)] lg:text-7xl">
            {titleLines.map((line) => {
              const start = wordOffset;
              wordOffset += line.split(" ").length;
              return (
                <AnimateTextWord key={line} type="bigtext" startIndex={start}>
                  {line}
                </AnimateTextWord>
              );
            })}
          </h2>
          <p className="text-base text-[var(--primary)] md:text-base">
            {subtitle}
          </p>
        </div>
        <div className="flex lg:justify-end">
          <Link
            to={seeAllHref}
            className="btn family1 rounded-xl px-6 py-3.5 text-sm font-normal text-white md:px-8 md:text-base"
          >
            See all
          </Link>
        </div>
      </div>

      {isLoading ? (
        <div className="flex gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="w-[280px] shrink-0">
              <CardLoader type="property_card" />
            </div>
          ))}
        </div>
      ) : data.length === 0 ? (
        <p className="py-8 text-base" style={{ color: "var(--color-muted-stone)" }}>
          Nothing to show here yet.
        </p>
      ) : (
        <InfiniteDragRow gap={20}>
          {data.map((p, i) => (
            <div key={i} className="w-[280px] lg:w-[320px]">
              <PropertyCard property={p} variant="compact" />
            </div>
          ))}
        </InfiniteDragRow>
      )}
    </section>
  );
}

export default function PopularAndNewSections() {
  const { data: popularData, isLoading: loadingPopular } =
    useGetPopularPropertiesQuery({ limit: 12 });
  const { data: newData, isLoading: loadingNew } = useGetNewPropertiesQuery({
    limit: 12,
  });

  return (
    <>
      <DiscoveryRow
        titleLines={["Popular", "Right Now"]}
        subtitle="Most booked, favorited, and highest rated on the platform."
        seeAllHref="/search?sort=popular"
        data={popularData?.data ?? []}
        isLoading={loadingPopular}
      />
      <DiscoveryRow
        titleLines={["New", "Listings"]}
        subtitle="Just added, be the first to book."
        seeAllHref="/search?sort=newest"
        data={newData?.data ?? []}
        isLoading={loadingNew}
      />
    </>
  );
}
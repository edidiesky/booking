import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { useGetPropertyByIdQuery } from "@/redux/services/propertyApi";
import type { Property } from "@/types/api";
import { formatCurrency } from "@/utils/formatCurrency";
import { getAmenityLabel } from "@/screens/public/PropertyDetail/PropertyAmenities";

const TYPE_LABEL = { shortlet: "Shortlet", hotel: "Hotel", guesthouse: "Guesthouse" } as const;

interface Props {
  placeId: string;
  checkIn?: string;
  checkOut?: string;
  onClose: () => void;
}

function CardSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-4 p-3" aria-busy="true">
      <div className="aspect-[4/3] w-full bg-brand-mist" />
      <div className="h-8 w-3/4 bg-brand-mist" />
      <div className="h-4 w-1/2 bg-brand-mist" />
      <div className="h-12 w-full bg-brand-mist" />
    </div>
  );
}

export default function PlaceCard({ placeId, checkIn, checkOut, onClose }: Props) {
  const reduceMotion = useReducedMotion();
  const { data, isLoading } = useGetPropertyByIdQuery(placeId);
  const [slide, setSlide] = useState(0);
  const property = data?.data;

  useEffect(() => setSlide(0), [placeId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const detailQuery = checkIn && checkOut ? `?checkIn=${checkIn}&checkOut=${checkOut}` : "";
  const detailHref = `/properties/${placeId}${detailQuery}`;

  return (
    <motion.aside
      key={placeId}
      aria-label="Property details"
      initial={{ opacity: 0, x: reduceMotion ? 0 : -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="absolute inset-x-3 bottom-3 top-3 z-[1000] overflow-y-auto bg-white shadow-xl outline outline-1 -outline-offset-1 outline-black/10 lg:right-auto lg:w-[380px]"
    >
      {isLoading || !property ? (
        <CardSkeleton />
      ) : (
        <PlaceBody
          property={property}
          slide={slide}
          onSlide={setSlide}
          detailHref={detailHref}
          onClose={onClose}
        />
      )}
    </motion.aside>
  );
}

function PlaceBody({
  property,
  slide,
  onSlide,
  detailHref,
  onClose,
}: {
  property: Property;
  slide: number;
  onSlide: (i: number) => void;
  detailHref: string;
  onClose: () => void;
}) {
  const images = property.images;
  const rooms = property.roomTypes;
  const lowest = Math.min(...rooms.map((r) => Number(r.base_price_ngn)));
  const hasCoords = property.latitude != null && property.longitude != null;
  const iconBtn =
    "flex size-8 items-center justify-center bg-white/90 text-brand-ink transition-colors duration-200 hover:bg-white";

  return (
    <div className="flex flex-col gap-5 p-3 pb-6">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-brand-mist">
        {images.length > 0 && (
          <img
            src={images[slide]}
            alt={`${property.name} photo ${slide + 1}`}
            className="size-full object-cover outline outline-1 -outline-offset-1 outline-black/10"
          />
        )}
        <div className="absolute right-2 top-2 flex gap-2">
          <Link to={detailHref} aria-label="Open full page" className={iconBtn}>
            <Expand size={15} />
          </Link>
          <button type="button" aria-label="Close" onClick={onClose} className={iconBtn}>
            <X size={16} />
          </button>
        </div>
        {images.length > 1 && (
          <div className="absolute inset-x-2 bottom-2 flex items-center justify-between">
            <div className="flex gap-1.5">
              {images.map((src, i) => (
                <span
                  key={src}
                  aria-hidden
                  className={`h-1 transition-[width,background-color] duration-200 ${
                    i === slide ? "w-5 bg-white" : "w-1.5 bg-white/60"
                  }`}
                />
              ))}
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                aria-label="Previous photo"
                disabled={slide === 0}
                onClick={() => onSlide(slide - 1)}
                className={`${iconBtn} disabled:opacity-40`}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                aria-label="Next photo"
                disabled={slide === images.length - 1}
                onClick={() => onSlide(slide + 1)}
                className={`${iconBtn} disabled:opacity-40`}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1 px-1">
        <h2 className="text-balance text-3xl font-medium leading-[1.1] tracking-[-0.035em] text-brand-ink">
          {property.name}
        </h2>
        <p className="text-base text-brand-ink">
          {TYPE_LABEL[property.propertyType]} in {property.address.city}, {property.address.state}
        </p>
        {rooms.length > 0 && (
          <p className="pt-2 text-base text-brand-slate">
            From {formatCurrency(lowest)} a night
          </p>
        )}
      </div>

      <Link
        to={detailHref}
        className="mx-1 flex h-12 items-center justify-center bg-brand-ink text-base font-medium text-white transition-opacity duration-200 hover:opacity-85"
      >
        Book a room
      </Link>

      {rooms.length > 0 && (
        <section className="px-1">
          <h3 className="mb-2 text-base text-brand-slate">Rooms</h3>
          <ul className="flex flex-col">
            {rooms.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-4 border-t border-black/10 py-3">
                <span className="flex flex-col gap-0.5">
                  <span className="text-base font-semibold text-brand-ink">{r.name}</span>
                  <span className="text-sm text-brand-slate">Sleeps {r.maxOccupancy}</span>
                </span>
                <span className="shrink-0 text-base font-semibold tabular-nums text-brand-ink">
                  {formatCurrency(Number(r.base_price_ngn))}
                  <span className="font-normal text-brand-slate"> / night</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {property.amenities.length > 0 && (
        <section className="px-1">
          <h3 className="mb-2 text-base text-brand-slate">Amenities</h3>
          <ul className="flex flex-wrap gap-2">
            {property.amenities.map((a) => (
              <li key={a} className="bg-brand-mist px-2.5 py-1.5 text-sm text-brand-ink">
                {getAmenityLabel(a)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {hasCoords && (
        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${property.latitude},${property.longitude}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mx-1 flex h-11 items-center justify-center border border-brand-ink text-base font-medium text-brand-ink transition-colors duration-200 hover:bg-brand-ink/10"
        >
          Directions
        </a>
      )}
    </div>
  );
}

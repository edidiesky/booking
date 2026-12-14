import type { Property, RoomType } from "@/types/api";

interface Props {
  property: Property;
  roomTypes: RoomType[];
}

export default function PropertyHeader({ property, roomTypes }: Props) {
  const { city, state } = property.address;
  const maxGuests = Math.max(0, ...roomTypes.map((r) => r.maxOccupancy));
  const summary = [
    `${roomTypes.length} room type${roomTypes.length === 1 ? "" : "s"}`,
    maxGuests > 0 ? `sleeps up to ${maxGuests} guests` : null,
    `in ${city}, ${state}`,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <header className="flex flex-col gap-5">
      <h1 className="max-w-[24ch] text-balance text-[length:clamp(2rem,5vw,3.5rem)] font-medium leading-[1.04] tracking-[-0.045em] text-brand-ink">
        <span className="block">{property.name},</span>
        <span className="block">{city}, {state}</span>
      </h1>
      <p className="max-w-[60ch] text-pretty text-base text-brand-slate lg:text-lg">{summary}.</p>
    </header>
  );
}

import type { Property, RoomType } from "@/types/api";
import { formatCurrency } from "@/utils/formatCurrency";

const TYPE_LABEL = {
  shortlet: "Shortlet apartment",
  hotel: "Hotel",
  guesthouse: "Guesthouse",
} as const;

interface Props {
  property: Property;
  roomTypes: RoomType[];
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-base text-brand-slate">{label}</dt>
      <dd className="text-base font-semibold text-brand-ink">{children}</dd>
    </div>
  );
}

export default function PropertyFacts({ property, roomTypes }: Props) {
  const lowest = Math.min(...roomTypes.map((r) => Number(r.base_price_ngn)));
  const units = roomTypes.reduce((sum, r) => sum + r.quantity, 0);
  const maxGuests = Math.max(...roomTypes.map((r) => r.maxOccupancy));

  return (
    <dl className="flex flex-col gap-6">
      {roomTypes.length > 0 && (
        <Fact label="Price:">
          {formatCurrency(lowest)}
          <span className="font-normal text-brand-slate"> / night</span>
        </Fact>
      )}
      <Fact label="Property Type:">{TYPE_LABEL[property.propertyType]}</Fact>
      <Fact label="Check-in / Check-out:">
        {property.checkInTime} / {property.checkOutTime}
      </Fact>
      {roomTypes.length > 0 && (
        <Fact label="Quick Facts:">
          {roomTypes.length} Room Types · {units} Units · Up to {maxGuests} Guests
        </Fact>
      )}
    </dl>
  );
}

import type { RoomType } from "@/types/api";
import { formatCurrency } from "@/utils/formatCurrency";

interface Props {
  roomTypes: RoomType[];
  selectedId: string | undefined;
  onSelect: (rt: RoomType) => void;
}

export default function PropertyRooms({ roomTypes, selectedId, onSelect }: Props) {
  if (roomTypes.length === 0) return null;

  return (
    <section className="flex flex-col gap-6">
      <h2 className="text-3xl font-medium tracking-[-0.03em] text-brand-ink lg:text-4xl">Rooms</h2>
      <ul className="flex flex-col">
        {roomTypes.map((rt) => {
          const selected = rt.id === selectedId;
          return (
            <li key={rt.id} className="border-t border-black/10 last:border-b">
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(rt)}
                className={`flex w-full items-start justify-between gap-6 px-4 py-5 text-left transition-colors duration-200 hover:bg-brand-mist ${
                  selected ? "bg-brand-mist" : ""
                }`}
              >
                <span className="flex flex-col gap-1">
                  <span className="text-base font-semibold text-brand-ink">{rt.name}</span>
                  <span className="max-w-[52ch] text-base text-brand-slate">
                    Sleeps {rt.maxOccupancy}
                    {rt.description ? ` · ${rt.description}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-base font-semibold tabular-nums text-brand-ink">
                  {formatCurrency(Number(rt.base_price_ngn))}
                  <span className="font-normal text-brand-slate"> / night</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

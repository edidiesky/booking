import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { useGetSetupStatusQuery } from "@/redux/services/tenantApi";

interface Item {
  id: "property" | "payouts" | "team";
  label: string;
  hint: string;
  to: string;
}

const ITEMS: Item[] = [
  {
    id: "property",
    label: "Add your first property",
    hint: "Guests can book once a listing is published.",
    to: "/dashboard/properties",
  },
  {
    id: "payouts",
    label: "Connect payouts",
    hint: "Tell us where to send your earnings.",
    to: "/dashboard/payouts",
  },
  {
    id: "team",
    label: "Invite a teammate",
    hint: "Give staff access to bookings and calendar.",
    to: "/dashboard/roles",
  },
];

export default function SetupChecklist() {
  const { data } = useGetSetupStatusQuery();
  const status = data?.data;
  if (!status) return null;

  const remaining = ITEMS.filter((item) => !status[item.id]);
  if (remaining.length === 0) return null;

  return (
    <section
      aria-label="Finish setting up"
      className="border border-black/10 bg-brand-mist p-5 lg:p-6"
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-base font-medium text-brand-ink">
          Finish setting up
        </h2>
        <p className="text-sm text-brand-slate">
          {ITEMS.length - remaining.length} of {ITEMS.length} done
        </p>
      </div>
      <ul className="mt-4 flex flex-col divide-y divide-black/10">
        {ITEMS.map((item) => {
          const done = status[item.id];
          return (
            <li key={item.id} className="flex items-center gap-3 py-3">
              <span
                aria-hidden
                className={`grid h-5 w-5 shrink-0 place-items-center border ${
                  done
                    ? "border-brand-ink bg-brand-ink text-white"
                    : "border-black/20 bg-white"
                }`}
              >
                {done && <Check size={12} strokeWidth={3} />}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={`text-base ${done ? "text-brand-slate line-through" : "text-brand-ink"}`}
                >
                  {item.label}
                </p>
                {!done && (
                  <p className="text-sm text-brand-slate">{item.hint}</p>
                )}
              </div>
              {!done && (
                <Link
                  to={item.to}
                  className="flex h-8 shrink-0 items-center bg-brand-ink px-3 text-sm font-medium text-white transition-opacity hover:opacity-85"
                >
                  Start
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

import { cn } from "@/lib/utils";
import type { AuthIntent } from "@/lib/authIntent";

const OPTIONS: { value: AuthIntent; label: string }[] = [
  { value: "guest", label: "Book a stay" },
  { value: "host", label: "List a property" },
];

interface Props {
  value: AuthIntent;
  onChange: (intent: AuthIntent) => void;
}

export function IntentSwitch({ value, onChange }: Props) {
  return (
    <div
      role="radiogroup"
      aria-label="What brings you here"
      className="grid w-full grid-cols-2 rounded-xl border border-black/[0.08] bg-[#EFEFF1] p-1"
    >
      {OPTIONS.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "h-9 rounded-xl text-base transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E79D6]",
              active
                ? "bg-white text-[#1C1D1F] shadow-sm"
                : "text-[#6B6F76] hover:text-[#1C1D1F]",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

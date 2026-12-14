import { useState } from "react";
import { isHex } from "@/lib/storefrontTheme";

interface Props {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

/** Native picker plus a hex box. Only commits complete, valid hex values. */
export default function ColorField({ label, value, onChange }: Props) {
  const [raw, setRaw] = useState(value);
  const [synced, setSynced] = useState(value);
  if (value !== synced) {
    setSynced(value);
    setRaw(value);
  }

  const commit = (next: string) => {
    setRaw(next);
    if (isHex(next)) onChange(next.toLowerCase());
  };

  return (
    <label className="flex items-center gap-3">
      <input
        type="color"
        value={value}
        onChange={(e) => commit(e.target.value)}
        aria-label={`${label} colour`}
        className="size-10 shrink-0 cursor-pointer rounded-lg border border-[#e8e6e3] bg-white p-1"
      />
      <span className="flex-1 text-base text-[#17191c]">{label}</span>
      <input
        value={raw}
        onChange={(e) => commit(e.target.value)}
        maxLength={7}
        spellCheck={false}
        aria-label={`${label} hex`}
        aria-invalid={!isHex(raw)}
        className="h-10 w-28 rounded-lg border border-[#e8e6e3] px-3 font-mono text-sm uppercase tabular-nums outline-none focus:border-[#c4c6ce] aria-[invalid=true]:border-red-500"
      />
    </label>
  );
}

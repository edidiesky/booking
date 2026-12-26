import type { StorefrontHealthFlag } from "@/redux/services/storefrontApi";

const FLAGS: Record<StorefrontHealthFlag, { label: string; className: string }> = {
  suspended: { label: "Suspended", className: "bg-red-50 text-red-700" },
  no_address: { label: "No address", className: "bg-red-50 text-red-700" },
  domain_failed: { label: "Domain failed", className: "bg-red-50 text-red-700" },
  domain_pending: { label: "Domain pending", className: "bg-amber-50 text-amber-800" },
  no_listings: { label: "No listings", className: "bg-amber-50 text-amber-800" },
};

export default function HealthBadges({ flags }: { flags: StorefrontHealthFlag[] }) {
  if (flags.length === 0) {
    return <span className="text-sm text-[#a3a6af]">Healthy</span>;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {flags.map((f) => (
        <span key={f} className={`rounded-xl px-2.5 py-1 text-sm ${FLAGS[f].className}`}>
          {FLAGS[f].label}
        </span>
      ))}
    </div>
  );
}

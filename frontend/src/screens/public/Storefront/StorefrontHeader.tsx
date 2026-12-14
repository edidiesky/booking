import { ChevronRight } from "lucide-react";

interface Props {
  tenantName: string | null;
  host?: string | null;
  avatarUrl?: string | null;
}

function TenantAvatar({
  name,
  avatarUrl,
}: {
  name: string | null;
  avatarUrl?: string | null;
}) {
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name ?? "Storefront"}
        className="size-10 rounded-sf-card object-cover outline outline-1 -outline-offset-1 outline-black/10"
      />
    );
  }

  const initial = (name?.trim()?.[0] ?? "?").toUpperCase();
  return (
    <div
      className="flex size-10 items-center justify-center rounded-sf-card bg-sf-primary text-lg font-semibold text-sf-on-primary"
    >
      {initial}
    </div>
  );
}

export default function StorefrontHeader({
  tenantName,
  host,
  avatarUrl,
}: Props) {
  return (
    <div className="flex items-center gap-2.5 px-4 lg:px-6 py-3 border-b border-sf-border">
      <div
        className="mx-auto w-full px-4 flex items-center gap-2.5"
        style={{ maxWidth: "1280px" }}
      >
        <TenantAvatar name={tenantName} avatarUrl={avatarUrl} />
        <div className="flex flex-col leading-tight">
          <span className="text-base font-semibold text-sf-text">
            {tenantName ?? "Storefront"}
          </span>
          {host && <span className="text-base text-sf-muted">{host}</span>}
        </div>
        <ChevronRight size={16} className="ml-1 text-sf-muted" aria-hidden />
      </div>
    </div>
  );
}

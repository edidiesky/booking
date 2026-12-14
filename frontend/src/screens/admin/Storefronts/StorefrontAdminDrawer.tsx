import Drawer from "@/components/common/Drawer";
import DrawerField from "@/components/common/DrawerField";
import DrawerSection from "@/components/common/DrawerSection";
import StorefrontPreview from "@/screens/dashboard/Roles/tabs/storefront/StorefrontPreview";
import { useGetAdminStorefrontQuery } from "@/redux/services/storefrontApi";
import { FONT_OPTIONS, RADIUS_OPTIONS } from "@/lib/storefrontTheme";
import { formatDate, formatDateTime } from "@/utils/formatDate";
import HealthBadges from "./HealthBadges";

const CUSTOM_DOMAIN_LABEL = {
  none: "Not set",
  pending: "Pending verification",
  verified: "Verified",
  failed: "Verification failed",
} as const;

function ExternalLink({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
      {url.replace("https://", "")}
    </a>
  );
}

export default function StorefrontAdminDrawer({ tenantId, onClose }: { tenantId: string; onClose: () => void }) {
  const { data, isLoading, isError } = useGetAdminStorefrontQuery(tenantId);
  const s = data?.storefront;
  const config = data?.liveConfig ?? null;

  return (
    <Drawer title={s?.tenantName ?? "Storefront"} subtitle={s?.ownerEmail ?? undefined} onClose={onClose} isLoading={isLoading} widthClass="lg:w-[640px]">
      {isError && <p role="alert" className="text-base text-red-600">Could not load this storefront.</p>}
      {s && (
        <>
          <DrawerSection label="Health">
            <HealthBadges flags={s.health} />
          </DrawerSection>

          <DrawerSection label="Address">
            <DrawerField label="Storefront" value={s.url ? <ExternalLink url={s.url} /> : "Unreachable"} />
            <DrawerField label="Subdomain" value={s.subdomain ?? "Not claimed"} />
            <DrawerField label="Custom domain" value={s.customDomain ?? "None"} />
            {s.customDomain && <DrawerField label="Domain status" value={CUSTOM_DOMAIN_LABEL[s.customDomainStatus]} />}
          </DrawerSection>

          <DrawerSection label="Seller">
            <DrawerField label="Account status" value={<span className="capitalize">{s.tenantStatus}</span>} />
            <DrawerField label="Active listings" value={String(s.activeListings)} />
            <DrawerField label="Joined" value={formatDate(s.createdAt)} />
          </DrawerSection>

          <DrawerSection label="What guests see">
            {config ? (
              <div className="flex flex-col gap-4">
                <StorefrontPreview config={config} name={s.tenantName} host={s.url?.replace("https://", "") ?? ""} listingCount={s.activeListings} />
                <div className="flex flex-wrap items-center gap-4 text-sm text-[#777b86]">
                  {(["primary", "surface", "text"] as const).map((k) => (
                    <span key={k} className="flex items-center gap-2">
                      <span className="size-4 rounded-sm outline outline-1 -outline-offset-1 outline-black/10" style={{ background: config.tokens.colors[k] }} aria-hidden />
                      <span className="capitalize">{k}</span>
                      <span className="font-mono uppercase tabular-nums">{config.tokens.colors[k]}</span>
                    </span>
                  ))}
                </div>
                <div className="text-sm text-[#777b86]">
                  {FONT_OPTIONS.find((f) => f.key === config.tokens.font)?.label} ·{" "}
                  {RADIUS_OPTIONS.find((r) => r.key === config.tokens.radius)?.label} corners
                </div>
                {config.headline && <DrawerField label="Headline" value={config.headline} />}
                {config.subline && <DrawerField label="Subline" value={config.subline} />}
              </div>
            ) : (
              <p className="text-base text-[#777b86]">Default theme. This seller has not published a customised storefront.</p>
            )}
            {s.hasUnpublishedChanges && (
              <p className="mt-3 text-sm text-[#777b86]">The seller has unpublished changes. Drafts are private and not shown here.</p>
            )}
          </DrawerSection>

          <DrawerSection label="Publish history">
            {data.versions.length === 0 ? (
              <p className="text-base text-[#777b86]">Nothing published yet.</p>
            ) : (
              <ul className="divide-y divide-[#f2f0ed] rounded-lg border border-[#e8e6e3]">
                {data.versions.map((v) => (
                  <li key={v.version} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                    <span className="font-medium tabular-nums">Version {v.version}</span>
                    <span className="text-[#777b86]">{formatDateTime(v.publishedAt)}</span>
                    {v.publishedBy && <span className="text-[#a3a6af]">{v.publishedBy}</span>}
                    {v.isLive && <span className="ml-auto rounded-xl bg-emerald-100 px-2 py-0.5 text-emerald-900">Live</span>}
                  </li>
                ))}
              </ul>
            )}
          </DrawerSection>
        </>
      )}
    </Drawer>
  );
}

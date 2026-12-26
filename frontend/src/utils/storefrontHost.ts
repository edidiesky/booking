export const PLATFORM_DOMAIN = import.meta.env.VITE_PLATFORM_DOMAIN ?? "bukkings.space";

/** Hosts that serve the marketing site and app, never a seller storefront. */
const APP_HOSTS = new Set<string>([
  PLATFORM_DOMAIN,
  `www.${PLATFORM_DOMAIN}`,
  "localhost",
  "127.0.0.1",
  ...(import.meta.env.VITE_APP_HOSTS ?? "").split(",").map((h: string) => h.trim().toLowerCase()).filter(Boolean),
]);

/** The hostname to resolve as a storefront, or null on the platform's own hosts. */
export function getStorefrontHost(hostname: string = window.location.hostname): string | null {
  const host = hostname.toLowerCase();
  return APP_HOSTS.has(host) ? null : host;
}

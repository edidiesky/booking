import type { Request } from "express";
import type { SessionDeviceMeta } from "../auth/auth.dto";
import { extractDeviceInfo } from "../../utils/deviceInfo";

function toDeviceType(device: string): SessionDeviceMeta["deviceType"] {
  const d = device.toLowerCase();
  if (d === "mobile") return "mobile";
  if (d === "tablet") return "tablet";
  if (d === "desktop") return "desktop";
  return "unknown";
}

const NON_GEO_LOCATIONS = new Set(["Unknown Location", "Local Network"]);

function knownOrNull(value: string): string | null {
  const v = value.trim();
  return !v || v.toLowerCase().startsWith("unknown") ? null : v;
}

function toSessionDeviceMeta(
  info: Awaited<ReturnType<typeof extractDeviceInfo>>,
): SessionDeviceMeta {
  const parts = NON_GEO_LOCATIONS.has(info.location)
    ? []
    : info.location.split(",").map((s) => s.trim()).filter(Boolean);
  const city = parts.length >= 2 ? parts[0] : null;
  const country = parts.length >= 1 ? parts[parts.length - 1] : null;

  const browser = knownOrNull(info.browser);
  const os = knownOrNull(info.os);
  const deviceLabel =
    browser && os ? `${browser} on ${os}` : (browser ?? os ?? "Unknown device");

  return {
    deviceLabel,
    deviceType: toDeviceType(info.device),
    os,
    browser,
    ipAddress: info.ipAddress,
    city,
    country,
  };
}

export const deviceOf = async (req: Request): Promise<SessionDeviceMeta> =>
  toSessionDeviceMeta(await extractDeviceInfo(req));

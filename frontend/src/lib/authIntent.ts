export type AuthIntent = "guest" | "host";

const KEY = "auth:intent";

export const parseIntent = (value: string | null): AuthIntent =>
  value === "host" ? "host" : "guest";

export function saveIntent(intent: AuthIntent): void {
  try {
    sessionStorage.setItem(KEY, intent);
  } catch {
    /* sessionStorage unavailable, intent falls back to guest */
  }
}

/** Overwritten by every visit to an auth screen, so it never goes stale. */
export function peekIntent(): AuthIntent {
  try {
    return parseIntent(sessionStorage.getItem(KEY));
  } catch {
    return "guest";
  }
}

/** Only same-origin paths are allowed as a post-login target. */
export function safeReturnTo(value: string | null | undefined): string {
  return value && value.startsWith("/") && !value.startsWith("//")
    ? value
    : "/";
}

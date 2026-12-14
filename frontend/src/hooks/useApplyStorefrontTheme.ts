import { useEffect } from "react";
import { themeVars, type StorefrontConfig } from "@/lib/storefrontTheme";

/** Puts the seller's tokens on :root so portals (modals, popovers) inherit them too. */
export function useApplyStorefrontTheme(config: StorefrontConfig | null, title: string | null) {
  useEffect(() => {
    if (!config) return;
    const root = document.documentElement;
    const vars = Object.entries(themeVars(config.tokens)) as [string, string][];
    for (const [name, value] of vars) root.style.setProperty(name, value);
    const previousTitle = document.title;
    if (title) document.title = title;
    return () => {
      for (const [name] of vars) root.style.removeProperty(name);
      document.title = previousTitle;
    };
  }, [config, title]);
}

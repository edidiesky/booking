import { useMemo } from "react";
import { getStorefrontHost } from "@/utils/storefrontHost";
import { useGetStorefrontByHostQuery } from "@/redux/services/storefrontApi";

export function useTenantContext() {
  const host = useMemo(() => getStorefrontHost(), []);

  const { data, isLoading, isError } = useGetStorefrontByHostQuery(host!, {
    skip: !host,
  });

  return {
    isStorefrontContext: !!host,
    host,
    tenantId: data?.tenantId ?? null,
    tenantName: data?.tenantName ?? null,
    avatarUrl: data?.avatarUrl ?? null,
    config: data?.config ?? null,
    isUnresolvedHost: !!host && !isLoading && (isError || !data),
    isLoading: !!host && isLoading,
  };
}

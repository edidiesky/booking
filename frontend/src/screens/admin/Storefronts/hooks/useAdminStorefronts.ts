import { useEffect, useState } from "react";
import {
  useGetAdminStorefrontStatsQuery,
  useListAdminStorefrontsQuery,
  type StorefrontFilter,
} from "@/redux/services/storefrontApi";

const PAGE_SIZE = 25;
const POLL_MS = 60_000;

export function useAdminStorefronts() {
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<StorefrontFilter>("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(id);
  }, [search]);

  useEffect(() => setPage(1), [filter, debouncedSearch]);

  const list = useListAdminStorefrontsQuery(
    { page, limit: PAGE_SIZE, search: debouncedSearch, filter },
    { pollingInterval: POLL_MS },
  );
  const stats = useGetAdminStorefrontStatsQuery(undefined, { pollingInterval: POLL_MS });

  return {
    page,
    setPage,
    filter,
    setFilter,
    search,
    setSearch,
    list: list.data,
    stats: stats.data,
    isLoading: list.isLoading,
    isFetching: list.isFetching || stats.isFetching,
    isError: list.isError,
    refresh: () => {
      void list.refetch();
      void stats.refetch();
    },
  };
}

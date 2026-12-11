import { useQuery } from "@tanstack/react-query";
import { getDemoCatalog, useDemoStores } from "@/lib/storepromo-demo";
import { demo, readCatalog } from "@/lib/storepromo";

export function isCatalogSchemaMissing(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "PGRST205" || error.code === "42P01")
  );
}

export function useCatalog(refresh = false) {
  const examples = useDemoStores();
  const live = useQuery({
    queryKey: ["storepromo", "catalog"],
    queryFn: readCatalog,
    enabled: !demo,
    refetchInterval: refresh ? 30_000 : false,
    retry: (failures, error) => failures < 3 && !isCatalogSchemaMissing(error),
  });
  const missingSchema = isCatalogSchemaMissing(live.error);
  const usingLocalExamples =
    missingSchema &&
    !live.data &&
    typeof window !== "undefined" &&
    ["127.0.0.1", "localhost", "[::1]"].includes(window.location.hostname);
  return {
    ...live,
    missingSchema,
    usingLocalExamples,
    ...(demo || usingLocalExamples
      ? { data: getDemoCatalog(examples), isPending: false, isError: false }
      : {}),
  };
}

import { createFileRoute } from "@tanstack/react-router";
import { StoreDirectory } from "@/components/storepromo/Marketplace";

export const Route = createFileRoute("/lojas/")({
  head: () => ({ meta: [{ title: "Lojas | StorePromo" }] }),
  component: StoreDirectory,
});

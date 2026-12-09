import { createFileRoute } from "@tanstack/react-router";
import { Promo } from "@/components/storepromo/Marketplace";

export const Route = createFileRoute("/promo")({
  head: () => ({ meta: [{ title: "Promo | StorePromo" }] }),
  component: Promo,
});

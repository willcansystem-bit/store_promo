import { createFileRoute } from "@tanstack/react-router";
import { Marketplace } from "@/components/storepromo/Marketplace";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "StorePromo | Compre de lojas locais" }] }),
  component: Marketplace,
});

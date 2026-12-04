import { createFileRoute } from "@tanstack/react-router";
import { Seller } from "@/components/storepromo/Seller";

export const Route = createFileRoute("/vender")({
  head: () => ({ meta: [{ title: "Área do lojista | StorePromo" }] }),
  component: Seller,
});

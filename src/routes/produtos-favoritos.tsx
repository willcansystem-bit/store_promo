import { createFileRoute } from "@tanstack/react-router";
import { FavoriteProducts } from "@/components/storepromo/Marketplace";

export const Route = createFileRoute("/produtos-favoritos")({
  head: () => ({ meta: [{ title: "Produtos favoritos | StorePromo" }] }),
  component: FavoriteProducts,
});

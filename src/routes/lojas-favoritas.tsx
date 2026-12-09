import { createFileRoute } from "@tanstack/react-router";
import { StoreDirectory } from "@/components/storepromo/Marketplace";

export const Route = createFileRoute("/lojas-favoritas")({
  head: () => ({ meta: [{ title: "Lojas favoritas | StorePromo" }] }),
  component: FavoriteStoresPage,
});

function FavoriteStoresPage() {
  return <StoreDirectory favoritesOnly />;
}

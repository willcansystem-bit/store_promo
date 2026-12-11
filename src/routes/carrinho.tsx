import { createFileRoute } from "@tanstack/react-router";
import { ShoppingCartPage } from "@/components/storepromo/ShoppingCart";

export const Route = createFileRoute("/carrinho")({
  head: () => ({ meta: [{ title: "Carrinho | StorePromo" }] }),
  component: ShoppingCartPage,
});

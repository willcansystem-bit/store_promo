import { createFileRoute } from "@tanstack/react-router";
import { StoreSettings, type MarketArea } from "@/components/storepromo/MarketTools";

export const Route = createFileRoute("/ajustes")({
  head: () => ({ meta: [{ title: "Configurações | StorePromo" }] }),
  validateSearch: (search): { painel?: MarketArea } => {
    const area = search["painel"];
    return area === "seller" || area === "admin" ? { painel: area } : {};
  },
  component: SettingsRoute,
});

function SettingsRoute() {
  return <StoreSettings area={Route.useSearch().painel ?? "buyer"} />;
}

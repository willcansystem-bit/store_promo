import { createFileRoute } from "@tanstack/react-router";
import { BuyerAccount } from "@/components/storepromo/BuyerAccount";

export const Route = createFileRoute("/conta")({
  head: () => ({ meta: [{ title: "Minha conta | StorePromo" }] }),
  validateSearch: (search): { cadastro?: "endereco" } =>
    search["cadastro"] === "endereco" ? { cadastro: "endereco" } : {},
  component: AccountRoute,
});

function AccountRoute() {
  const { cadastro } = Route.useSearch();
  return <BuyerAccount startAddressRegistration={cadastro === "endereco"} />;
}

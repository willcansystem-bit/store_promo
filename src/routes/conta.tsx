import { createFileRoute } from "@tanstack/react-router";
import { BuyerAccount } from "@/components/storepromo/BuyerAccount";

export const Route = createFileRoute("/conta")({
  head: () => ({ meta: [{ title: "Minha conta | StorePromo" }] }),
  validateSearch: (search): { cadastro?: "endereco"; email?: "recuperar" | "confirmar" } => ({
    ...(search["cadastro"] === "endereco" ? { cadastro: "endereco" } : {}),
    ...(search["email"] === "recuperar" || search["email"] === "confirmar"
      ? { email: search["email"] }
      : {}),
  }),
  component: AccountRoute,
});

function AccountRoute() {
  const { cadastro, email } = Route.useSearch();
  return (
    <BuyerAccount
      startAddressRegistration={cadastro === "endereco"}
      recoverPassword={email === "recuperar"}
    />
  );
}

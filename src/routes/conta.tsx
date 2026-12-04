import { createFileRoute } from "@tanstack/react-router";
import { BuyerAccount } from "@/components/storepromo/BuyerAccount";

export const Route = createFileRoute("/conta")({
  head: () => ({ meta: [{ title: "Minha conta | StorePromo" }] }),
  component: BuyerAccount,
});

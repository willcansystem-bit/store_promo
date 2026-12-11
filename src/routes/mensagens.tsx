import { createFileRoute } from "@tanstack/react-router";
import { ProductMessagePage } from "@/components/storepromo/ProductMessages";

export const Route = createFileRoute("/mensagens")({
  head: () => ({ meta: [{ title: "Mensagens | StorePromo" }] }),
  validateSearch: (search): { produto?: string; conversa?: string } => ({
    ...(typeof search["produto"] === "string" ? { produto: search["produto"] } : {}),
    ...(typeof search["conversa"] === "string" ? { conversa: search["conversa"] } : {}),
  }),
  component: MessagesRoute,
});

function MessagesRoute() {
  const { produto, conversa } = Route.useSearch();
  return <ProductMessagePage productId={produto ?? ""} threadId={conversa ?? ""} />;
}

import { createFileRoute } from "@tanstack/react-router";
import { Marketplace } from "@/components/storepromo/Marketplace";

export const Route = createFileRoute("/lojas/$slug")({
  head: () => ({ meta: [{ title: "Loja | StorePromo" }] }),
  component: StorePage,
});

function StorePage() {
  const { slug } = Route.useParams();
  return <Marketplace key={slug} storeSlug={slug} />;
}

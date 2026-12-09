import { createFileRoute } from "@tanstack/react-router";
import { ForYou } from "@/components/storepromo/Marketplace";

export const Route = createFileRoute("/for-you")({
  head: () => ({ meta: [{ title: "For You | StorePromo" }] }),
  component: ForYou,
});

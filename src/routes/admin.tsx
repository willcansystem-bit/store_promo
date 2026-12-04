import { createFileRoute } from "@tanstack/react-router";
import { AdminPanel } from "@/components/storepromo/AdminPanel";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [{ title: "Administração | StorePromo" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminPanel,
});

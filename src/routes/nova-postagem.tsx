import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Access } from "@/components/giro/Access";
import { PageHeader } from "@/components/giro/AppShell";
import { PublishPost } from "@/components/giro/PublishPost";

export const Route = createFileRoute("/nova-postagem")({
  head: () => ({ meta: [{ title: "Nova postagem — Giro+" }] }),
  component: () => (
    <>
      <PageHeader title="Nova postagem" />
      <Access role="admin">
        <Link
          to="/funcoes"
          className="mx-4 mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Voltar para Funções
        </Link>
        <PublishPost />
      </Access>
    </>
  ),
});

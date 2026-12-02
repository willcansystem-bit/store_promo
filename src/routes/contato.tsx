import { createFileRoute, Navigate } from "@tanstack/react-router";
import { PageHeader } from "@/components/giro/AppShell";
import { Access } from "@/components/giro/Access";
import { TeamInbox } from "@/components/giro/TeamInbox";
import { useRoles } from "@/hooks/useRoles";
export const Route = createFileRoute("/contato")({
  component: () => (
    <>
      <PageHeader title="Fale com o Giro+" />
      <Access>
        <ContactInbox />
      </Access>
    </>
  ),
});

function ContactInbox() {
  const roles = useRoles();
  if (roles.isPending) return <p className="p-4">Carregando atendimento…</p>;
  if (roles.isError && !roles.data) {
    return (
      <button className="p-4 text-primary" onClick={() => roles.refetch()}>
        Tentar carregar atendimento novamente
      </button>
    );
  }
  if (roles.data?.admin) return <Navigate to="/administracao" replace />;
  return <TeamInbox />;
}

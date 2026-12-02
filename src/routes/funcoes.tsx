import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Bell,
  Bookmark,
  ChartNoAxesCombined,
  LayoutGrid,
  Mail,
  Megaphone,
  PenLine,
  Settings,
  Siren,
  User,
} from "lucide-react";
import { Access } from "@/components/giro/Access";
import { PageHeader } from "@/components/giro/AppShell";

const sections = [
  {
    title: "Editorial",
    links: [
      { label: "Nova postagem", to: "/nova-postagem", icon: PenLine, primary: true },
      { label: "Ocorrências", to: "/ocorrencias", search: { aba: "revisar" }, icon: Siren },
      { label: "Caixa de atendimento", to: "/administracao", icon: Mail },
      { label: "Métricas", to: "/metricas", icon: ChartNoAxesCombined },
      { label: "Anúncios", to: "/anuncios", icon: Megaphone },
    ],
  },
  {
    title: "Navegação e conta",
    links: [
      { label: "Canais", to: "/canais", icon: LayoutGrid },
      { label: "Salvos", to: "/salvos", icon: Bookmark },
      { label: "Perfil", to: "/perfil", icon: User },
      { label: "Notificações", to: "/notificacoes", icon: Bell },
      { label: "Configurações", to: "/configuracoes", icon: Settings },
    ],
  },
] as const;

export const Route = createFileRoute("/funcoes")({
  head: () => ({ meta: [{ title: "Funções — Giro+" }] }),
  component: () => (
    <>
      <PageHeader title="Funções" />
      <Access role="admin">
        <div className="space-y-6 p-4">
          {sections.map(({ title, links }) => (
            <nav key={title} aria-label={title} className="space-y-2">
              <h2 className="text-sm font-semibold text-muted-foreground">{title}</h2>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {links.map(({ label, icon: Icon, ...shortcut }) => {
                  const { to } = shortcut;
                  const primary = "primary" in shortcut;
                  return (
                    <Link
                      key={label}
                      to={to}
                      search={"search" in shortcut ? shortcut.search : {}}
                      className={`flex min-h-24 flex-col justify-between gap-2 rounded-2xl border p-3 font-semibold transition-colors motion-reduce:transition-none ${
                        primary
                          ? "border-primary/40 bg-accent text-accent-foreground hover:border-primary"
                          : "border-border bg-card text-card-foreground hover:border-primary/45 hover:bg-secondary"
                      }`}
                    >
                      <Icon
                        className={`size-6 ${primary ? "" : "text-primary"}`}
                        aria-hidden="true"
                      />
                      <span className="text-sm">{label}</span>
                    </Link>
                  );
                })}
              </div>
            </nav>
          ))}
        </div>
      </Access>
    </>
  ),
});

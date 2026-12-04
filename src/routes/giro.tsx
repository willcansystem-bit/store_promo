import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth, useMyState } from "@/hooks/useAuth";
import { Feed } from "@/components/giro/Feed";
import { topicKey } from "@/lib/topics";
import { PageHeader } from "@/components/giro/AppShell";

export const Route = createFileRoute("/giro")({
  validateSearch: (search: Record<string, unknown>): { tab?: "para-voce" | "ultimas" } => ({
    tab: search["tab"] === "para-voce" ? "para-voce" : "ultimas",
  }),
  head: () => ({ meta: [{ title: "Giro+ — notícias com conversa" }] }),
  component: Home,
});

function Home() {
  const { tab = "ultimas" } = Route.useSearch();
  const { user, loading } = useAuth();
  const me = useMyState();
  const follows = [...(me.data?.follows ?? [])].sort();
  const interests = [
    ...new Set((me.data?.profile?.interests ?? []).map(topicKey).filter(Boolean)),
  ].sort();
  return (
    <>
      <PageHeader>
        <div role="tablist" aria-label="Feed" className="flex">
          {(
            [
              ["para-voce", "Para você"],
              ["ultimas", "Últimas"],
            ] as const
          ).map(([value, label]) => (
            <Link
              key={value}
              to="/giro"
              search={{ tab: value }}
              role="tab"
              aria-selected={tab === value}
              className="flex-1 border-b-2 border-transparent py-4 text-center font-semibold text-muted-foreground aria-selected:border-primary aria-selected:text-foreground"
            >
              {label}
            </Link>
          ))}
        </div>
      </PageHeader>
      {tab === "ultimas" ? (
        <Feed queryKey={["ultimas"]} showFollow />
      ) : loading || (user && me.isPending) ? (
        <p className="p-6">Carregando seu giro…</p>
      ) : !user ? (
        <EmptyCta
          text="Entre com Google para acompanhar seus interesses e os canais que você segue."
          to="/entrar"
          cta="Entrar com Google"
        />
      ) : me.isError ? (
        <button className="p-6" onClick={() => me.refetch()}>
          Não foi possível carregar suas preferências. Tentar novamente
        </button>
      ) : interests.length > 0 ? (
        <Feed
          queryKey={["para-voce", user.id, follows, interests]}
          personalized
          empty="Ainda não há notícias com suas tags ou dos canais que você segue."
        />
      ) : follows.length === 0 ? (
        <div className="text-center">
          <EmptyCta
            text="Seu giro começa aqui. Siga os canais que você gosta para acompanhar as notícias."
            to="/canais"
            cta="Escolher canais"
          />
          <Link to="/perfil" className="inline-block pb-6 text-primary">
            Escolher tags de interesse
          </Link>
        </div>
      ) : (
        <Feed queryKey={["para-voce", user.id, follows.join(",")]} channelIds={follows} />
      )}
    </>
  );
}

function EmptyCta({ text, to, cta }: { text: string; to: "/entrar" | "/canais"; cta: string }) {
  return (
    <div className="px-6 py-16 text-center">
      <p className="text-muted-foreground">{text}</p>
      <Link
        to={to}
        className="mt-4 inline-block rounded-full bg-primary px-5 py-2.5 font-semibold text-primary-foreground"
      >
        {cta}
      </Link>
    </div>
  );
}

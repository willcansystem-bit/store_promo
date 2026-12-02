import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CheckCheck,
  MessageCircle,
  Newspaper,
  Siren,
  ClipboardCheck,
  StickyNote,
} from "lucide-react";
import { community } from "@/lib/community";
import { useNotifications, type AppNotification } from "@/lib/notifications";
import { fullDate } from "@/lib/api";
import { PageHeader } from "@/components/giro/AppShell";
import { Access } from "@/components/giro/Access";
import { Button } from "@/components/ui/button";

const kinds = {
  urgent: { label: "Notícia urgente", icon: Siren },
  post: { label: "Canal que você segue", icon: Newspaper },
  reply: { label: "Comentário", icon: MessageCircle },
  decision: { label: "Ocorrência", icon: ClipboardCheck },
  note: { label: "Ocorrência", icon: StickyNote },
} as const;

export const Route = createFileRoute("/notificacoes")({
  component: () => (
    <>
      <PageHeader title="Notificações" />
      <Access>
        <Notifications />
      </Access>
    </>
  ),
});

function Notifications() {
  const cache = useQueryClient();
  const query = useNotifications();
  const read = useMutation({
    mutationFn: (through: string) =>
      community("giro_mark_notifications_read", { p_through: through }),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const { data } = query;
  const missing = (query.error as { code?: string } | null)?.code === "PGRST202";
  return (
    <section className="space-y-4 p-4" aria-label="Central de notificações">
      {query.isPending && <p>Carregando notificações…</p>}
      {query.isError && (
        <div className="space-y-2" role="alert">
          <p>
            {missing
              ? "A central de notificações será liberada após a atualização do Supabase."
              : "Não foi possível carregar as notificações."}
          </p>
          <Button variant="outline" onClick={() => query.refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {data && !data.enabled && (
        <p className="text-sm text-muted-foreground">
          Ative os alertas em{" "}
          <Link to="/configuracoes" className="text-primary underline">
            Configurações
          </Link>{" "}
          para receber notificações.
        </p>
      )}
      {data?.enabled && (
        <>
          {data.unread > 0 && data.latest_at && (
            <Button
              variant="outline"
              disabled={read.isPending}
              onClick={() => {
                if (data.latest_at) read.mutate(data.latest_at);
              }}
            >
              <CheckCheck aria-hidden="true" /> Marcar todas como lidas
            </Button>
          )}
          {read.isError && (
            <p className="text-sm text-destructive" role="alert">
              Não foi possível marcar as notificações. Tente novamente.
            </p>
          )}
          {data.items.length ? (
            <ul className="space-y-2">
              {data.items.map((item) => (
                <NotificationItem item={item} key={item.id} />
              ))}
            </ul>
          ) : (
            <p>Nenhuma notificação por enquanto.</p>
          )}
        </>
      )}
    </section>
  );
}

function NotificationItem({ item }: { item: AppNotification }) {
  const { label, icon: Icon } = kinds[item.kind];
  const content = (
    <>
      <Icon className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <p className="text-xs text-muted-foreground">
          {label} · {fullDate(item.at)}
          {item.unread && " · Nova"}
        </p>
        <p className="break-words font-semibold">{item.title}</p>
        <p className="break-words text-sm text-muted-foreground">{item.detail}</p>
      </div>
    </>
  );
  const style = `flex gap-3 rounded-2xl border p-3 hover:bg-secondary ${item.unread ? "border-primary/35 bg-accent/30" : "bg-card"}`;
  return (
    <li>
      {item.slug ? (
        <Link to="/noticia/$slug" params={{ slug: item.slug }} className={style}>
          {content}
        </Link>
      ) : (
        <Link to="/ocorrencias" search={{ aba: "meus-envios" }} className={style}>
          {content}
        </Link>
      )}
    </li>
  );
}

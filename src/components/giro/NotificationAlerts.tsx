import { useEffect, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { BellRing } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useNotificationPreference, useNotifications } from "@/lib/notifications";

export function NotificationAlerts({ onNotificationsPage }: { onNotificationsPage: boolean }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data } = useNotifications();
  const announced = useRef<{ user: string; at: string } | null>(null);
  const userId = user?.id;
  const hasUnread = data?.enabled && data.unread > 0;
  const latestAt = data?.latest_at;

  useEffect(() => {
    if (!userId || !hasUnread || !latestAt) return;
    const previous = announced.current;
    if (previous?.user === userId && previous.at >= latestAt) return;
    announced.current = { user: userId, at: latestAt };
    if (!onNotificationsPage) {
      toast("Você tem novidades no Giro+", {
        action: { label: "Ver", onClick: () => void navigate({ to: "/notificacoes" }) },
      });
    }
  }, [userId, hasUnread, latestAt, onNotificationsPage, navigate]);

  return null;
}

export function NotificationPrompt() {
  const { data } = useNotifications();
  const preference = useNotificationPreference();
  if (data?.enabled !== null) return null;
  return (
    <section
      aria-label="Permissão para alertas do Giro+"
      className="fixed right-0 bottom-20 left-0 z-30 mx-auto w-[calc(100%_-_2rem)] max-w-[560px] space-y-2 rounded-2xl border bg-card p-4 shadow-xl"
    >
      <h2 className="flex items-center gap-2 font-semibold">
        <BellRing className="size-5 text-primary" aria-hidden="true" />
        Quer receber alertas do Giro+?
      </h2>
      <p className="text-sm text-muted-foreground">
        Receba avisos de notícias urgentes, canais que segue e respostas enquanto usa o app.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={preference.isPending}
          onClick={() => preference.mutate(true)}
        >
          Aceitar alertas
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={preference.isPending}
          onClick={() => preference.mutate(false)}
        >
          Agora não
        </Button>
      </div>
      {preference.isError && (
        <p className="text-sm text-destructive" role="alert">
          Não foi possível salvar sua escolha. Tente novamente.
        </p>
      )}
    </section>
  );
}

export function NotificationSettings() {
  const { data } = useNotifications();
  const preference = useNotificationPreference();
  if (!data) return null;
  return (
    <section
      className="space-y-2 rounded-2xl border bg-card p-4"
      aria-label="Alertas de notificações"
    >
      <h2 className="font-semibold">Alertas de notificações</h2>
      <p className="text-sm text-muted-foreground">
        {data.enabled
          ? "Você recebe alertas enquanto usa o Giro+."
          : "Os alertas do Giro+ estão desativados."}
      </p>
      <Button
        type="button"
        variant="outline"
        disabled={preference.isPending}
        onClick={() => preference.mutate(data.enabled !== true)}
      >
        {data.enabled ? "Desativar alertas" : "Ativar alertas"}
      </Button>
      {preference.isError && (
        <p className="text-sm text-destructive" role="alert">
          Não foi possível salvar sua escolha.
        </p>
      )}
    </section>
  );
}

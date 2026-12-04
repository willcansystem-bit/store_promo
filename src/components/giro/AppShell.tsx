import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  Siren,
  Bookmark,
  Home,
  LayoutGrid,
  User,
  Menu,
  Mail,
  Settings,
  LogIn,
  Shield,
} from "lucide-react";
import { fetchChannels } from "@/lib/api";
import { community } from "@/lib/community";
import { useOccurrenceSummary } from "@/lib/occurrences";
import { useAuth, useMyState } from "@/hooks/useAuth";
import { useRoles } from "@/hooks/useRoles";
import { Logo } from "./Brand";
import { UserAvatar } from "./UserAvatar";
import { SponsoredAds } from "./SponsoredAds";
import { NotificationAlerts, NotificationPrompt } from "./NotificationAlerts";
import { useNotifications } from "@/lib/notifications";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const NAV = [
  { to: "/giro", label: "Início", icon: Home },
  { to: "/canais", label: "Canais", icon: LayoutGrid },
  { to: "/salvos", label: "Salvos", icon: Bookmark },
  { to: "/perfil", label: "Perfil", icon: User },
] as const;

const ADMIN_NAV = [NAV[0], { to: "/funcoes", label: "Funções", icon: LayoutGrid }] as const;

export function channelsQuery() {
  return { queryKey: ["channels"], queryFn: fetchChannels, staleTime: 60_000 };
}

function MoreLinks() {
  const { user } = useAuth();
  const { data: roles } = useRoles();
  const me = useMyState();
  const unread = useQuery({
    queryKey: ["unread", user?.id],
    enabled: !!user,
    refetchInterval: 15000,
    queryFn: () => community<number>("giro_unread"),
  });
  return (
    <div className="flex flex-col gap-3 p-3 text-sm">
      {user && (
        <Link to="/perfil" className="flex items-center gap-2">
          <UserAvatar url={me.data?.profile?.avatar_url} name={me.data?.profile?.display_name} />
          <span>{me.data?.profile?.display_name ?? "Meu perfil"}</span>
        </Link>
      )}
      <Link to="/contato" className="flex items-center gap-3 rounded-xl p-2 hover:bg-secondary">
        <Mail className="h-5 w-5 shrink-0" />
        Fale com o Giro+ {unread.data ? `(${unread.data})` : ""}
      </Link>
      <Link
        to="/configuracoes"
        className="flex items-center gap-3 rounded-xl p-2 hover:bg-secondary"
      >
        <Settings className="h-5 w-5 shrink-0" />
        Configurações
      </Link>
      {roles?.staff && (
        <Link
          to="/administracao"
          className="flex items-center gap-3 rounded-xl p-2 hover:bg-secondary"
        >
          <Shield className="h-5 w-5 shrink-0" />
          Administração
        </Link>
      )}
      {!user && (
        <Link
          to="/entrar"
          className="flex items-center gap-3 rounded-xl p-2 font-semibold text-primary hover:bg-secondary"
        >
          <LogIn className="h-5 w-5 shrink-0" />
          Entrar com Google
        </Link>
      )}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useRouterState({ select: (state) => state.location });
  const navigate = useNavigate();
  const roleQuery = useRoles();
  const nav = roleQuery.data?.admin ? ADMIN_NAV : NAV;
  const publicPage = location.pathname === "/giro" || location.pathname === "/entrar";
  useEffect(() => {
    if (!loading && !user && !publicPage) {
      navigate({ to: "/entrar" });
    }
  }, [loading, user, publicPage, navigate]);
  return (
    <div className="mx-auto flex min-h-screen justify-center bg-app-surround">
      <main className="giro-surface min-h-screen w-full max-w-[640px] border-x border-border bg-background pb-24 shadow-xl">
        {publicPage || (!loading && user) ? (
          children
        ) : (
          <p className="p-6 text-muted-foreground">
            {loading ? "Verificando sua sessão…" : "Entre com Google para continuar…"}
          </p>
        )}
      </main>
      {user && location.pathname !== "/entrar" && (
        <>
          <NotificationPrompt />
          <NotificationAlerts onNotificationsPage={location.pathname === "/notificacoes"} />
        </>
      )}
      <SponsoredAds
        enabled={
          !loading &&
          location.pathname !== "/entrar" &&
          (user ? !!roleQuery.data && !roleQuery.data.admin : publicPage)
        }
      />
      <nav
        aria-label="Navegação inferior"
        className={`glass glass-dock fixed bottom-2 left-1/2 z-40 grid w-[calc(100%_-_1rem)] max-w-[624px] -translate-x-1/2 gap-1 rounded-full border p-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] ${roleQuery.data?.admin ? "grid-cols-2" : "grid-cols-4"}`}
      >
        {nav.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: to === "/giro", includeSearch: false }}
            className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-full border border-transparent px-1 text-xs text-muted-foreground hover:bg-card/50 hover:text-foreground data-[status=active]:border-primary/30 data-[status=active]:bg-primary/12 data-[status=active]:text-foreground"
          >
            <Icon className="size-5" aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function PageHeader({ title, children }: { title?: ReactNode; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { data: roles } = useRoles();
  const { data: occurrenceSummary } = useOccurrenceSummary();
  const pendingOccurrences = occurrenceSummary?.pending ?? 0;
  const unreadOccurrences = occurrenceSummary?.admin ? (occurrenceSummary.unread ?? 0) : 0;
  const occurrenceBadge = unreadOccurrences || pendingOccurrences;
  const occurrenceLabel = pendingOccurrences
    ? `Urgência: ${pendingOccurrences} pendentes${unreadOccurrences ? `, ${unreadOccurrences} sem leitura` : ""}`
    : "Urgência: enviar ocorrência";
  const { data: notifications } = useNotifications();
  const unread = notifications?.enabled ? notifications.unread : 0;
  return (
    <header className="glass sticky top-0 z-30 border-b">
      <div className="flex h-14 items-center justify-between px-4">
        <h1 className="min-w-0 truncate text-xl font-bold">{title ?? <Logo />}</h1>
        <div className="flex items-center gap-1">
          {!roles?.admin && (
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Menu"
                  className="rounded-full border border-border bg-card/45 p-2.5 text-foreground hover:border-primary/35 data-[state=open]:border-primary/35 data-[state=open]:bg-accent"
                >
                  <Menu className="h-5 w-5" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                sideOffset={8}
                className="glass w-72 max-w-[calc(100vw_-_2rem)] rounded-3xl border p-1 motion-reduce:animate-none"
                onClick={() => setOpen(false)}
              >
                <nav aria-label="Mais opções">
                  <MoreLinks />
                </nav>
              </PopoverContent>
            </Popover>
          )}
          <Link
            to="/ocorrencias"
            search={pendingOccurrences ? { aba: "revisar" } : {}}
            aria-label={occurrenceLabel}
            data-unread={unreadOccurrences > 0 || undefined}
            className="urgency-button relative inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-urgent px-3 text-xs font-bold text-primary-foreground shadow-sm hover:bg-urgent/90"
          >
            <Siren className="size-4" aria-hidden="true" />
            Urgência
            {pendingOccurrences > 0 && (
              <span
                aria-hidden="true"
                className={
                  unreadOccurrences
                    ? "rounded-full bg-primary-foreground px-1.5 text-urgent"
                    : "rounded-full bg-background px-1.5 text-foreground"
                }
              >
                {occurrenceBadge > 99 ? "99+" : occurrenceBadge}
              </span>
            )}
          </Link>
          <Link
            to="/notificacoes"
            aria-label={unread ? `Notificações: ${unread} não lidas` : "Notificações"}
            className="relative rounded-full p-2.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {unread > 0 && (
              <span className="absolute right-0 top-0 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] font-bold text-primary-foreground">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Link>
        </div>
      </div>
      {children}
    </header>
  );
}

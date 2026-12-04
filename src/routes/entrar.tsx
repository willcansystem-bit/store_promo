import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { PageHeader } from "@/components/giro/AppShell";
import { Button } from "@/components/ui/button";
import { GoogleMark } from "@/components/ui/GoogleMark";

export const Route = createFileRoute("/entrar")({ component: Login });

function Login() {
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const attempted = useRef(false);
  const launching = useRef(false);
  const finish = useCallback(async () => {
    attempted.current = true;
    const {
      data: { user: currentUser },
      error: sessionError,
    } = await supabase.auth.getUser();
    if (sessionError || !currentUser)
      throw new Error(
        "Não foi possível confirmar sua sessão. Tente entrar novamente com o Google.",
      );
    let channelId: string | null = null;
    try {
      channelId = sessionStorage.getItem("giro:follow");
      sessionStorage.removeItem("giro:follow");
      sessionStorage.removeItem("giro:next");
    } catch {
      // Login also works when session storage is blocked.
    }
    if (channelId) {
      const followChannel = async (id: string) => {
        const { error } = await supabase
          .from("channel_follows")
          .upsert(
            { user_id: currentUser.id, channel_id: id },
            { onConflict: "user_id,channel_id", ignoreDuplicates: true },
          );
        if (error) throw error;
        void cache.invalidateQueries({ queryKey: ["me"] });
        void cache.invalidateQueries({ queryKey: ["channels"] });
      };
      void followChannel(channelId).catch(() =>
        toast.error("Não foi possível seguir o canal. Abra o canal e tente novamente."),
      );
    }
    void cache.invalidateQueries({ queryKey: ["me"] });
    await navigate({ to: "/giro", search: { tab: "ultimas" }, replace: true });
  }, [cache, navigate]);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    if (query.has("error") || fragment.has("error")) {
      setNotice("A entrada com Google foi cancelada ou não pôde ser concluída. Tente novamente.");
      const cleaned = new URL(window.location.href);
      for (const key of ["error", "error_code", "error_description"])
        cleaned.searchParams.delete(key);
      if (fragment.has("error")) cleaned.hash = "";
      window.history.replaceState(window.history.state, "", cleaned);
    }
  }, []);

  useEffect(() => {
    if (!user || loading || launching.current || attempted.current) return;
    attempted.current = true;
    setBusy(true);
    finish()
      .catch((error) =>
        setNotice(error instanceof Error ? error.message : "Não foi possível continuar."),
      )
      .finally(() => setBusy(false));
  }, [user, loading, finish]);

  async function signIn() {
    if (launching.current) return;
    launching.current = true;
    setBusy(true);
    setNotice("");
    try {
      if (user) {
        await finish();
        setBusy(false);
        return;
      }
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/entrar`,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error || !data.url)
        throw new Error("Não foi possível iniciar a entrada com Google. Tente novamente.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Não foi possível entrar com Google.");
      setBusy(false);
    } finally {
      launching.current = false;
    }
  }

  return (
    <>
      <PageHeader title="Entrar" />
      <section className="px-5 py-10 sm:px-8">
        <div className="space-y-6 rounded-3xl border border-border bg-card p-6 sm:p-8">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold tracking-tight">Seu giro começa com você.</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Entre com sua conta Google para seguir canais, salvar notícias e participar das
              conversas.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={busy || loading}
            aria-busy={busy || loading}
            onClick={signIn}
            className="h-12 w-full rounded-full bg-white text-base font-semibold text-slate-900 hover:bg-slate-100 hover:text-slate-900"
          >
            {busy || loading ? (
              <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
            ) : (
              <GoogleMark />
            )}
            {loading
              ? "Verificando sua sessão…"
              : busy
                ? "Aguarde…"
                : user
                  ? "Continuar"
                  : "Continuar com Google"}
          </Button>
          {notice && (
            <p role="alert" className="rounded-2xl border border-border bg-secondary p-3 text-sm">
              {notice}
            </p>
          )}
          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            No primeiro acesso, sua conta é criada automaticamente. A entrada é feita somente pelo
            Google.
          </p>
        </div>
      </section>
    </>
  );
}

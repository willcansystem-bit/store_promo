import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { User } from "@supabase/supabase-js";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GoogleMark } from "@/components/ui/GoogleMark";
import { demo, googleLoginEnabled, storepromoClient } from "@/lib/storepromo";

type AccessPath = "/conta" | "/vender" | "/admin";
type SessionState =
  { status: "loading" | "error" } | { status: "ready"; user: User | null; loginFailed: boolean };

const callbackError =
  "A entrada com Google foi cancelada ou não pôde ser concluída. Tente novamente.";

const demoSessionKey = "storepromo:demo-signed-out";
let demoSignedOut = false;
const demoSessionListeners = new Set<() => void>();

function isDemoSignedOut() {
  try {
    return sessionStorage.getItem(demoSessionKey) === "true";
  } catch {
    return demoSignedOut;
  }
}

export function setDemoSignedOut(signedOut: boolean) {
  demoSignedOut = signedOut;
  try {
    if (signedOut) sessionStorage.setItem(demoSessionKey, "true");
    else sessionStorage.removeItem(demoSessionKey);
  } catch {
    // Keep the current state in memory when browser storage is unavailable.
  }
  demoSessionListeners.forEach((listener) => listener());
}

function subscribeToDemoSession(listener: () => void) {
  demoSessionListeners.add(listener);
  return () => { demoSessionListeners.delete(listener); };
}

export function useDemoSignedOut() {
  return useSyncExternalStore(subscribeToDemoSession, isDemoSignedOut, () => false);
}

export function useMarketSession({ enabled = true, handleCallback = true } = {}) {
  const [state, setState] = useState<SessionState>({ status: "loading" });
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    try {
      const auth = storepromoClient().auth;
      const callback = new URL(window.location.href);
      const fragment = new URLSearchParams(callback.hash.slice(1));
      const hasCallback =
        callback.searchParams.has("code") ||
        callback.searchParams.has("error") ||
        fragment.has("error");
      void auth
        .initialize()
        .then(({ error }) => {
          if (!active) return;
          const { data } = auth.onAuthStateChange((event, session) => {
            if (!active) return;
            const loginFailed =
              event === "INITIAL_SESSION" && !session && (hasCallback || Boolean(error));
            if (handleCallback && loginFailed && hasCallback) {
              const cleaned = new URL(window.location.href);
              for (const key of ["code", "error", "error_code", "error_description"]) {
                cleaned.searchParams.delete(key);
              }
              if (fragment.has("error")) cleaned.hash = "";
              window.history.replaceState(window.history.state, "", cleaned);
            }
            setState({ status: "ready", user: session?.user ?? null, loginFailed });
          });
          unsubscribe = () => data.subscription.unsubscribe();
        })
        .catch(() => {
          if (active) setState({ status: "error" });
        });
    } catch {
      setState({ status: "error" });
    }
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [enabled, handleCallback]);
  return state;
}

export function GoogleAccess({
  path,
  description,
  loginFailed = false,
}: {
  path: AccessPath;
  description?: string;
  loginFailed?: boolean;
}) {
  const launching = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  async function signIn() {
    if (launching.current || demo) return;
    launching.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (!(await googleLoginEnabled())) {
        setMessage("O login com Google ainda está desativado no Supabase do StorePromo.");
      } else {
        const { data, error } = await storepromoClient().auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: new URL(path, window.location.origin).href,
            queryParams: { prompt: "select_account" },
          },
        });
        if (error || !data.url) throw new Error("OAuth indisponível.");
        return;
      }
    } catch {
      setMessage("Não foi possível iniciar a entrada com Google. Tente novamente.");
    }
    launching.current = false;
    setBusy(false);
  }

  const notice = message ?? (loginFailed ? callbackError : "");
  return (
    <div className="sp-form">
      {description && <p>{description}</p>}
      <Button
        type="button"
        variant="outline"
        disabled={busy || demo}
        aria-busy={busy}
        onClick={() => void signIn()}
        className="h-12 w-fit rounded-full bg-white px-5 text-base font-semibold text-slate-900 hover:bg-slate-100 hover:text-slate-900"
      >
        {busy ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <GoogleMark />}
        Entrar com Google
      </Button>
      {notice && <p role="alert">{notice}</p>}
    </div>
  );
}

export function SignOutButton() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function signOut() {
    setBusy(true);
    setFailed(false);
    try {
      const { error } = await storepromoClient().auth.signOut({ scope: "local" });
      if (error) throw error;
      window.location.replace("/");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button className="sp-outline" type="button" onClick={() => void signOut()} disabled={busy}>
        Sair
      </button>
      {failed && <p role="alert">Não foi possível sair. Tente novamente.</p>}
    </div>
  );
}

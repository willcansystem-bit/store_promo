import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { User } from "@supabase/supabase-js";
import { LoaderCircle, X } from "lucide-react";
import type { RememberedAccount } from "@/lib/storepromo-remembered-accounts";
import { Button } from "@/components/ui/button";
import { GoogleMark } from "@/components/ui/GoogleMark";
import { demo, googleLoginEnabled, storepromoClient } from "@/lib/storepromo";
import { isNativeStorePromo, openNativeGoogle } from "@/lib/storepromo-mobile";

type AccessPath = "/conta" | "/vender" | "/admin";
type SessionState =
  { status: "loading" | "error" } | { status: "ready"; user: User | null; loginFailed: boolean; emailCallback?: boolean };

const callbackError =
  "A entrada com Google foi cancelada ou não pôde ser concluída. Tente novamente.";

const googlePopupPathKey = "storepromo:google-popup-path";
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

function isGooglePopup() {
  try {
    return window.sessionStorage.getItem(googlePopupPathKey) === window.location.pathname;
  } catch {
    return false;
  }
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
            setState({
              status: "ready",
              user: session?.user ?? null,
              loginFailed,
              emailCallback: callback.searchParams.get("email") === "confirmar",
            });
            if (session && isGooglePopup()) window.close();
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

function openGooglePopup(trigger: HTMLElement) {
  const { innerWidth, innerHeight, outerHeight, screenX, screenY, screen } = window;
  const dialog = trigger.closest(".sp-login-dialog")?.getBoundingClientRect();
  if (dialog?.width && dialog.height) {
    const width = Math.round(dialog.width);
    const height = Math.round(dialog.height);
    const left = Math.round(screenX + dialog.left);
    const top = Math.round(screenY + Math.max(0, outerHeight - innerHeight) + dialog.top);
    const popup = window.open("about:blank", "_blank", `popup,width=${width},height=${height},left=${left},top=${top}`);
    // Count the browser's title and address bars toward the outer window size.
    popup?.resizeTo(width, height);
    return popup;
  }

  // Compact previews cannot contain a separate browser window reliably.
  if (innerWidth <= 480 || /\b(?:Electron|VSCode)\//i.test(navigator.userAgent)) return null;

  const market = document.querySelector(".sp-market")?.getBoundingClientRect();
  const availableWidth = market?.width || innerWidth;
  const width = Math.max(100, Math.min(520, availableWidth - 24, screen.availWidth - 24));
  const height = Math.max(100, Math.min(640, innerHeight - 72, screen.availHeight - 72));
  const left = Math.round(screenX + (market?.left ?? 0) + (availableWidth - width) / 2);
  const top = Math.round(screenY + Math.max(0, outerHeight - innerHeight) + (innerHeight - height - 48) / 2);
  return window.open("about:blank", "_blank", `popup,width=${width},height=${height},left=${left},top=${top}`);
}

export function GoogleAccess({
  path,
  description,
  loginFailed = false,
  emailCallback = false,
  remembered,
}: {
  path: AccessPath;
  description?: string;
  loginFailed?: boolean;
  emailCallback?: boolean;
  remembered?: { accounts: RememberedAccount[]; remove: (account: RememberedAccount) => void };
}) {
  const launching = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [needsBrowser, setNeedsBrowser] = useState(false);
  const closeCheck = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearInterval(closeCheck.current), []);

  function resetLaunch() {
    launching.current = false;
    setBusy(false);
  }

  async function signIn(trigger: HTMLElement, email?: string) {
    if (launching.current || demo) return;
    launching.current = true;
    setBusy(true);
    setMessage("");
    setNeedsBrowser(false);
    let popup: Window | null = null;
    const native = isNativeStorePromo();
    const queryParams: Record<string, string> = email ? { login_hint: email } : { prompt: "select_account" };
    try {
      if (!native && !isGooglePopup()) {
        popup = openGooglePopup(trigger);
        if (popup) {
          // Keep the callback marker in the popup's own session storage.
          popup.sessionStorage.setItem(googlePopupPathKey, path);
          popup.opener = null;
          popup.document.title = "Entrar com Google";
          popup.document.body.textContent = "Abrindo o login do Google…";
        }
      }
      if (!native && !popup && window.top !== window) {
        setNeedsBrowser(true);
        resetLaunch();
        return;
      }
      if (!(await googleLoginEnabled())) {
        setMessage("O login com Google ainda está desativado no Supabase do StorePromo.");
      } else if (native) {
        await openNativeGoogle(path, queryParams, resetLaunch);
        return;
      } else {
        const { data, error } = await storepromoClient().auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: new URL(path, window.location.origin).href,
            queryParams,
            ...(popup ? { skipBrowserRedirect: true } : {}),
          },
        });
        if (error || !data.url) throw new Error("OAuth indisponível.");
        if (popup) {
          if (popup.closed) throw new Error("Janela de login fechada.");
          popup.location.replace(data.url);
          const loginWindow = popup;
          closeCheck.current = window.setInterval(() => {
            if (!loginWindow.closed) return;
            window.clearInterval(closeCheck.current);
            resetLaunch();
          }, 500);
        }
        return;
      }
    } catch {
      setMessage("Não foi possível iniciar a entrada com Google. Tente novamente.");
    }
    popup?.close();
    resetLaunch();
  }

  const notice = message ?? (loginFailed
    ? emailCallback
      ? "Não foi possível confirmar o e-mail. Abra o link no mesmo navegador ou aparelho em que fez o cadastro."
      : callbackError
    : "");
  return (
    <div className="sp-form">
      {description && <p>{description}</p>}
      {remembered && (
        <ul className="grid gap-2">
          {remembered.accounts.map((account) => (
            <li key={account.email} className="flex items-center gap-1 rounded-xl border border-border">
              <button type="button" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-2 py-1 text-start" disabled={busy}
                onClick={(event) => void signIn(event.currentTarget, account.email)}>
                <span className="shrink-0" aria-hidden="true"><GoogleMark /></span>
                <span className="grid [overflow-wrap:anywhere]">
                  {account.name && <strong>{account.name}</strong>}
                  <span>{account.email}</span>
                </span>
              </button>
              <button type="button" className="grid size-11 shrink-0 place-items-center" disabled={busy}
                aria-label={`Esquecer ${account.email}`}
                onClick={() => remembered.remove(account)}>
                <X size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        variant="outline"
        disabled={busy || demo}
        aria-busy={busy}
        onClick={(event) => void signIn(event.currentTarget)}
        className="h-12 w-fit rounded-full bg-white px-5 text-base font-semibold text-slate-900 hover:bg-slate-100 hover:text-slate-900"
      >
        {busy ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <GoogleMark />}
        {remembered ? "Usar outra conta" : "Entrar com Google"}
      </Button>
      {needsBrowser && (
        <p role="status">
          Abra o StorePromo no navegador para entrar com Google.{" "}
          <a className="underline" href={path} target="_blank" rel="noopener noreferrer">
            Abrir StorePromo
          </a>
        </p>
      )}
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

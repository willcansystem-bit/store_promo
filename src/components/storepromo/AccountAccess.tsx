import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { storepromoClient } from "@/lib/storepromo";

type AccessPath = "/conta" | "/vender" | "/admin";
type SessionState = { status: "loading" | "error" } | { status: "ready"; user: User | null };

export function useMarketSession() {
  const [state, setState] = useState<SessionState>({ status: "loading" });
  useEffect(() => {
    try {
      const { data } = storepromoClient().auth.onAuthStateChange((_event, session) => {
        setState({ status: "ready", user: session?.user ?? null });
      });
      return () => data.subscription.unsubscribe();
    } catch {
      setState({ status: "error" });
      return undefined;
    }
  }, []);
  return state;
}

export function EmailAccess({ path, description }: { path: AccessPath; description: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await storepromoClient().auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: new URL(path, window.location.origin).href,
          shouldCreateUser: path !== "/admin",
        },
      });
      if (error && !(path === "/admin" && error.code === "otp_disabled")) throw error;
      setMessage(
        path === "/admin"
          ? "Se o e-mail estiver cadastrado, você receberá um link de acesso."
          : "Enviamos um link de acesso. Abra-o neste navegador.",
      );
    } catch {
      setMessage("Não foi possível enviar o link. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="sp-form" onSubmit={signIn}>
      <p>{description}</p>
      <label>
        E-mail
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <button className="sp-button" disabled={busy}>
        Enviar link de acesso
      </button>
      {message && <p role="status">{message}</p>}
    </form>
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

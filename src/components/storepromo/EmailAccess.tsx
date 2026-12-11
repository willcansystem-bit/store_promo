import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { storepromoClient } from "@/lib/storepromo";
import { emailConfirmationPath, emailRecoveryPath } from "@/lib/storepromo-email";
import { emailCallbackUrl } from "@/lib/storepromo-mobile";

const passwordLength = 8;
type Mode = "login" | "register" | "request";
type Message = { text: string; error?: boolean };

export function EmailAccess() {
  const [mode, setMode] = useState<Mode | null>(null);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<Message>();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  function choose(next: Mode) {
    setMode(next);
    setMessage(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !mode) return;

    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const identifier = email.trim();
    const password = String(form.get("password") ?? "");
    submitting.current = true;
    setBusy(true);
    setMessage(undefined);
    try {
      const auth = storepromoClient().auth;
      if (mode === "request") {
        const { error } = await auth.resetPasswordForEmail(identifier, {
          redirectTo: emailCallbackUrl(emailRecoveryPath),
        });
        if (error) throw error;
        setMessage({
          text: "Se o e-mail estiver cadastrado, você receberá um link. Abra-o no mesmo navegador ou aparelho em que fez o pedido.",
        });
      } else if (mode === "register") {
        const { data, error } = await auth.signUp({
          email: identifier,
          password,
          options: { emailRedirectTo: emailCallbackUrl(emailConfirmationPath) },
        });
        if (error) throw error;
        if (!data.session) {
          formElement.reset();
          setMessage({
            text: "Confira seu e-mail para ativar a conta. Abra o link no mesmo navegador ou aparelho em que fez o cadastro.",
          });
        }
      } else {
        const { error } = await auth.signInWithPassword({ email: identifier, password });
        if (error) throw error;
      }
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
      let text = "Não foi possível concluir. Tente novamente.";
      if (code === "invalid_credentials") text = "E-mail ou senha incorretos.";
      if (code === "email_not_confirmed") text = "Confirme seu e-mail antes de entrar.";
      if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit") {
        text = "Aguarde alguns instantes antes de tentar novamente.";
      }
      if (code === "weak_password") text = "Escolha uma senha mais forte e tente novamente.";
      setMessage({ text, error: true });
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (!mode) {
    return (
      <Button type="button" variant="outline" className="w-full" onClick={() => choose("login")}>
        Entrar com e-mail
      </Button>
    );
  }

  return (
    <form className="sp-form" onSubmit={(event) => void submit(event)} aria-busy={busy}>
      <label>
        E-mail
        <input
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.currentTarget.value)}
          disabled={busy}
        />
      </label>
      {mode !== "request" && (
        <label>
          Senha
          <input
            key={mode}
            type="password"
            name="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            minLength={mode === "register" ? passwordLength : undefined}
            required
            disabled={busy}
          />
        </label>
      )}
      {mode === "register" && <p>Use pelo menos {passwordLength} caracteres.</p>}
      <Button type="submit" disabled={busy}>
        {mode === "login"
          ? "Entrar"
          : mode === "register"
            ? "Criar conta"
            : "Enviar link de recuperação"}
      </Button>
      {message && <p role={message.error ? "alert" : "status"}>{message.text}</p>}
      <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
        {mode === "login" ? (
          <>
            <button
              type="button"
              className="min-h-11 underline"
              disabled={busy}
              onClick={() => choose("register")}
            >
              Cadastrar
            </button>
            <button
              type="button"
              className="min-h-11 underline"
              disabled={busy}
              onClick={() => choose("request")}
            >
              Esqueci minha senha
            </button>
          </>
        ) : (
          <button
            type="button"
            className="min-h-11 underline"
            disabled={busy}
            onClick={() => choose("login")}
          >
            Voltar ao login
          </button>
        )}
      </div>
    </form>
  );
}

export function RecoverPassword() {
  const verification = useRef<Promise<string | null> | null>(null);
  const [userId, setUserId] = useState<string | null>();
  const [message, setMessage] = useState<Message>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("code");
    const flowId = url.searchParams.get("sb_flow_id");
    verification.current ??= (async () => {
      if (!code) return null;
      try {
        const { data, error } = await storepromoClient().auth.exchangeCodeForSession(
          code,
          flowId ? { flowId } : undefined,
        );
        return !error && data.session && "redirectType" in data && data.redirectType === "recovery"
          ? data.session.user.id
          : null;
      } catch {
        return null;
      } finally {
        if (window.location.href === url.href) {
          window.history.replaceState(window.history.state, "", emailRecoveryPath);
        }
      }
    })();
    let active = true;
    void verification.current.then((id) => {
      if (active) setUserId(id);
    });
    return () => {
      active = false;
    };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || busy) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password !== form.get("confirmation")) {
      setMessage({ text: "As senhas precisam ser iguais.", error: true });
      return;
    }
    setBusy(true);
    setMessage(undefined);
    try {
      const auth = storepromoClient().auth;
      const { data } = await auth.getSession();
      if (data.session?.user.id !== userId) {
        setUserId(null);
        return;
      }
      const { error } = await auth.updateUser({ password });
      if (error?.code === "same_password") {
        setMessage({ text: "Escolha uma senha diferente da anterior.", error: true });
      } else if (error) {
        throw error;
      } else {
        setMessage({ text: "Senha atualizada." });
      }
    } catch {
      setMessage({
        text: "Não foi possível atualizar a senha. Tente outra senha ou solicite um novo link.",
        error: true,
      });
    } finally {
      setBusy(false);
    }
  }

  if (userId === undefined) return <p role="status">Verificando o link…</p>;
  if (!userId || (message && !message.error)) {
    return (
      <>
        <p role={userId ? "status" : "alert"}>
          {userId
            ? message?.text
            : "Link inválido ou expirado. Abra o link no mesmo navegador ou aparelho em que fez o pedido, ou solicite outro."}
        </p>
        <Link to="/conta" className="sp-shop-link" replace>
          Voltar para Minha conta
        </Link>
      </>
    );
  }

  return (
    <form className="sp-form" onSubmit={(event) => void save(event)} aria-busy={busy}>
      <h2>Defina sua nova senha</h2>
      <label>
        Nova senha
        <input
          type="password"
          name="password"
          autoComplete="new-password"
          minLength={passwordLength}
          required
          disabled={busy}
        />
      </label>
      <label>
        Confirme a senha
        <input
          type="password"
          name="confirmation"
          autoComplete="new-password"
          minLength={passwordLength}
          required
          disabled={busy}
        />
      </label>
      <Button type="submit" disabled={busy}>
        Salvar nova senha
      </Button>
      {message && <p role="alert">{message.text}</p>}
    </form>
  );
}

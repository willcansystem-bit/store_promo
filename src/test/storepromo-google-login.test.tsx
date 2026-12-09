import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@supabase/supabase-js";
import { MarketAccessGate } from "@/components/storepromo/MarketAccessGate";
import { AdminPanel } from "@/components/storepromo/AdminPanel";
import { BuyerAccount } from "@/components/storepromo/BuyerAccount";
import { Seller } from "@/components/storepromo/Seller";

const auth = vi.hoisted(() => ({
  initialize: vi.fn(),
  initialUser: vi.fn<() => User | null>(),
  sessionLoaded: vi.fn(),
  navigate: vi.fn(),
  providerEnabled: vi.fn(),
  signInWithOAuth: vi.fn(),
}));

vi.mock("@/lib/storepromo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/storepromo")>()),
  demo: false,
  googleLoginEnabled: auth.providerEnabled,
  storepromoClient: () => ({
    auth: {
      initialize: auth.initialize,
      signInWithOAuth: auth.signInWithOAuth,
      onAuthStateChange: (callback: (event: "INITIAL_SESSION", session: { user: User } | null) => void) => {
        const event = setTimeout(() => {
          const user = auth.initialUser();
          callback("INITIAL_SESSION", user ? { user } : null);
          auth.sessionLoaded();
        }, 0);
        return { data: { subscription: { unsubscribe: () => clearTimeout(event) } } };
      },
    },
  }),
}));

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useNavigate: () => auth.navigate,
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

beforeEach(() => {
  vi.resetAllMocks();
  auth.initialize.mockResolvedValue({ error: null });
  auth.initialUser.mockReturnValue(null);
  auth.providerEnabled.mockResolvedValue(true);
  auth.signInWithOAuth.mockResolvedValue({
    data: { url: "https://example.test/oauth" },
    error: null,
  });
});

afterEach(() => {
  cleanup();
  window.history.replaceState(window.history.state, "", "/");
});

describe("Acesso às telas do StorePromo", () => {
  it("permite a navegação pública e abre o pop-up apenas para ações do visitante que exigem login", async () => {
    const interact = vi.fn();
    const browse = vi.fn();
    render(
      <MarketAccessGate pathname="/promo">
        <button onClick={browse}>Ver ofertas</button>
        <button data-storepromo-auth="" onClick={interact}>Curtir</button>
      </MarketAccessGate>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Ver ofertas" }));
    expect(browse).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Curtir" }));
    expect(await screen.findByRole("dialog", { name: "Entre no StorePromo" })).toBeVisible();
    expect(interact).not.toHaveBeenCalled();
    expect(auth.navigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Continuar navegando" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("permite a interação quando existe uma sessão", async () => {
    auth.initialUser.mockReturnValue({
      id: "buyer", app_metadata: {}, user_metadata: {}, aud: "authenticated", created_at: "",
    });
    const interact = vi.fn();
    render(<MarketAccessGate pathname="/lojas"><button data-storepromo-auth="" onClick={interact}>Ver produto</button></MarketAccessGate>);

    await waitFor(() => expect(auth.sessionLoaded).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Ver produto" }));
    expect(interact).toHaveBeenCalledOnce();
    expect(auth.navigate).not.toHaveBeenCalled();
  });
});

describe("Entrada Google no StorePromo", () => {
  it.each([
    { Screen: BuyerAccount, path: "/conta" },
    { Screen: Seller, path: "/vender" },
    { Screen: AdminPanel, path: "/admin" },
  ])("solicita autenticação com Google e devolve o usuário a $path", async ({ Screen, path }) => {
    render(<Screen />);
    fireEvent.click(await screen.findByRole("button", { name: "Entrar com Google" }));
    await waitFor(() =>
      expect(auth.signInWithOAuth).toHaveBeenCalledWith({
        provider: "google",
        options: {
          redirectTo: new URL(path, window.location.origin).href,
          queryParams: { prompt: "select_account" },
        },
      }),
    );
  });

  it("explica quando o provedor ainda está desabilitado sem abrir um redirect inválido", async () => {
    auth.providerEnabled.mockResolvedValue(false);
    render(<BuyerAccount />);
    fireEvent.click(await screen.findByRole("button", { name: "Entrar com Google" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("ainda está desativado");
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
  });

  it("mostra a falha de retorno e permite tentar novamente", async () => {
    window.history.replaceState(
      window.history.state,
      "",
      "/admin?error=access_denied&error_description=cancelled",
    );
    auth.initialize.mockResolvedValue({ error: { code: "access_denied" } });
    render(<AdminPanel />);
    expect(await screen.findByRole("alert")).toHaveTextContent("não pôde ser concluída");
    expect(screen.getByRole("button", { name: "Entrar com Google" })).toBeEnabled();
    expect(window.location.search).toBe("");
  });
});

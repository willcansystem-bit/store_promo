import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@supabase/supabase-js";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FavoriteProducts, StoreDirectory } from "@/components/storepromo/Marketplace";
import { RememberGoogleAccount } from "@/components/storepromo/RememberedGoogleAccounts";
import { readRememberedAccounts, updateRememberedAccounts } from "@/lib/storepromo-remembered-accounts";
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
  readCatalog: async () => ({ stores: [], products: [] }),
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
  vi.spyOn(window, "open").mockReturnValue(null);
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
  vi.restoreAllMocks();
  window.localStorage.clear();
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

  it("abre o Google em uma janela separada sem redirecionar o StorePromo", async () => {
    const popup = {
      closed: false,
      document: { title: "", body: { textContent: "" } },
      sessionStorage: { setItem: vi.fn() },
      location: { replace: vi.fn() },
      close: vi.fn(),
      opener: window,
    };
    vi.mocked(window.open).mockReturnValue(popup as unknown as Window);
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(900);
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(640);
    vi.spyOn(window, "outerHeight", "get").mockReturnValue(700);
    vi.spyOn(window, "screenX", "get").mockReturnValue(100);
    vi.spyOn(window, "screenY", "get").mockReturnValue(40);
    vi.spyOn(window.screen, "availWidth", "get").mockReturnValue(1920);
    vi.spyOn(window.screen, "availHeight", "get").mockReturnValue(1080);
    render(<BuyerAccount />);
    const market = document.querySelector(".sp-market")!;
    vi.spyOn(market, "getBoundingClientRect").mockReturnValue(DOMRect.fromRect({ x: 235, width: 430 }));

    fireEvent.click(await screen.findByRole("button", { name: "Entrar com Google" }));

    expect(window.open).toHaveBeenCalledWith(
      "about:blank",
      "_blank",
      "popup,width=406,height=568,left=347,top=112",
    );
    expect(popup.sessionStorage.setItem).toHaveBeenCalledWith("storepromo:google-popup-path", "/conta");
    expect(popup.opener).toBeNull();
    await waitFor(() => expect(popup.location.replace).toHaveBeenCalledWith("https://example.test/oauth"));
    expect(auth.signInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({
      options: expect.objectContaining({ skipBrowserRedirect: true }),
    }));
    popup.closed = true;
    await waitFor(() => expect(screen.getByRole("button", { name: "Entrar com Google" })).toBeEnabled());
  });

  it("usa a largura e a altura do diálogo para abrir a janela do Google", async () => {
    const popup = {
      closed: false,
      document: { title: "", body: { textContent: "" } },
      sessionStorage: { setItem: vi.fn() },
      location: { replace: vi.fn() },
      close: vi.fn(),
      resizeTo: vi.fn(),
    };
    vi.mocked(window.open).mockReturnValue(popup as unknown as Window);
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(344);
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(640);
    vi.spyOn(window, "outerHeight", "get").mockReturnValue(700);
    vi.spyOn(window, "screenX", "get").mockReturnValue(100);
    vi.spyOn(window, "screenY", "get").mockReturnValue(40);
    render(
      <MarketAccessGate pathname="/lojas">
        <button data-storepromo-auth="">Conta</button>
      </MarketAccessGate>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Conta" }));

    const dialog = await screen.findByRole("dialog", { name: "Entre no StorePromo" });
    vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue(DOMRect.fromRect({
      x: 16, y: 185, width: 312, height: 270,
    }));
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Google" }));

    expect(window.open).toHaveBeenCalledWith(
      "about:blank", "_blank", "popup,width=312,height=270,left=116,top=285",
    );
    expect(popup.resizeTo).toHaveBeenCalledWith(312, 270);
    await waitFor(() => expect(popup.location.replace).toHaveBeenCalledWith("https://example.test/oauth"));
  });

  it("continua na mesma aba em uma área compacta sem diálogo", async () => {
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(390);
    render(<BuyerAccount />);
    fireEvent.click(await screen.findByRole("button", { name: "Entrar com Google" }));

    await waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: new URL("/conta", window.location.origin).href,
        queryParams: { prompt: "select_account" },
      },
    }));
    expect(window.open).not.toHaveBeenCalled();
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

describe("Contas Google lembradas", () => {
  const account = { email: "compradora@example.test", name: "Conta de teste" };
  const user: User = {
    id: "buyer", aud: "authenticated", created_at: "",
    email: account.email,
    app_metadata: { provider: "google" },
    user_metadata: { full_name: account.name },
  };

  it("salva a conta somente após a pessoa optar por lembrar e permite desfazer", () => {
    render(<RememberGoogleAccount user={user} />);
    const toggle = screen.getByRole("checkbox", { name: "lembrar essa conta" });
    expect(toggle).not.toBeChecked();
    expect(readRememberedAccounts()).toEqual([]);
    fireEvent.click(toggle);
    expect(readRememberedAccounts()).toEqual([account]);
    fireEvent.click(toggle);
    expect(readRememberedAccounts()).toEqual([]);
  });

  it.each([
    { collection: "produtos", page: <FavoriteProducts /> },
    { collection: "lojas", page: <StoreDirectory favoritesOnly /> },
  ])("mostra e esquece a conta em favoritos de $collection", async ({ page }) => {
    updateRememberedAccounts(account, true);
    render(<QueryClientProvider client={new QueryClient()}>{page}</QueryClientProvider>);
    expect((await screen.findByText(account.name)).closest("button")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: `Esquecer ${account.email}` }));
    expect(screen.queryByRole("region", { name: "Contas lembradas" })).not.toBeInTheDocument();
    expect(readRememberedAccounts()).toEqual([]);
  });

  it("envia a conta escolhida como sugestão e mantém a autenticação do Google", async () => {
    updateRememberedAccounts(account, true);
    render(<QueryClientProvider client={new QueryClient()}><FavoriteProducts /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole("button", { name: /Conta de teste/ }));
    await waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: new URL("/conta", window.location.origin).href,
        queryParams: { login_hint: account.email },
      },
    }));
  });
});

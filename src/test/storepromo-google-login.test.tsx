import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminPanel } from "@/components/storepromo/AdminPanel";
import { BuyerAccount } from "@/components/storepromo/BuyerAccount";
import { Seller } from "@/components/storepromo/Seller";

const auth = vi.hoisted(() => ({
  initialize: vi.fn(),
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
      onAuthStateChange: (callback: (event: "INITIAL_SESSION", session: null) => void) => {
        const event = setTimeout(() => callback("INITIAL_SESSION", null), 0);
        return { data: { subscription: { unsubscribe: () => clearTimeout(event) } } };
      },
    },
  }),
}));

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

beforeEach(() => {
  vi.resetAllMocks();
  auth.initialize.mockResolvedValue({ error: null });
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

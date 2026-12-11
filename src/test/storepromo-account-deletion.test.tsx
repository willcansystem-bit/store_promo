import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Route } from "@/routes/excluir-conta";

const privacy = vi.hoisted(() => ({
  user: { id: "test-buyer" },
  session: vi.fn(),
  rpc: vi.fn(),
  read: vi.fn(),
}));

vi.mock("@/components/storepromo/AccountAccess", () => ({
  useMarketSession: privacy.session,
}));

vi.mock("@/lib/storepromo", () => ({
  demo: false,
  storepromoClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: privacy.read }) }),
    }),
    rpc: privacy.rpc,
  }),
}));

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
}));

beforeEach(() => {
  vi.resetAllMocks();
  privacy.session.mockReturnValue({ status: "ready", user: privacy.user });
  privacy.read.mockResolvedValue({ data: null, error: null });
  privacy.rpc.mockResolvedValue({ data: "2026-12-10T17:00:00Z", error: null });
});

afterEach(cleanup);

function renderDeletionPage() {
  const DeletionPage = Route.options.component!;
  return render(<QueryClientProvider client={new QueryClient()}><DeletionPage /></QueryClientProvider>);
}

it("só envia a solicitação após confirmação e exibe o registro", async () => {
  renderDeletionPage();
  fireEvent.click(await screen.findByRole("button", { name: "Solicitar exclusão" }));
  expect(privacy.rpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(privacy.rpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Solicitar exclusão" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar solicitação" }));
  expect(await screen.findByRole("status")).toHaveTextContent("aguarda processamento");
  expect(privacy.rpc).toHaveBeenCalledExactlyOnceWith("storepromo_request_account_deletion");
});

it("mostra o caminho de entrada a visitantes sem consultar ou registrar solicitações", () => {
  privacy.session.mockReturnValue({ status: "ready", user: null });
  renderDeletionPage();
  expect(screen.getByRole("link", { name: "Ir para Minha conta" })).toHaveAttribute("href", "/conta");
  expect(privacy.read).not.toHaveBeenCalled();
  expect(privacy.rpc).not.toHaveBeenCalled();
});

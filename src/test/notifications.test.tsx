import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { NotificationPrompt } from "@/components/giro/NotificationAlerts";
import { Route } from "@/routes/notificacoes";

const stub = vi.hoisted(() => ({
  rpc: vi.fn(),
}));

vi.mock("@/lib/community", () => ({ community: stub.rpc }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "leitor" }, loading: false }) }));
vi.mock("@/components/giro/Access", () => ({
  Access: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/giro/AppShell", () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

function renderWithQuery(component: ReactNode) {
  return render(<QueryClientProvider client={new QueryClient()}>{component}</QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  stub.rpc.mockReset();
});

it("registra a recusa e encerra o pedido de consentimento", async () => {
  let enabled: boolean | null = null;
  stub.rpc.mockImplementation(async (name, params) => {
    if (name === "giro_set_notification_preference") {
      enabled = params.p_enabled;
      return enabled;
    }
    return { enabled, unread: 0, latest_at: null, items: [] };
  });
  renderWithQuery(<NotificationPrompt />);
  fireEvent.click(await screen.findByRole("button", { name: "Agora não" }));
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Aceitar alertas" })).not.toBeInTheDocument(),
  );
  expect(stub.rpc).toHaveBeenCalledWith("giro_set_notification_preference", { p_enabled: false });
});

it("mostra novidades sem oferecer contato e permite marcar as notificações como lidas", async () => {
  const time = "2026-12-02T15:30:00Z";
  let unread = true;
  stub.rpc.mockImplementation(async (name) => {
    if (name === "giro_mark_notifications_read") {
      unread = false;
      return null;
    }
    return {
      enabled: true,
      latest_at: time,
      unread: Number(unread),
      items: [
        {
          id: "1",
          kind: "urgent",
          title: "Alerta de trânsito",
          detail: "Cidades",
          slug: "alerta",
          at: time,
          unread,
        },
      ],
    };
  });
  const Page = Route.options.component as ComponentType;
  renderWithQuery(<Page />);
  expect(await screen.findByText("Alerta de trânsito")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /conversa|contato/i })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Marcar todas como lidas" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Marcar todas como lidas" }),
    ).not.toBeInTheDocument(),
  );
  expect(stub.rpc).toHaveBeenCalledWith("giro_mark_notifications_read", { p_through: time });
});

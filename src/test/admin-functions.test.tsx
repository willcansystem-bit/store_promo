import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { AppShell } from "@/components/giro/AppShell";
import { Route as FunctionsRoute } from "@/routes/funcoes";
import { Route as NewPostRoute } from "@/routes/nova-postagem";
import { Route as ContactRoute } from "@/routes/contato";

const stub = vi.hoisted(() => ({
  user: { id: "teste" },
  roles: { admin: true, staff: true },
  navigate: vi.fn(),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: stub.user, loading: false }),
  useMyState: () => ({ data: null }),
}));
vi.mock("@/hooks/useRoles", () => ({
  useRoles: () => ({ data: stub.roles, isPending: false, isError: false }),
}));
vi.mock("@/lib/community", () => ({
  community: vi.fn().mockResolvedValue(0),
}));
vi.mock("@/components/giro/PublishPost", () => ({
  PublishPost: () => <form aria-label="Formulário editorial" />,
}));
vi.mock("@/components/giro/TeamInbox", () => ({
  TeamInbox: () => <form aria-label="Abrir conversa com a equipe" />,
}));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
  Navigate: ({ to }: { to: string }) => <p>Destino: {to}</p>,
  useNavigate: () => stub.navigate,
  useRouterState: () => ({ pathname: "/", href: "/" }),
}));

const FunctionsPage = FunctionsRoute.options.component as ComponentType;
const NewPostPage = NewPostRoute.options.component as ComponentType;
const ContactPage = ContactRoute.options.component as ComponentType;

function renderShell(page: ReactNode) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AppShell>{page}</AppShell>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  stub.roles = { admin: true, staff: true };
});

it("mostra só Início e Funções na barra administrativa e mantém os atalhos no painel", () => {
  renderShell(<FunctionsPage />);
  const navigation = within(screen.getByRole("navigation", { name: "Navegação inferior" }));
  expect(navigation.getAllByRole("link").map((link) => link.textContent)).toEqual([
    "Início",
    "Funções",
  ]);
  expect(screen.getByRole("link", { name: "Nova postagem" })).toHaveAttribute(
    "href",
    "/nova-postagem",
  );
  expect(screen.getByRole("link", { name: "Métricas" })).toHaveAttribute("href", "/metricas");
  expect(screen.getByRole("link", { name: "Caixa de atendimento" })).toHaveAttribute(
    "href",
    "/administracao",
  );
  expect(screen.queryByRole("link", { name: "Fale com o Giro+" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Menu" })).not.toBeInTheDocument();
});

it("mantém a navegação existente e protege as páginas novas de quem não é admin", () => {
  stub.roles = { admin: false, staff: true };
  renderShell(
    <>
      <FunctionsPage />
      <NewPostPage />
    </>,
  );
  const navigation = within(screen.getByRole("navigation", { name: "Navegação inferior" }));
  expect(navigation.getAllByRole("link").map((link) => link.textContent)).toEqual([
    "Início",
    "Canais",
    "Salvos",
    "Perfil",
  ]);
  expect(screen.queryByRole("link", { name: "Nova postagem" })).not.toBeInTheDocument();
  expect(screen.queryByRole("form", { name: "Formulário editorial" })).not.toBeInTheDocument();
  expect(screen.getAllByRole("alert")).toHaveLength(2);
});

it("abre o formulário editorial na página Nova postagem para o administrador", () => {
  renderShell(<NewPostPage />);
  expect(screen.getByRole("form", { name: "Formulário editorial" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Voltar para Funções" })).toHaveAttribute(
    "href",
    "/funcoes",
  );
});

it("redireciona o administrador à caixa e deixa o leitor abrir a conversa", () => {
  const { unmount } = renderShell(<ContactPage />);
  expect(screen.getByText("Destino: /administracao")).toBeInTheDocument();
  expect(
    screen.queryByRole("form", { name: "Abrir conversa com a equipe" }),
  ).not.toBeInTheDocument();
  unmount();
  stub.roles = { admin: false, staff: false };
  renderShell(<ContactPage />);
  expect(screen.getByRole("form", { name: "Abrir conversa com a equipe" })).toBeInTheDocument();
});

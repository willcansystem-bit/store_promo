import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { AdminPanel } from "@/components/storepromo/AdminPanel";
import { BuyerAccount } from "@/components/storepromo/BuyerAccount";
import { Seller } from "@/components/storepromo/Seller";
import { Marketplace, StoreDirectory } from "@/components/storepromo/Marketplace";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({
    to,
    params,
    children,
    className,
  }: {
    to: string;
    params?: { slug?: string };
    children: React.ReactNode;
    className?: string;
  }) => (
    <a className={className} href={to.replace("$slug", params?.slug ?? "")}>
      {children}
    </a>
  ),
}));

function openMarketplace(storeSlug?: string) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      {storeSlug ? <Marketplace storeSlug={storeSlug} /> : <Marketplace />}
    </QueryClientProvider>,
  );
}

describe("Vitrine do StorePromo", () => {
  it("combina busca sem acentos com a modalidade e oferece o link da loja", () => {
    openMarketplace();
    expect(screen.getAllByRole("article")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Entrega" }));
    expect(screen.getAllByRole("article")).toHaveLength(2);
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "cafe" } });
    const card = screen.getByRole("article");
    expect(within(card).getByText("Café Especial 250 g")).toBeVisible();
    expect(within(card).getByRole("link", { name: "Café da Esquina" })).toHaveAttribute(
      "href",
      "/lojas/cafe-da-esquina",
    );
    fireEvent.change(search, { target: { value: "ceramica" } });
    expect(screen.getByRole("status")).toHaveTextContent("Nenhum produto corresponde aos filtros");
  });

  it("mostra somente os produtos da loja selecionada", () => {
    openMarketplace("casa-de-barro");
    expect(screen.getByRole("heading", { name: "Casa de Barro" })).toBeVisible();
    expect(screen.getByRole("article")).toHaveTextContent("Duo de Xícaras em Cerâmica");
    expect(screen.queryByText("Café Especial 250 g")).toBeNull();
  });
});

it("oferece navegação de app e lista lojas encontradas pelo bairro", () => {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <StoreDirectory />
    </QueryClientProvider>,
  );
  const dock = within(screen.getByRole("navigation", { name: "Navegação inferior" }));
  expect(dock.getByRole("link", { name: "Início" })).toHaveAttribute("href", "/");
  expect(dock.getByRole("link", { name: "Lojas" })).toHaveAttribute("href", "/lojas");
  expect(dock.getByRole("link", { name: "Conta" })).toHaveAttribute("href", "/conta");
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "vila nova" } });
  const card = screen.getByRole("article");
  expect(within(card).getByRole("link", { name: "Casa de Barro" })).toHaveAttribute(
    "href",
    "/lojas/casa-de-barro",
  );
});

it("apresenta navegações distintas para comprador, loja e administração", () => {
  const page = render(<BuyerAccount />);
  expect(screen.getByRole("heading", { name: "Minha conta" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Abrir área do lojista" })).toHaveAttribute(
    "href",
    "/vender",
  );
  expect(screen.queryByRole("link", { name: "Administração" })).not.toBeInTheDocument();
  page.rerender(<Seller />);
  expect(screen.getByRole("navigation")).toHaveTextContent("Minha loja");
  expect(screen.queryByRole("link", { name: "Conta" })).not.toBeInTheDocument();
  page.rerender(<AdminPanel />);
  expect(screen.getByRole("link", { name: "Administração" })).toHaveAttribute("href", "/admin");
  expect(screen.getByText(/Área restrita/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Aprovar" })).not.toBeInTheDocument();
});

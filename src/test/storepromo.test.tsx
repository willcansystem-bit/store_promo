import { resetDemoStores } from "@/lib/storepromo-demo";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminPanel } from "@/components/storepromo/AdminPanel";
import { BuyerAccount } from "@/components/storepromo/BuyerAccount";
import { StoreLocationFields } from "@/components/storepromo/StoreLocationFields";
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

beforeEach(() => resetDemoStores());

function openMarketplace(storeSlug?: string) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      {storeSlug ? <Marketplace storeSlug={storeSlug} /> : <Marketplace />}
    </QueryClientProvider>,
  );
}

describe("Vitrine do StorePromo", () => {
  it("alterna o tema da vitrine de forma independente da preferência editorial", () => {
    const root = document.documentElement;
    const initialTheme = root.getAttribute("data-storepromo-theme");
    const initialClass = root.className;
    const editorialTheme = localStorage.getItem("giro:theme");
    const marketTheme = localStorage.getItem("storepromo:theme");
    root.removeAttribute("data-storepromo-theme");
    try {
      openMarketplace();
      const theme = screen.getByRole("button", { name: "Alternar tema" });
      fireEvent.click(theme);
      expect(root).toHaveAttribute("data-storepromo-theme", "dark");
      expect(localStorage.getItem("storepromo:theme")).toBe("dark");
      fireEvent.click(theme);
      expect(root).toHaveAttribute("data-storepromo-theme", "light");
      expect(localStorage.getItem("storepromo:theme")).toBe("light");
      expect(root.className).toBe(initialClass);
      expect(localStorage.getItem("giro:theme")).toBe(editorialTheme);
    } finally {
      if (initialTheme === null) root.removeAttribute("data-storepromo-theme");
      else root.setAttribute("data-storepromo-theme", initialTheme);
      if (marketTheme === null) localStorage.removeItem("storepromo:theme");
      else localStorage.setItem("storepromo:theme", marketTheme);
    }
  });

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

  it("combina categorias com ofertas e separa produtos esgotados", () => {
    openMarketplace();
    const allOffers = screen.getByRole("button", { name: "Só ofertas" });
    const section = screen.getByRole("region", { name: "Produtos esgotados" });
    const soldOut = within(section).getByRole("article");
    expect(soldOut).toHaveTextContent("Arranjo da Estação");
    expect(soldOut).toHaveTextContent("Sem estoque");
    expect(soldOut).not.toHaveTextContent(/desconto/i);
    expect(soldOut).not.toHaveAttribute("data-offer");
    expect(screen.getByRole("link", { name: "Casa de Barro" }).closest("article")).not.toHaveAttribute(
      "data-offer",
    );
    expect(screen.getByText("17% de desconto").closest("article")).toHaveAttribute("data-offer", "true");

    fireEvent.click(screen.getByRole("button", { name: "Casa e presentes" }));
    expect(screen.getAllByRole("article")).toHaveLength(2);
    fireEvent.click(allOffers);
    expect(screen.getByRole("status")).toHaveTextContent("Nenhum produto corresponde aos filtros.");
    fireEvent.click(screen.getByRole("button", { name: "Gastronomia" }));
    const offer = screen.getByRole("article");
    expect(offer).toHaveTextContent(/R\$\s*39,90/);
    expect(offer).toHaveTextContent(/R\$\s*32,90/);
  });

  it("encontra o produto pela variante e mostra a disponibilidade de cada opção", () => {
    openMarketplace("cafe-da-esquina");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "moido" } });
    const card = screen.getByRole("article");
    expect(card).toHaveTextContent("Café Especial 250 g");
    const details = within(card).getByText("Ver opções").closest("details");
    expect(details).not.toBeNull();
    details!.open = true;
    expect(within(card).getByText("Em grãos · Disponível")).toBeVisible();
    expect(within(card).getByText("Moído · Esgotada")).toBeVisible();
    expect(card).not.toHaveTextContent("Sem estoque");
  });

  it("anuncia os pontos no perfil da loja participante", () => {
    openMarketplace("cafe-da-esquina");
    const loyalty = screen.getByRole("region", { name: "Clube de Fidelidade" });
    expect(loyalty).toHaveTextContent("Ganhe 5%");
    expect(within(loyalty).getByRole("link", { name: "Consultar meus pontos" })).toHaveAttribute(
      "href",
      "/conta",
    );
  });

  it("mostra o endereço, os horários e a rota no perfil público", () => {
    openMarketplace("cafe-da-esquina");
    expect(screen.getByText("Centro · Petrópolis/RJ")).toBeVisible();
    expect(screen.getByText("Rua do Comércio, 120 · Loja 2 · CEP 25620-001")).toBeVisible();
    expect(screen.getByText("Seg. a sáb., das 9h às 18h")).toBeVisible();
    const route = new URL(
      (screen.getByRole("link", { name: "Como chegar" }) as HTMLAnchorElement).href,
    );
    expect(route.searchParams.get("destination")).toContain("Petrópolis/RJ");
    expect(route.searchParams.get("destination")).toContain("25620-001");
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
  expect(within(card).getByText("Vila Nova · Teresópolis/RJ")).toBeVisible();
  expect(within(card).getByRole("link", { name: "Casa de Barro" })).toHaveAttribute(
    "href",
    "/lojas/casa-de-barro",
  );
});

it("inclui o endereço no cadastro somente com publicação ativa", () => {
  render(<StoreLocationFields store={null} available />);
  const postalCode = screen.getByLabelText("CEP");
  expect(postalCode).not.toBeVisible();
  expect(postalCode).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: "Exibir endereço comercial completo" }));
  expect(postalCode).toBeVisible();
  expect(postalCode).toBeRequired();
  expect(screen.getByRole("combobox", { name: "Estado (UF)" })).toBeRequired();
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
  expect(screen.getByText("Ambiente de demonstração.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Aprovar" })).not.toBeInTheDocument();
});

it("mostra cinco lojas no painel e permite testar perfil, comissão e aprovação", async () => {
  const client = new QueryClient();
  const page = render(
    <QueryClientProvider client={client}>
      <AdminPanel />
    </QueryClientProvider>,
  );
  const list = within(screen.getByRole("region", { name: "Lojas fictícias" }));
  expect(list.getAllByRole("listitem")).toHaveLength(5);
  fireEvent.click(list.getByRole("button", { name: "Configurar Casa de Barro" }));
  const ownRate = screen.getByRole("checkbox", { name: "Usar comissão própria para esta loja" });
  expect(ownRate).toBeChecked();
  fireEvent.click(ownRate);
  fireEvent.click(screen.getByRole("button", { name: "Salvar configuração da loja" }));
  expect(await screen.findByText("Configuração salva nesta demonstração.")).toBeVisible();
  expect(
    screen.getByRole("checkbox", { name: "Usar comissão própria para esta loja" }),
  ).not.toBeChecked();

  fireEvent.change(screen.getByRole("combobox", { name: "Perfil administrativo" }), {
    target: { value: "analyst" },
  });
  expect(screen.getByRole("region", { name: "Indicadores do marketplace" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Aprovar Bazar Ipê" })).toBeNull();
  fireEvent.change(screen.getByRole("combobox", { name: "Perfil administrativo" }), {
    target: { value: "operations" },
  });
  expect(screen.queryByRole("button", { name: "Configurar Casa de Barro" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Aprovar Bazar Ipê" }));

  page.rerender(
    <QueryClientProvider client={client}>
      <StoreDirectory />
    </QueryClientProvider>,
  );
  expect(screen.getByRole("link", { name: "Bazar Ipê" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "Horta do Bairro" })).toBeNull();
  page.rerender(<Seller />);
  const chooser = screen.getByRole("combobox", { name: "Loja fictícia" });
  expect(within(chooser).getAllByRole("option")).toHaveLength(5);
  fireEvent.change(chooser, { target: { value: "horta" } });
  expect(screen.getByRole("heading", { name: "Horta do Bairro" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "Ver perfil na vitrine" })).toBeNull();
});

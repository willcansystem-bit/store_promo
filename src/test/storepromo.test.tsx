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
    hash,
    children,
    className,
    onClick,
  }: {
    to: string;
    params?: { slug?: string };
    hash?: string;
    children: React.ReactNode;
    className?: string;
    onClick?: () => void;
  }) => (
    <a onClick={(event) => {
        event.preventDefault();
        onClick?.();
      }} className={className} href={to.replace("$slug", params?.slug ?? "") + (hash ? "#" + hash : "")}>
      {children}
    </a>
  ),
}));

beforeEach(() => {
  resetDemoStores();
  sessionStorage.clear();
});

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
      "/lojas/cafe-da-esquina#produto-cafe-250",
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

it("preserva horários antigos e grava os dias e as horas selecionados", () => {
  render(
    <form data-testid="loja">
      <StoreLocationFields store={{ opening_hours: "Seg. a sáb., das 9h às 18h" }} available />
    </form>,
  );
  const form = screen.getByTestId("loja") as HTMLFormElement;
  const hours = () => new FormData(form).get("opening_hours");
  expect(hours()).toBe("Seg. a sáb., das 9h às 18h");
  fireEvent.click(screen.getByRole("button", { name: "Definir dias e horários" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Sábado" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Segunda-feira" }));
  fireEvent.change(screen.getByLabelText("Abertura"), { target: { value: "10:15" } });
  fireEvent.change(screen.getByLabelText("Fechamento"), { target: { value: "21:30" } });
  expect(hours()).toBe("Seg, Sáb · 10:15 às 21:30");
});

it("reabre os horários salvos nos controles de dias e horas", () => {
  render(<StoreLocationFields store={{ opening_hours: "Ter, Qui · 10:15 às 21:30" }} available />);
  expect(screen.getByRole("checkbox", { name: "Terça-feira" })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Segunda-feira" })).not.toBeChecked();
  expect(screen.getByLabelText("Abertura")).toHaveValue("10:15");
  expect(screen.getByLabelText("Fechamento")).toHaveValue("21:30");
});

it("apresenta navegações distintas para comprador, loja e administração", () => {
  const client = new QueryClient();
  const page = render(<BuyerAccount />, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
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
  const commissionName = { name: "Comissão da plataforma (%)" };
  const commission = screen.getByRole("textbox", commissionName);
  expect(commission).toHaveValue("5,5");
  fireEvent.change(commission, { target: { value: "12,25" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar configuração da loja" }));
  expect(await screen.findByText("Configuração salva nesta demonstração.")).toBeVisible();
  fireEvent.click(list.getByRole("button", { name: "Configurar Café da Esquina" }));
  expect(screen.getByRole("textbox", commissionName)).toHaveValue("8");
  fireEvent.click(list.getByRole("button", { name: "Configurar Casa de Barro" }));
  expect(screen.getByRole("textbox", commissionName)).toHaveValue("12,25");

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

it("salva um cadastro fictício e reutiliza o endereço até registrar o pedido de teste", async () => {
  const client = new QueryClient();
  const shop = <Marketplace storeSlug="cafe-da-esquina" />;
  const page = render(shop, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  fireEvent.click(screen.getByRole("button", { name: "Simular compra" }));
  const complete = await screen.findByRole("link", { name: "Completar cadastro de teste" });
  expect(screen.queryByRole("button", { name: "Confirmar compra de teste" })).toBeNull();
  fireEvent.click(complete);
  page.rerender(<BuyerAccount />);
  fireEvent.click(await screen.findByRole("button", { name: "Usar dados de exemplo" }));
  expect(screen.getByLabelText("Nome completo")).toHaveValue("Marina de Exemplo");
  expect(screen.getByLabelText("CEP")).toHaveValue("25620-001");
  fireEvent.click(screen.getByRole("button", { name: "Salvar cadastro" }));
  const back = await screen.findByRole("link", { name: "Voltar ao produto" });
  expect(back).toHaveAttribute("href", "/lojas/cafe-da-esquina#produto-cafe-250");
  fireEvent.click(back);
  page.rerender(shop);
  fireEvent.click(screen.getByRole("button", { name: "Simular compra" }));
  expect(await screen.findByText("Rua de Exemplo, 120")).toBeVisible();
  const choice = screen.getByLabelText("Opção");
  const options = Array.from((choice as HTMLSelectElement).options);
  fireEvent.change(choice, { target: { value: options[1]?.value } });
  fireEvent.change(screen.getByLabelText("Pagamento fictício"), { target: { value: "Cartão" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirmar compra de teste" }));
  expect(await screen.findByText("Pedido de teste registrado. Nenhuma cobrança foi realizada.")).toBeVisible();
  page.rerender(<BuyerAccount />);
  const orders = within(screen.getByRole("region", { name: "Meus pedidos de teste" }));
  const order = await orders.findByRole("listitem");
  expect(order).toHaveTextContent("Café Especial 250 g · Em grãos");
  expect(order).toHaveTextContent(/R\$\s*32,90/);
  expect(order).toHaveTextContent("Cartão simulado · Sem cobrança");
});

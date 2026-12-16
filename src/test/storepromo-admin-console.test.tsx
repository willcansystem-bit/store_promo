import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminPanel } from "@/components/storepromo/AdminPanel";
import { AdminLoyalty } from "@/components/storepromo/AdminLoyalty";
import { AdminStoreSettingsForm } from "@/components/storepromo/AdminSettings";
import { BuyerAccount } from "@/components/storepromo/BuyerAccount";
import type { AdminRole } from "@/lib/storepromo-admin";

const mocked = vi.hoisted(() => ({ rpc: vi.fn(), navigate: vi.fn(), from: vi.fn(), upsert: vi.fn() }));
const accountEmail = "staff@example.test";

vi.mock("@/lib/storepromo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/storepromo")>()),
  demo: false,
  storepromoClient: () => ({ rpc: mocked.rpc, from: mocked.from }),
}));

vi.mock("@/components/storepromo/AccountAccess", () => ({
  useMarketSession: () => ({
    status: "ready",
    user: { id: "staff", email: accountEmail, email_confirmed_at: "2026-12-04T00:00:00Z" },
  }),
  GoogleAccess: () => null,
  SignOutButton: () => null,
}));

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useNavigate: () => mocked.navigate,
  Navigate: (props: unknown) => {
    mocked.navigate(props);
    return null;
  },
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

function mount(view: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{view}</QueryClientProvider>);
}

function single<T>(data: T) {
  return { single: async () => ({ data, error: null }) };
}

describe("Painel administrativo do StorePromo", () => {
  beforeEach(() => {
    mocked.rpc.mockReset();
    mocked.navigate.mockReset();
    mocked.from.mockReset();
    mocked.upsert.mockReset();
    mocked.from.mockReturnValue({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
      upsert: mocked.upsert,
    });
    vi.stubEnv("VITE_STOREPROMO_ADMIN_SETUP_EMAIL", "");
  });

  it.each([{ role: "owner" }, { role: "analyst" }] satisfies { role: AdminRole }[])(
    "apresenta as seções que a função $role pode usar",
    async ({ role }) => {
      mocked.rpc.mockImplementation((name: string) => {
        if (name === "storepromo_admin_role") return Promise.resolve({ data: role, error: null });
        if (name === "storepromo_admin_metrics") {
          return single({
            total_stores: 1,
            pending_stores: 1,
            oldest_pending_at: null,
            approved_stores: 0,
            suspended_stores: 0,
            published_products: 0,
            stores_without_products: 0,
            out_of_stock_products: 0,
          });
        }
        throw new Error(name);
      });
      mount(<AdminPanel />);
      expect(await screen.findByText("1 loja aguardando revisão")).toBeVisible();
      if (role === "owner") {
        expect(screen.getByRole("button", { name: "Equipe" })).toBeVisible();
        expect(screen.getByRole("button", { name: "Lojas" })).toBeVisible();
        expect(screen.queryByRole("button", { name: "Configurações" })).toBeNull();
        expect(screen.getByRole("button", { name: "Abrir fila de aprovação" })).toBeVisible();
      } else {
        expect(screen.queryByRole("button", { name: "Produtos" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Equipe" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Configurações" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Abrir fila de aprovação" })).toBeNull();
      }
    },
  );

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each(["owner", "operations", "analyst"])(
    "abre a administração automaticamente para a função %s",
    async (role) => {
      mocked.rpc.mockImplementation(async (name: string) => ({ data: name === "storepromo_admin_role" ? role : [], error: null }));
      mount(<BuyerAccount />);
      await waitFor(() =>
        expect(mocked.navigate).toHaveBeenCalledWith({ to: "/admin", replace: true }),
      );
    },
  );

  it.each([{ code: "PGRST202" }, null])(
    "encaminha a conta indicada à administração durante a ativação (%j)",
    async (error) => {
      vi.stubEnv("VITE_STOREPROMO_ADMIN_SETUP_EMAIL", accountEmail);
      mocked.rpc.mockResolvedValue({ data: null, error });
      mount(<BuyerAccount />);
      await waitFor(() =>
        expect(mocked.navigate).toHaveBeenCalledWith({ to: "/admin", replace: true }),
      );
    },
  );

  it.each([{ code: "PGRST202" }, null])(
    "mantém o comprador na conta quando nenhuma função é confirmada (%j)",
    async (error) => {
      mocked.rpc.mockResolvedValue({ data: null, error });
      mount(<BuyerAccount />);
      expect(await screen.findByText(accountEmail)).toBeVisible();
      expect(mocked.navigate).not.toHaveBeenCalled();
    },
  );

  it("mantém a conta ativa quando o formulário de dados do comprador está indisponível", async () => {
    mocked.rpc.mockResolvedValue({ data: null, error: null });
    mocked.from.mockReturnValue({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: "PGRST205" } }) }) }),
    });
    mount(<BuyerAccount />);
    expect(await screen.findByText(/Sua conta está ativa/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Favoritos" })).toBeVisible();
    expect(mocked.navigate).not.toHaveBeenCalled();
  });

  it("abre o formulário ao pedir endereço e salva sem aguardar a consulta de acesso administrativo", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ erro: true })));
    mocked.rpc.mockImplementation((name: string) => name === "storepromo_admin_role"
      ? new Promise(() => undefined)
      : Promise.resolve({ data: null, error: null }));
    mocked.upsert.mockImplementation((details) => ({ select: () => single(details) }));
    mount(<BuyerAccount />);
    const addAddress = await screen.findByRole("button", { name: "Adicionar endereço" });
    expect(screen.queryByLabelText("Nome completo")).toBeNull();
    expect(screen.getByRole("link", { name: "Favoritos" })).toBeVisible();
    fireEvent.click(addAddress);
    expect(screen.getByRole("heading", { name: "Complete seu cadastro" })).toBeVisible();
    for (const [label, value] of [
      ["Nome completo", "Pessoa de Exemplo"], ["CEP", "25620-001"],
      ["Rua ou avenida", "Rua de Exemplo"], ["Número", "120"],
      ["Bairro", "Centro"], ["Cidade", "Petrópolis"], ["Estado (UF)", "RJ"],
    ] as const) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    fireEvent.click(screen.getByRole("button", { name: "Salvar cadastro" }));
    expect(await screen.findByText("Cadastro salvo.")).toBeVisible();
    expect(mocked.from).toHaveBeenCalledWith("storepromo_buyer_profiles");
    expect(mocked.upsert).toHaveBeenCalledWith({
      full_name: "Pessoa de Exemplo", postal_code: "25620001",
      street: "Rua de Exemplo", street_number: "120", address_complement: null,
      neighborhood: "Centro", city: "Petrópolis", state: "RJ",
    }, { onConflict: "user_id" });
  });

  it("mostra o endereço salvo e abre os campos somente para editar", async () => {
    mocked.rpc.mockResolvedValue({ data: null, error: null });
    mocked.from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              full_name: "Pessoa de Exemplo",
              postal_code: "25620000",
              street: "Rua do Imperador",
              street_number: "120",
              address_complement: null,
              neighborhood: "Centro",
              city: "Petrópolis",
              state: "RJ",
            },
            error: null,
          }),
        }),
      }),
    });
    mount(<BuyerAccount startAddressRegistration />);
    expect(await screen.findByText("Rua do Imperador, 120")).toBeVisible();
    expect(screen.queryByLabelText("Nome completo")).toBeNull();
    expect(screen.queryByRole("button", { name: "Adicionar endereço" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Editar cadastro" }));
    expect(screen.getByLabelText("Nome completo")).toHaveValue("Pessoa de Exemplo");
    expect(screen.getByLabelText("CEP")).toHaveValue("25620-000");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByLabelText("Nome completo")).toBeNull();
    expect(screen.getByText("Rua do Imperador, 120")).toBeVisible();
  });

  it("exibe a ativação pendente no painel e mantém os controles protegidos", async () => {
    vi.stubEnv("VITE_STOREPROMO_ADMIN_SETUP_EMAIL", accountEmail);
    mocked.rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } });
    mount(<AdminPanel />);
    expect(
      await screen.findByRole("heading", { name: "Ativação do painel pendente" }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Configurações" })).toBeNull();
    expect(mocked.rpc).toHaveBeenCalledExactlyOnceWith("storepromo_admin_role");
  });

  it("limita a regra da loja a 10% e registra a compra com o desconto em centavos", async () => {
    mocked.rpc.mockImplementation((name: string) => {
      if (name === "storepromo_admin_loyalty_rule") return single({ earn_bps: 500, revision: 2 });
      if (name === "storepromo_admin_record_loyalty_purchase")
        return single({ discount_cents: 250, paid_cents: 1750, points_credited: 87 });
      return Promise.resolve({ error: null });
    });
    mount(<AdminLoyalty storeId="loja-1" approved />);
    const rate = await screen.findByLabelText("Percentual de pontos por compra (%)");
    const save = screen.getByRole("button", { name: "Salvar regra de fidelidade" });
    fireEvent.change(rate, { target: { value: "10,01" } });
    fireEvent.click(save);
    expect(screen.getByRole("alert")).toHaveTextContent("entre 0% e 10%");
    expect(mocked.rpc).not.toHaveBeenCalledWith("storepromo_admin_save_loyalty_rule", expect.anything());

    fireEvent.change(rate, { target: { value: "7,25" } });
    fireEvent.click(save);
    expect(await screen.findByText("Regra de fidelidade salva.")).toBeVisible();
    expect(mocked.rpc).toHaveBeenCalledWith("storepromo_admin_save_loyalty_rule", {
      p_store_id: "loja-1", p_earn_bps: 725, p_revision: 2,
    });

    const buyer = "11111111-1111-4111-8111-111111111111";
    fireEvent.click(screen.getByText("Registrar compra confirmada"));
    fireEvent.change(screen.getByLabelText("Código de fidelidade do cliente"), { target: { value: buyer } });
    fireEvent.change(screen.getByLabelText("Referência da compra"), { target: { value: "Cupom-24" } });
    fireEvent.change(screen.getByLabelText("Subtotal dos produtos antes do resgate (R$)"), { target: { value: "20,00" } });
    fireEvent.change(screen.getByLabelText("Desconto com pontos aplicado (R$)"), { target: { value: "2,50" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar compra" }));
    expect(await screen.findByText(/Compra registrada. Pontos gerados 87/)).toBeVisible();
    expect(mocked.rpc).toHaveBeenCalledWith("storepromo_admin_record_loyalty_purchase", {
      p_store_id: "loja-1", p_buyer_id: buyer, p_receipt: "Cupom-24",
      p_subtotal_cents: 2000, p_points_used: 250,
    });
  });

  it("mostra o código do comprador e separa o saldo por loja", async () => {
    mocked.rpc.mockImplementation((name: string) =>
      Promise.resolve({ error: null, data: name === "storepromo_my_loyalty" ? [
        { store_id: "a", store_name: "Café da Esquina", points: 650, can_redeem: true },
        { store_id: "b", store_name: "Casa de Barro", points: 300, can_redeem: false },
      ] : null }),
    );
    mount(<BuyerAccount />);
    expect(await screen.findByLabelText("Seu código de fidelidade")).toHaveValue("staff");
    expect(screen.getByText("Café da Esquina")).toBeVisible();
    expect(screen.getByText(/650 pontos · R\$\s*6,50 em desconto/)).toBeVisible();
    expect(screen.getByText(/300 pontos.*Resgate indisponível/)).toBeVisible();
  });

  it("permite bloquear um anúncio com justificativa e consultar os bloqueados", async () => {
    const item = { id: "p1", revision: "10", name: "Café", store_name: "Loja Azul", price_cents: 800 };
    let blocked = false;
    mocked.rpc.mockImplementation((name: string, args) => {
      if (name === "storepromo_admin_role") return Promise.resolve({ data: "operations", error: null });
      if (name === "storepromo_moderate_product") {
        blocked = args.p_blocked;
        return Promise.resolve({ error: null });
      }
      const query = {
        eq: () => query,
        order: () => query,
        range: async () => ({
          data: name === "storepromo_admin_products" && args.p_blocked === blocked
            ? [{ ...item, reason: blocked ? "Imagem incorreta" : null }] : [],
          error: null,
        }),
      };
      return query;
    });
    mount(<AdminPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Produtos" }));
    expect(await screen.findByText("Loja Azul")).toBeVisible();
    fireEvent.click(screen.getByText("Bloquear produto"));
    fireEvent.change(screen.getByLabelText("Motivo interno"), { target: { value: "Imagem incorreta" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar bloqueio" }));
    await screen.findByText("Nenhum produto encontrado.");
    expect(mocked.rpc).toHaveBeenCalledWith("storepromo_moderate_product", {
      p_id: "p1", p_revision: "10", p_blocked: true, p_reason: "Imagem incorreta",
    });
    fireEvent.click(screen.getByRole("button", { name: "Bloqueados" }));
    expect(await screen.findByText(/Motivo do bloqueio.*Imagem incorreta/)).toBeVisible();
  });
  it("simula comissão após o cupom sem salvar a configuração", async () => {
    mocked.rpc.mockImplementation(() => single({
      commission_bps: null, default_commission_bps: 900, revision: 1, internal_note: "",
    }));
    mount(<AdminStoreSettingsForm storeId="loja-1" />);
    fireEvent.click(await screen.findByText("Simular comissão"));
    expect(screen.getByText("Comissão da plataforma R$ 9,00")).toBeVisible();
    const change = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    change("Comissão da plataforma (%)", "7,5");
    change("Subtotal dos produtos (R$)", "12,20");
    change("Cupom da loja (R$)", "2");
    expect(screen.getByText("Comissão da plataforma R$ 0,77")).toBeVisible();
    expect(screen.getByText("Parcela da loja R$ 9,43")).toBeVisible();
    change("Cupom da loja (R$)", "12,20");
    expect(screen.getByText("Parcela da loja R$ 0,00")).toBeVisible();
    change("Cupom da loja (R$)", "13");
    expect(screen.getByText(/Informe um desconto/)).toBeVisible();
    expect(mocked.rpc).not.toHaveBeenCalledWith("storepromo_admin_update_store", expect.anything());
  });

  it.each([
    { stored: 750, initial: "7,5", chosen: "8,25", expected: 825 },
    { stored: null, initial: "9", chosen: "0", expected: 0 },
    { stored: 10000, initial: "100", chosen: "20.75", expected: 2075 },
  ])("salva $chosen% apenas na loja selecionada", async ({ stored, initial, chosen, expected }) => {
    mocked.rpc.mockImplementation((name: string) => {
      if (name === "storepromo_admin_store_settings")
        return single({
          commission_bps: stored,
          default_commission_bps: 900,
          revision: 3,
          internal_note: "",
        });
      return Promise.resolve({ error: null });
    });
    mount(<AdminStoreSettingsForm storeId="loja-1" />);
    const input = await screen.findByRole("textbox", { name: "Comissão da plataforma (%)" });
    const save = screen.getByRole("button", { name: "Salvar configuração da loja" });
    expect(input).toHaveValue(initial);
    fireEvent.change(input, { target: { value: "100,01" } });
    fireEvent.click(save);
    expect(screen.getByRole("alert")).toHaveTextContent("entre 0% e 100%");
    expect(mocked.rpc).not.toHaveBeenCalledWith("storepromo_admin_update_store", expect.anything());
    fireEvent.change(input, { target: { value: chosen } });
    fireEvent.click(save);
    await waitFor(() =>
      expect(mocked.rpc).toHaveBeenCalledWith("storepromo_admin_update_store", {
        p_store_id: "loja-1",
        p_commission_bps: expected,
        p_internal_note: "",
        p_revision: 3,
      }),
    );
  });
});

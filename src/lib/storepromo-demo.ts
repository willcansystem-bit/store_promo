import { useSyncExternalStore } from "react";
import type { Product, Registration } from "./storepromo";
import type { AdminStoreSettings } from "./storepromo-admin";

type DemoStore = Registration & {
  catalog: Product[];
  settings: AdminStoreSettings;
  createdAt: string;
};

const defaultCommission = 800;

function settings(commission_bps: number | null, internal_note: string): AdminStoreSettings {
  return { commission_bps, internal_note, revision: 0, default_commission_bps: defaultCommission };
}

const initialStores: readonly DemoStore[] = [
  {
    id: "cafe",
    slug: "cafe-da-esquina",
    loyalty_earn_bps: 500,
    name: "Café da Esquina",
    description: "Cafés de torra artesanal para preparar em casa ou presentear.",
    neighborhood: "Centro",
    city: "Petrópolis",
    state: "RJ",
    postal_code: "25620001",
    street: "Rua do Comércio",
    street_number: "120",
    address_complement: "Loja 2",
    opening_hours: "Seg. a sáb., das 9h às 18h",
    pickup: true,
    delivery: true,
    status: "approved",
    createdAt: "2026-12-01T15:00:00Z",
    settings: settings(null, "Exemplo de loja que segue a comissão padrão."),
    catalog: [
      {
        id: "cafe-250",
        store_id: "cafe",
        name: "Café Especial 250 g",
        description: "Café de torra média, com notas de chocolate e caramelo.",
        variants: [
          { id: "6e2e0fa6-12cd-4c8e-af9a-21d2a9784288", name: "Em grãos", stock: 15 },
          { id: "36e961e8-134f-4b44-89d4-0be5f79025fd", name: "Moído", stock: 0 },
        ],
        price_cents: 3990,
        sale_price_cents: 3290,
        category: "gastronomia",
        stock: 15,
        image_url: "/storepromo/cafe.webp",
      },
    ],
  },
  {
    id: "barro",
    slug: "casa-de-barro",
    name: "Casa de Barro",
    description: "Cerâmicas feitas à mão para a mesa do dia a dia.",
    neighborhood: "Vila Nova",
    city: "Teresópolis",
    state: "RJ",
    pickup: true,
    delivery: false,
    status: "approved",
    createdAt: "2026-12-01T16:00:00Z",
    settings: settings(550, "Exemplo de taxa negociada para retirada."),
    catalog: [
      {
        id: "xicara-2",
        store_id: "barro",
        name: "Duo de Xícaras em Cerâmica",
        description: "Duas xícaras artesanais de 180 ml com acabamento verde fosco.",
        price_cents: 6900,
        category: "casa",
        stock: 10,
        image_url: "/storepromo/ceramica.webp",
      },
    ],
  },
  {
    id: "flores",
    slug: "flor-de-feira",
    name: "Flor de Feira",
    description: "Flores da estação em arranjos feitos no bairro.",
    neighborhood: "Jardim",
    city: "Nova Friburgo",
    state: "RJ",
    pickup: false,
    delivery: true,
    status: "approved",
    createdAt: "2026-12-02T15:00:00Z",
    settings: settings(0, "Exemplo de isenção de comissão em lançamento."),
    catalog: [
      {
        id: "arranjo",
        store_id: "flores",
        name: "Arranjo da Estação",
        description: "Flores amarelas e alaranjadas em um vaso artesanal.",
        price_cents: 5490,
        sale_price_cents: 4490,
        category: "casa",
        stock: 0,
        image_url: "/storepromo/flores.webp",
      },
    ],
  },
  {
    id: "ipe",
    slug: "bazar-ipe",
    name: "Bazar Ipê",
    description: "Presentes e artigos para casa em pequenas coleções.",
    neighborhood: "Vila Verde",
    pickup: true,
    delivery: true,
    status: "pending",
    createdAt: "2026-12-03T15:00:00Z",
    settings: settings(null, "Cadastro fictício para testar a fila de aprovação."),
    catalog: [
      {
        id: "kit-presente",
        store_id: "ipe",
        name: "Kit Presente",
        description: "Seleção de itens para presentear.",
        price_cents: 4490,
        category: "casa",
        stock: 6,
        image_url: null,
      },
    ],
  },
  {
    id: "horta",
    slug: "horta-do-bairro",
    name: "Horta do Bairro",
    description: "Verduras, legumes e cestas da estação para entrega.",
    neighborhood: "São João",
    pickup: false,
    delivery: true,
    status: "suspended",
    createdAt: "2026-12-02T16:00:00Z",
    settings: settings(1250, "Cadastro fictício para testar reativação e retorno à vitrine."),
    catalog: [
      {
        id: "cesta-estacao",
        store_id: "horta",
        name: "Cesta da Estação",
        description: "Seleção de verduras e legumes da semana.",
        price_cents: 3890,
        category: "gastronomia",
        stock: 12,
        image_url: null,
      },
    ],
  },
];

let currentStores = initialStores;
const subscribers = new Set<() => void>();

function subscribe(listener: () => void) {
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

export function useDemoStores() {
  return useSyncExternalStore(
    subscribe,
    () => currentStores,
    () => initialStores,
  );
}

function updateStores(stores: readonly DemoStore[]) {
  currentStores = stores;
  subscribers.forEach((listener) => listener());
}

export function resetDemoStores() {
  updateStores(initialStores);
}

export function toggleDemoStoreStatus(id: string) {
  updateStores(
    currentStores.map((store) =>
      store.id === id
        ? { ...store, status: store.status === "approved" ? "suspended" : "approved" }
        : store,
    ),
  );
}

export function saveDemoStoreRule(
  id: string,
  commission: number | null,
  note: string,
  revision: number,
) {
  const store = currentStores.find((entry) => entry.id === id);
  if (!store || store.settings.revision !== revision)
    throw new Error("Regra de teste desatualizada.");
  updateStores(
    currentStores.map((entry) =>
      entry.id === id
        ? {
            ...entry,
            settings: {
              ...store.settings,
              commission_bps: commission,
              internal_note: note.trim(),
              revision: revision + 1,
            },
          }
        : entry,
    ),
  );
}

export function saveDemoLoyaltyRate(id: string, bps: number) {
  updateStores(currentStores.map((store) =>
    store.id === id ? { ...store, loyalty_earn_bps: bps } : store,
  ));
}

export function getDemoCatalog(stores: readonly DemoStore[]) {
  const published = stores.filter((store) => store.status === "approved");
  return {
    stores: published,
    products: published.flatMap((store) =>
      store.catalog.map((product) => ({ ...product, published_at: product.published_at ?? store.createdAt })),
    ),
  };
}

export function getDemoMetrics(stores: readonly DemoStore[]) {
  const { stores: approved, products } = getDemoCatalog(stores);
  const pending = stores.filter((store) => store.status === "pending");
  return {
    total_stores: stores.length,
    pending_stores: pending.length,
    approved_stores: approved.length,
    suspended_stores: stores.length - approved.length - pending.length,
    stores_without_products: approved.filter((store) => store.catalog.length === 0).length,
    published_products: products.length,
    out_of_stock_products: products.filter((product) => product.stock === 0).length,
    oldest_pending_at: pending.map((store) => store.createdAt).sort()[0] ?? null,
  };
}

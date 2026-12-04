import { createClient } from "@supabase/supabase-js";

export type Store = {
  id: string;
  slug: string;
  name: string;
  description: string;
  neighborhood: string;
  pickup: boolean;
  delivery: boolean;
};

export type Product = {
  id: string;
  store_id: string;
  name: string;
  description: string;
  price_cents: number;
  image_url: string | null;
  stock: number;
};

export type Registration = Store & { status: "pending" | "approved" | "suspended" };

export type AdminStore = Pick<
  Registration,
  "id" | "slug" | "name" | "description" | "neighborhood" | "status"
>;

type StoreDetails = Pick<Store, "name" | "description" | "neighborhood" | "pickup" | "delivery">;
type ProductRow = Omit<Product, "image_url"> & { image_path: string | null; active: boolean };

type MarketplaceDatabase = {
  public: {
    Tables: {
      storepromo_stores: {
        Row: Registration & { owner_id: string; created_at: string };
        Insert: StoreDetails & { owner_id: string; slug: string };
        Update: Partial<StoreDetails>;
        Relationships: [];
      };
      storepromo_products: {
        Row: ProductRow & { created_at: string };
        Insert: Omit<ProductRow, "id" | "active">;
        Update: { active?: boolean };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      storepromo_is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      storepromo_admin_stores: { Args: Record<PropertyKey, never>; Returns: AdminStore[] };
      storepromo_review_store: {
        Args: {
          p_store_id: string;
          p_expected_status: Registration["status"];
          p_new_status: "approved" | "suspended";
        };
        Returns: undefined;
      };
      storepromo_my_store: { Args: Record<PropertyKey, never>; Returns: Registration[] };
    };
  };
};

const url = import.meta.env["VITE_STOREPROMO_SUPABASE_URL"]?.trim();
const key = import.meta.env["VITE_STOREPROMO_SUPABASE_PUBLISHABLE_KEY"]?.trim();
export const demo = !url && !key;

let client: ReturnType<typeof createClient<MarketplaceDatabase>> | undefined;

export function storepromoClient() {
  if (!url || !key?.startsWith("sb_publishable_")) {
    throw new Error("Configure uma URL e uma chave pública do Supabase para o StorePromo.");
  }
  client ??= createClient<MarketplaceDatabase>(url, key, {
    auth: { flowType: "pkce", storageKey: "storepromo-auth" },
  });
  return client;
}

const storeFields = "id,slug,name,description,neighborhood,pickup,delivery";
const productFields = "id,store_id,name,description,price_cents,image_path,stock";

export async function readCatalog(): Promise<{ stores: Store[]; products: Product[] }> {
  const db = storepromoClient();
  const [stores, products] = await Promise.all([
    db.from("storepromo_stores").select(storeFields).eq("status", "approved").order("name"),
    db.from("storepromo_products").select(productFields).eq("active", true).order("name"),
  ]);
  if (stores.error) throw stores.error;
  if (products.error) throw products.error;

  const publicStores = new Set(stores.data.map((store) => store.id));
  return {
    stores: stores.data,
    products: products.data
      .filter((product) => publicStores.has(product.store_id))
      .map(({ image_path, ...product }) => ({
        ...product,
        image_url: image_path
          ? db.storage.from("storepromo-product-photos").getPublicUrl(image_path).data.publicUrl
          : null,
      })),
  };
}

export const demoCatalog: Awaited<ReturnType<typeof readCatalog>> = {
  stores: [
    {
      id: "cafe",
      slug: "cafe-da-esquina",
      name: "Café da Esquina",
      description: "Cafés de torra artesanal para preparar em casa ou presentear.",
      neighborhood: "Centro",
      pickup: true,
      delivery: true,
    },
    {
      id: "barro",
      slug: "casa-de-barro",
      name: "Casa de Barro",
      description: "Cerâmicas feitas à mão para a mesa do dia a dia.",
      neighborhood: "Vila Nova",
      pickup: true,
      delivery: false,
    },
    {
      id: "flores",
      slug: "flor-de-feira",
      name: "Flor de Feira",
      description: "Flores da estação em arranjos feitos no bairro.",
      neighborhood: "Jardim",
      pickup: false,
      delivery: true,
    },
  ],
  products: [
    {
      id: "cafe-250",
      store_id: "cafe",
      name: "Café Especial 250 g",
      description: "Café em grãos de torra média, com notas de chocolate e caramelo.",
      price_cents: 3290,
      stock: 15,
      image_url: "/storepromo/cafe.webp",
    },
    {
      id: "xicara-2",
      store_id: "barro",
      name: "Duo de Xícaras em Cerâmica",
      description: "Duas xícaras artesanais de 180 ml com acabamento verde fosco.",
      price_cents: 6900,
      stock: 10,
      image_url: "/storepromo/ceramica.webp",
    },
    {
      id: "arranjo",
      store_id: "flores",
      name: "Arranjo da Estação",
      description: "Flores amarelas e alaranjadas em um vaso artesanal.",
      price_cents: 5490,
      stock: 8,
      image_url: "/storepromo/flores.webp",
    },
  ],
};

export const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function searchKey(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").trim();
}

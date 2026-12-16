import { isEmailRecovery } from "./storepromo-email";
import { createClient } from "@supabase/supabase-js";
import type { BuyerProfileDetails } from "./storepromo-buyer";
import type { ProductMessage, ProductThread, SellerOrder } from "./storepromo-order";
import type { DailyPromotionFields, ProductCategory } from "./storepromo-offers";
import type { LoyaltyBalance, LoyaltyPurchase, LoyaltyRule } from "./storepromo-loyalty";
import type {
  AdminMember,
  AdminMetrics,
  AdminRole,
  AdminStoreSettings,
  PlatformSettings,
} from "./storepromo-admin";

export type ModeratedProduct = {
  id: string;
  store_id: string;
  store_name: string;
  name: string;
  description: string;
  price_cents: number;
  image_path: string | null;
  video_path: string | null;
  revision: string;
  reason: string | null;
};

export type StoreLocation = {
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  street?: string | null;
  street_number?: string | null;
  address_complement?: string | null;
  opening_hours?: string | null;
};

export type Store = StoreLocation & {
  id: string;
  slug: string;
  name: string;
  description: string;
  neighborhood: string;
  pickup: boolean;
  delivery: boolean;
  loyalty_earn_bps?: number;
  avatar_url?: string | null;
};

export type ProductOfferFields = DailyPromotionFields & {
  category?: ProductCategory | null;
  sale_price_cents?: number | null;
};

export type ProductFulfillment = "pickup" | "delivery" | "both";
export type FulfillmentAvailability = Pick<Store, "pickup" | "delivery">;

export function productAvailability(store: FulfillmentAvailability, product: Pick<Product, "fulfillment_mode">) {
  return {
    pickup: store.pickup && product.fulfillment_mode !== "delivery",
    delivery: store.delivery && product.fulfillment_mode !== "pickup",
  };
}

export type ProductVariant = { id: string; name: string; stock: number };

export type Product = ProductOfferFields & {
  published_at?: string | null;
  fulfillment_mode?: ProductFulfillment | null;
  made_to_order?: boolean;
  variants?: ProductVariant[];
  id: string;
  store_id: string;
  name: string;
  description: string;
  price_cents: number;
  image_url: string | null;
  video_path?: string | null;
  stock: number;
};

export type ProductLike = { product_id: string; likes_count: number; liked: boolean };

export type Registration = Store & { avatar_path?: string | null; status: "pending" | "approved" | "suspended" };

export type AdminStore = Pick<
  Registration,
  "id" | "slug" | "name" | "description" | "neighborhood" | "status"
>;

type StoreDetails = StoreLocation &
  Pick<Store, "name" | "description" | "neighborhood" | "pickup" | "delivery">;
type ProductRow = Omit<Product, "image_url"> & { image_path: string | null; active: boolean };

type MarketplaceDatabase = {
  public: {
    Tables: {
      storepromo_checkout_orders: { Row: SellerOrder; Insert: never; Update: never; Relationships: [] };
      storepromo_product_threads: { Row: ProductThread; Insert: never; Update: never; Relationships: [] };
      storepromo_product_messages: { Row: ProductMessage; Insert: never; Update: never; Relationships: [] };
      storepromo_account_deletion_requests: {
        Row: { user_id: string; requested_at: string };
        Insert: Record<never, never>;
        Update: Record<never, never>;
        Relationships: [];
      };
      storepromo_product_favorites: {
        Row: { user_id: string; product_id: string; created_at: string };
        Insert: { product_id: string };
        Update: Record<never, never>;
        Relationships: [];
      };
      storepromo_store_favorites: {
        Row: { user_id: string; store_id: string; created_at: string };
        Insert: { store_id: string };
        Update: Record<never, never>;
        Relationships: [];
      };
      storepromo_buyer_profiles: {
        Row: BuyerProfileDetails & { user_id: string };
        Insert: BuyerProfileDetails & { user_id?: string };
        Update: BuyerProfileDetails;
        Relationships: [];
      };
      storepromo_stores: {
        Row: Registration & { owner_id: string; created_at: string; avatar_path: string | null };
        Insert: StoreDetails & { owner_id: string; slug: string };
        Update: Partial<StoreDetails> & { avatar_path?: string | null };
        Relationships: [];
      };
      storepromo_products: {
        Row: ProductRow & { moderation_blocked: boolean } &
          Required<ProductOfferFields> & {
            variants: ProductVariant[];
            inventory_revision: number;
            made_to_order: boolean;
            video_path: string | null;
            created_at: string;
          };
        Insert: Omit<ProductRow, "id" | "active">;
        Update: ProductOfferFields & {
          active?: boolean;
          image_path?: string | null;
          video_path?: string | null;
          variants?: ProductVariant[];
          stock?: number;
          made_to_order?: boolean;
          fulfillment_mode?: ProductFulfillment | null;
        };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      storepromo_product_sold_counts: {
        Args: { p_product_ids: string[] };
        Returns: { product_id: string; sold_count: number }[];
      };
      storepromo_advance_fulfillment: {
        Args: { p_order: string; p_expected: string; p_next: string };
        Returns: boolean;
      };
      storepromo_send_product_message: {
        Args: { p_thread: string | null; p_product: string | null; p_body: string };
        Returns: string;
      };
      storepromo_request_account_deletion: { Args: Record<PropertyKey, never>; Returns: string };
      storepromo_product_like_counts: {
        Args: { p_product_ids: string[] };
        Returns: ProductLike[];
      };
      storepromo_set_product_like: {
        Args: { p_product_id: string; p_liked: boolean };
        Returns: ProductLike[];
      };
      storepromo_admin_role: { Args: Record<PropertyKey, never>; Returns: AdminRole | null };
      storepromo_admin_loyalty_rule: {
        Args: { p_store_id: string };
        Returns: LoyaltyRule[];
      };
      storepromo_admin_save_loyalty_rule: {
        Args: { p_store_id: string; p_earn_bps: number; p_revision: number };
        Returns: undefined;
      };
      storepromo_admin_record_loyalty_purchase: {
        Args: {
          p_store_id: string;
          p_receipt: string;
          p_buyer_id: string;
          p_subtotal_cents: number;
          p_points_used: number;
        };
        Returns: LoyaltyPurchase[];
      };
      storepromo_my_loyalty: { Args: Record<PropertyKey, never>; Returns: LoyaltyBalance[] };
      storepromo_admin_metrics: { Args: Record<PropertyKey, never>; Returns: AdminMetrics[] };
      storepromo_admin_platform_settings: {
        Args: Record<PropertyKey, never>;
        Returns: PlatformSettings[];
      };
      storepromo_admin_update_platform: {
        Args: { p_commission_bps: number; p_revision: number };
        Returns: undefined;
      };
      storepromo_admin_store_settings: {
        Args: { p_store_id: string };
        Returns: AdminStoreSettings[];
      };
      storepromo_admin_update_store: {
        Args: {
          p_store_id: string;
          p_commission_bps: number | null;
          p_internal_note: string;
          p_revision: number;
        };
        Returns: undefined;
      };
      storepromo_admin_team: { Args: Record<PropertyKey, never>; Returns: AdminMember[] };
      storepromo_admin_set_role: {
        Args: { p_email: string; p_role: AdminRole | null; p_expected_role: AdminRole | null };
        Returns: undefined;
      };
      storepromo_is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      storepromo_admin_products: {
        Args: { p_blocked: boolean; p_search: string };
        Returns: ModeratedProduct[];
      };
      storepromo_moderate_product: {
        Args: { p_id: string; p_revision: string; p_blocked: boolean; p_reason: string };
        Returns: undefined;
      };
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
      storepromo_my_store_details: { Args: Record<PropertyKey, never>; Returns: Registration[] };
    };
  };
};

const demoMode = import.meta.env.MODE === "demonstracao";
const url = demoMode ? undefined : import.meta.env["VITE_STOREPROMO_SUPABASE_URL"]?.trim();
const key = demoMode
  ? undefined
  : import.meta.env["VITE_STOREPROMO_SUPABASE_PUBLISHABLE_KEY"]?.trim();
export const demo = !url && !key;

let client: ReturnType<typeof createClient<MarketplaceDatabase>> | undefined;

export function storepromoClient() {
  if (!url || !key?.startsWith("sb_publishable_")) {
    throw new Error("Configure uma URL e uma chave pública do Supabase para o StorePromo.");
  }
  client ??= createClient<MarketplaceDatabase>(url, key, {
    auth: {
      flowType: "pkce",
      storageKey: "storepromo-auth",
      // The recovery screen verifies the code before showing the password form.
      detectSessionInUrl: typeof window === "undefined" || !isEmailRecovery(new URL(window.location.href)),
    },
  });
  return client;
}

export async function googleLoginEnabled() {
  // Verify the public provider setting before navigating away from the login screen.
  if (!url || !key) return false;
  const response = await fetch(new URL("/auth/v1/settings", url), { headers: { apikey: key } });
  if (!response.ok) throw new Error("Não foi possível consultar os provedores.");
  const settings: { external?: { google?: boolean } } = await response.json();
  return settings.external?.google === true;
}

const storeFields = "id,slug,name,description,neighborhood,pickup,delivery";
const storeLocationFields =
  "city,state,postal_code,street,street_number,address_complement,opening_hours";
const productFields = "id,store_id,name,description,price_cents,image_path,stock";
export const productPhotoBucket = "storepromo-product-photos";
export const productVideoBucket = "storepromo-product-videos";

const merchantProductFields = "id,name,price_cents,stock,active,image_path";
const offerFields = "category,sale_price_cents";

function isMissingColumn(code?: string) {
  return code === "42703" || code === "PGRST204";
}

type MerchantProduct = Pick<
  Product,
  "id" | "name" | "price_cents" | "stock" | "category" | "sale_price_cents" | "made_to_order" | "video_path" | "fulfillment_mode"
> & DailyPromotionFields & {
  moderation_blocked?: boolean;
  active: boolean;
  image_path: string | null;
  variants?: ProductVariant[];
  inventory_revision?: number;
};

async function readDailyPromotions(storeId?: string) {
  const table = storepromoClient().from("storepromo_products");
  const timed = table
    .select("id,promotion_date,promotion_label,promotion_expires_at")
    .or("promotion_date.not.is.null,promotion_expires_at.not.is.null");
  const current = await (storeId ? timed.eq("store_id", storeId) : timed.eq("active", true));
  if (!current.error) {
    return {
      details: new Map<string, DailyPromotionFields>(current.data.map(({ id, ...promotion }) => [id, promotion])),
      promotionExpiryAvailable: true,
    };
  }
  if (!isMissingColumn(current.error.code)) throw current.error;

  const query = table.select("id,promotion_date,promotion_label").not("promotion_date", "is", null);
  const result = await (storeId ? query.eq("store_id", storeId) : query.eq("active", true));
  if (isMissingColumn(result.error?.code)) return { details: null, promotionExpiryAvailable: false };
  if (result.error) throw result.error;
  return {
    details: new Map<string, DailyPromotionFields>(result.data.map(({ id, ...promotion }) => [id, promotion])),
    promotionExpiryAvailable: false,
  };
}

async function readProductFulfillment(storeId?: string) {
  const query = storepromoClient().from("storepromo_products").select("id,fulfillment_mode")
    .not("fulfillment_mode", "is", null);
  const { data, error } = await (storeId ? query.eq("store_id", storeId) : query.eq("active", true));
  if (isMissingColumn(error?.code)) return null;
  if (error) throw error;
  return new Map(data.map(({ id, fulfillment_mode }) => [id, fulfillment_mode]));
}

export async function readMerchantProducts(storeId: string) {
  const [products, promotions, fulfillment] = await Promise.all([
    readMerchantProductsWithStock(storeId),
    readDailyPromotions(storeId),
    readProductFulfillment(storeId),
  ]);
  return {
    ...products,
    dailyPromotionsAvailable: promotions.details !== null,
    promotionExpiryAvailable: promotions.promotionExpiryAvailable,
    fulfillmentAvailable: fulfillment !== null,
    items: products.items.map((product) => ({
      ...product, ...promotions.details?.get(product.id), fulfillment_mode: fulfillment?.get(product.id) ?? null,
    })),
  };
}

async function readMerchantProductsWithStock(
  storeId: string,
): Promise<{ items: MerchantProduct[]; offersAvailable: boolean; madeToOrderAvailable?: boolean; videoAvailable?: boolean }> {
  const table = storepromoClient().from("storepromo_products");
  const moderated = await table
    .select(`${merchantProductFields},${offerFields},variants,inventory_revision,made_to_order,video_path,moderation_blocked`)
    .eq("store_id", storeId)
    .order("name");
  if (!moderated.error) {
    return { items: moderated.data, offersAvailable: true, madeToOrderAvailable: true, videoAvailable: true };
  }
  if (!isMissingColumn(moderated.error.code)) throw moderated.error;

  const withMedia = await table
    .select(`${merchantProductFields},${offerFields},variants,inventory_revision,made_to_order,video_path`)
    .eq("store_id", storeId)
    .order("name");
  if (!withMedia.error) {
    return { items: withMedia.data, offersAvailable: true, madeToOrderAvailable: true, videoAvailable: true };
  }
  if (!isMissingColumn(withMedia.error.code)) throw withMedia.error;

  const withAvailability = await table
    .select(`${merchantProductFields},${offerFields},variants,inventory_revision,made_to_order`)
    .eq("store_id", storeId)
    .order("name");
  if (!withAvailability.error) {
    return { items: withAvailability.data, offersAvailable: true, madeToOrderAvailable: true };
  }
  if (!isMissingColumn(withAvailability.error.code)) throw withAvailability.error;

  const current = await table
    .select(`${merchantProductFields},${offerFields},variants,inventory_revision`)
    .eq("store_id", storeId)
    .order("name");
  if (!current.error) return { items: current.data, offersAvailable: true };
  if (!isMissingColumn(current.error.code)) throw current.error;

  const withOffers = await table
    .select(`${merchantProductFields},${offerFields}`)
    .eq("store_id", storeId)
    .order("name");
  if (!withOffers.error) return { items: withOffers.data, offersAvailable: true };
  if (!isMissingColumn(withOffers.error.code)) throw withOffers.error;

  const legacy = await table.select(merchantProductFields).eq("store_id", storeId).order("name");
  if (legacy.error) throw legacy.error;
  return { items: legacy.data, offersAvailable: false };
}

async function readPublicProductFields(withPublishedAt: boolean) {
  const table = storepromoClient().from("storepromo_products");
  const select = (fields: string) => table
    .select(withPublishedAt ? `${fields},published_at` : fields)
    .eq("active", true)
    .order(withPublishedAt ? "published_at" : "name", { ascending: !withPublishedAt, nullsFirst: false })
    .order("id")
    .overrideTypes<Omit<ProductRow, "active">[], { merge: false }>();
  const withMedia = await select(`${productFields},${offerFields},variants,made_to_order,video_path`);
  if (!isMissingColumn(withMedia.error?.code)) return withMedia;

  const withAvailability = await select(`${productFields},${offerFields},variants,made_to_order`);
  if (!isMissingColumn(withAvailability.error?.code)) return withAvailability;

  const current = await select(`${productFields},${offerFields},variants`);
  if (!isMissingColumn(current.error?.code)) return current;

  const withOffers = await select(`${productFields},${offerFields}`);
  if (!isMissingColumn(withOffers.error?.code)) return withOffers;
  return select(productFields);
}

async function readPublicProducts() {
  const current = await readPublicProductFields(true);
  return isMissingColumn(current.error?.code) || current.error?.code === "42501"
    ? readPublicProductFields(false)
    : current;
}

type SellerProfileData = {
  store: Registration | null;
  locationAvailable: boolean;
  photoAvailable: boolean;
};

export const storeAvatarBucket = "storepromo-store-avatars";

function storeAvatarUrl(path: string | null | undefined) {
  return path ? storepromoClient().storage.from(storeAvatarBucket).getPublicUrl(path).data.publicUrl : null;
}

export async function readSellerProfile(): Promise<SellerProfileData> {
  const db = storepromoClient();
  const current = await db.rpc("storepromo_my_store_details").maybeSingle();
  if (current.error && current.error.code !== "PGRST202") throw current.error;
  const locationAvailable = !current.error;
  const result = locationAvailable ? current : await db.rpc("storepromo_my_store").maybeSingle();
  if (result.error) throw result.error;
  const store = result.data;
  if (!store) return { store, locationAvailable, photoAvailable: false };

  const avatar = await db.from("storepromo_stores").select("avatar_path").eq("id", store.id).maybeSingle();
  if (isMissingColumn(avatar.error?.code)) return { store, locationAvailable, photoAvailable: false };
  if (avatar.error) throw avatar.error;
  const path = avatar.data?.avatar_path;
  return {
    store: { ...store, avatar_path: path ?? null, avatar_url: storeAvatarUrl(path) },
    locationAvailable,
    photoAvailable: true,
  };
}

async function readPublicStores() {
  const stores = storepromoClient().from("storepromo_stores");
  const publicFields = (fields: string) => stores.select(fields)
    .eq("status", "approved")
    .order("name")
    .overrideTypes<(Store & { avatar_path?: string | null })[], { merge: false }>();
  const withPhoto = await publicFields(storeFields + "," + storeLocationFields + ",avatar_path");
  if (!isMissingColumn(withPhoto.error?.code)) return withPhoto;

  const current = await publicFields(storeFields + "," + storeLocationFields);
  if (!isMissingColumn(current.error?.code)) return current;

  const photoOnly = await publicFields(storeFields + ",avatar_path");
  return isMissingColumn(photoOnly.error?.code) ? publicFields(storeFields) : photoOnly;
}

export async function readCatalog(): Promise<{ stores: Store[]; products: Product[] }> {
  const db = storepromoClient();
  const [stores, products, promotions, fulfillment] = await Promise.all([
    readPublicStores(),
    readPublicProducts(),
    readDailyPromotions(),
    readProductFulfillment(),
  ]);
  if (stores.error) throw stores.error;
  if (products.error) throw products.error;

  const publicStores = new Set(stores.data.map((store) => store.id));
  return {
    stores: stores.data.map(({ avatar_path, ...store }) => ({ ...store, avatar_url: storeAvatarUrl(avatar_path) })),
    products: products.data
      .filter((product) => publicStores.has(product.store_id))
      .map(({ image_path, ...product }) => ({
        ...product,
        ...promotions.details?.get(product.id),
        fulfillment_mode: fulfillment?.get(product.id) ?? null,
        image_url: image_path
          ? db.storage.from(productPhotoBucket).getPublicUrl(image_path).data.publicUrl
          : null,
      })),
  };
}

export function storeRegion(store: Store) {
  return [store.neighborhood, [store.city, store.state].filter(Boolean).join("/")]
    .filter(Boolean)
    .join(" · ");
}

export const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function searchKey(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").trim();
}

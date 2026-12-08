export const productCategories = {
  gastronomia: "Gastronomia",
  casa: "Casa e presentes",
  turismo: "Turismo e hospedagem",
  experiencias: "Eventos e experiências",
  beleza: "Beleza e bem-estar",
  servicos: "Serviços",
  outros: "Outros",
} as const;

export type ProductCategory = keyof typeof productCategories;

type ProductPricing = {
  price_cents: number;
  sale_price_cents?: number | null;
  stock: number;
  made_to_order?: boolean;
};

export function getProductOffer(product: ProductPricing) {
  const price = product.sale_price_cents;
  if (
    (!product.made_to_order && product.stock <= 0) ||
    price == null ||
    price <= 0 ||
    price >= product.price_cents
  ) {
    return null;
  }
  return {
    price,
    percent: Math.floor(((product.price_cents - price) * 100) / product.price_cents),
  };
}

export type DailyPromotionFields = {
  promotion_date?: string | null;
  promotion_label?: string | null;
};

export const defaultPromotionLabel = "Promoção do dia";
export const promotionLabelLimit = 32;
const promotionCalendar = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function promotionDay(date = new Date()) {
  return promotionCalendar.format(date);
}

export function getDailyPromotionBadge(product: ProductPricing & DailyPromotionFields, day: string) {
  if ((!product.made_to_order && product.stock <= 0) || product.promotion_date !== day) return null;
  return product.promotion_label?.trim() || defaultPromotionLabel;
}

export function parsePrice(value: string) {
  const amount = value.trim().replace(",", ".");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(amount)) return null;
  return Math.round(Number(amount) * 100) || null;
}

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
  promotion_expires_at?: string | null;
};

export function getProductOffer(product: ProductPricing, now = Date.now()) {
  const price = product.sale_price_cents;
  if (
    (!product.made_to_order && product.stock <= 0) ||
    hasPromotionExpired(product, now) ||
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
  promotion_expires_at?: string | null;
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

const promotionDateTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function promotionDeadlineInput(date: Date): string {
  const parts = Object.fromEntries(promotionDateTime.formatToParts(date).map(({ type, value }) => [type, value]));
  return parts["year"] + "-" + parts["month"] + "-" + parts["day"] + "T" + parts["hour"] + ":" + parts["minute"];
}

export function parsePromotionDeadline(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const wallTime = Date.parse(value + ":00Z");
  if (!Number.isFinite(wallTime)) return null;
  const offsetAt = (time: number) => Date.parse(promotionDeadlineInput(new Date(time)) + ":00Z") - time;
  const candidate = wallTime - offsetAt(wallTime);
  const adjusted = new Date(wallTime - offsetAt(candidate));
  return promotionDeadlineInput(adjusted) === value ? adjusted.toISOString() : null;
}

export function nextPromotionDay(now: number) {
  const tomorrow = new Date(promotionDay(new Date(now)) + "T00:00:00Z");
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const date = tomorrow.toISOString().slice(0, 10);
  return parsePromotionDeadline(date + "T00:00") ?? parsePromotionDeadline(date + "T01:00");
}

export function hasPromotionExpired(product: DailyPromotionFields, now = Date.now()) {
  return Boolean(product.promotion_expires_at && Date.parse(product.promotion_expires_at) <= now);
}

export function getDailyPromotionBadge(
  product: ProductPricing & DailyPromotionFields, day: string, now = Date.now(),
) {
  if ((!product.made_to_order && product.stock <= 0) || !product.promotion_date || hasPromotionExpired(product, now)) {
    return null;
  }
  if (product.promotion_expires_at ? product.promotion_date > day : product.promotion_date !== day) return null;
  return product.promotion_label?.trim() || defaultPromotionLabel;
}

export function parsePrice(value: string) {
  const amount = value.trim().replace(",", ".");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(amount)) return null;
  return Math.round(Number(amount) * 100) || null;
}

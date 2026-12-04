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
};

export function getProductOffer(product: ProductPricing) {
  const price = product.sale_price_cents;
  if (product.stock <= 0 || price == null || price <= 0 || price >= product.price_cents)
    return null;
  return {
    price,
    percent: Math.floor(((product.price_cents - price) * 100) / product.price_cents),
  };
}

export function parsePrice(value: string) {
  const amount = value.trim().replace(",", ".");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(amount)) return null;
  return Math.round(Number(amount) * 100) || null;
}

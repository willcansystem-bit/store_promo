import type { Product, Store } from "./storepromo";
import type { ProductCategory } from "./storepromo-offers";

type Candidate = {
  product: Product;
  seller: Store;
  offer: { percent: number } | null;
  promotionBadge: string | null;
};

export function recommendProducts<T extends Candidate>(entries: T[], preferred: ProductCategory | null) {
  const ranked = entries
    .filter(({ product }) => product.made_to_order || product.stock > 0)
    .map((entry) => {
      const category = entry.product.category;
      const matchesPreference = Boolean(category && category === preferred);
      const score = (matchesPreference ? 300 : 0) + (entry.promotionBadge ? 200 : 0)
        + (entry.offer ? 100 + entry.offer.percent : 0);
      return { entry, score };
    })
    .sort((a, b) => b.score - a.score);

  const seenStores = new Set<string>();
  const recommendations = ranked.filter(({ entry }) => {
    if (seenStores.has(entry.seller.id)) return false;
    seenStores.add(entry.seller.id);
    return true;
  });
  return recommendations.slice(0, 3).map(({ entry }) => entry);
}

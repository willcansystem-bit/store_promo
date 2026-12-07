export type LoyaltyRule = { earn_bps: number; revision: number };

export type LoyaltyBalance = {
  store_id: string;
  store_name: string;
  points: number;
  can_redeem: boolean;
};

export type LoyaltyPurchase = {
  discount_cents: number;
  points_credited: number;
  paid_cents: number;
};

export const loyaltyPoints = new Intl.NumberFormat("pt-BR");
const rate = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 2 });

export function formatLoyaltyRate(bps: number) {
  return rate.format(bps / 10000);
}

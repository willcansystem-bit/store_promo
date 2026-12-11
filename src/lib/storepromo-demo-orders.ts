import { z } from "zod";
import { buyerAddressSchema, type FulfillmentMethod } from "./storepromo-order";

export const demoOrdersKey = ["storepromo", "demo-checkout-orders"] as const;
export const demoShippingCents = 990;
export const demoStoreCoupons = ["LOJA10", "FRETEDEMO"] as const;
export const demoPlatformCoupon = "DEMO5";

const fulfillmentSchema = z.enum(["pickup", "delivery"]);

export const pickupDetailsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  date: z.iso.date(),
  time: z.iso.time({ precision: -1 }),
});

const itemSchema = z.object({
  productId: z.string(),
  name: z.string(),
  quantity: z.number().int().positive(),
  fulfillmentMethod: fulfillmentSchema.optional(),
});
const ordersSchema = z
  .object({
    id: z.string(),
    product: z.string(),
    shop: z.string(),
    total: z.number(),
    quantity: z.number(),
    method: z.enum(["Pix", "Cartão"]),
    productId: z.string().optional(),
    fulfillmentMethod: fulfillmentSchema.optional(),
    pickup: pickupDetailsSchema.optional(),
    address: buyerAddressSchema.optional(),
    storeId: z.string().optional(),
    items: itemSchema.array().optional(),
    shipping: z.number().optional(),
    couponDiscount: z.number().optional(),
    pointsUsed: z.number().optional(),
    note: z.string().optional(),
  })
  .array();

export function readDemoOrders() {
  const stored = sessionStorage.getItem("storepromo:demo-orders");
  return stored ? ordersSchema.parse(JSON.parse(stored)) : [];
}

export function saveDemoOrders(newOrders: z.input<typeof ordersSchema>) {
  const orders = ordersSchema.parse([...newOrders, ...readDemoOrders()]);
  sessionStorage.setItem("storepromo:demo-orders", JSON.stringify(orders));
  return orders;
}

type DemoOrder = ReturnType<typeof readDemoOrders>[number];
type DemoCheckoutGroup = {
  storeId: string;
  loyalty: boolean;
  products: number;
  fulfillment: FulfillmentMethod;
  coupon: string;
};

export function demoCheckoutTotals(
  groups: DemoCheckoutGroup[],
  previous: DemoOrder[],
  platformCoupon: string,
  usePoints: boolean,
) {
  let platformCredit = platformCoupon === demoPlatformCoupon ? 500 : 0;
  return groups.map((group) => {
    const delivery = group.fulfillment === "delivery";
    const shipping = delivery ? demoShippingCents : 0;
    const freeShipping = delivery && group.coupon === "FRETEDEMO" ? shipping : 0;
    const storeDiscount = group.coupon === "LOJA10" ? Math.floor(group.products / 10) : 0;
    const discountedProducts = group.products - storeDiscount;
    const platformDiscount = Math.min(discountedProducts, platformCredit);
    platformCredit -= platformDiscount;
    const alreadyUsed = previous.reduce(
      (sum, order) => (order.storeId === group.storeId ? sum + (order.pointsUsed ?? 0) : sum),
      0,
    );
    const pointsBalance = group.loyalty ? Math.max(0, 500 - alreadyUsed) : 0;
    const pointsUsed = usePoints
      ? Math.min(discountedProducts - platformDiscount, pointsBalance)
      : 0;
    const couponDiscount = freeShipping + storeDiscount + platformDiscount;
    return {
      storeId: group.storeId,
      products: group.products,
      shipping,
      couponDiscount,
      pointsBalance,
      pointsUsed,
      total: group.products + shipping - couponDiscount - pointsUsed,
    };
  });
}

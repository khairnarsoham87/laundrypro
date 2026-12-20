import type { Rates, Unit } from "@/db/schema";

export type Line = { unit: Unit; price: number; minQty: number; qty: number };
export type Bill = {
  lines: number[]; itemsTotal: number; expressFee: number; deliveryFee: number; memberDiscount: number;
  couponDiscount: number; pointsUsed: number; pointsDiscount: number; tax: number; roundOff: number; total: number;
};

/** Less than the smallest billable quantity is charged as that quantity. */
export function lineAmount(l: Line) {
  const qty = Math.max(l.qty, l.minQty);
  return l.unit === "kg" ? Math.round((l.price * qty) / 1000) : l.price * qty;
}

const percent = (amount: number, p: number) => Math.round((amount * p) / 100);

/** One place for every bill: the calculator, booking, and the final weight all use this. */
export function priceOrder(input: { lines: Line[]; express: boolean; rates: Rates; points?: number }): Bill {
  const { rates } = input;
  const lines = input.lines.map(lineAmount);
  const itemsTotal = lines.reduce((a, b) => a + b, 0);
  const expressFee = input.express ? percent(itemsTotal, rates.expressPercent) : 0;
  const free = rates.memberFreeDelivery || (rates.freeDeliveryAbove > 0 && itemsTotal >= rates.freeDeliveryAbove);
  const deliveryFee = free ? 0 : rates.deliveryFee;
  const memberDiscount = percent(itemsTotal, rates.memberPercent);

  let couponDiscount = 0;
  if (rates.coupon) {
    const base = itemsTotal - memberDiscount;
    const raw = rates.coupon.kind === "percent" ? percent(base, rates.coupon.value) : rates.coupon.value;
    couponDiscount = Math.min(raw, rates.coupon.maxDiscount ?? raw, base);
  }

  const beforePoints = itemsTotal + expressFee + deliveryFee - memberDiscount - couponDiscount;
  const pointsDiscount = Math.min(Math.max(0, input.points ?? 0) * rates.pointValue, beforePoints);
  const pointsUsed = rates.pointValue > 0 ? Math.ceil(pointsDiscount / rates.pointValue) : 0;

  const taxable = beforePoints - pointsDiscount;
  const tax = percent(taxable, rates.taxRate);
  // Whole rupees, so cash can be paid exactly.
  const total = Math.round((taxable + tax) / 100) * 100;
  return { lines, itemsTotal, expressFee, deliveryFee, memberDiscount, couponDiscount, pointsUsed, pointsDiscount, tax, roundOff: total - taxable - tax, total };
}

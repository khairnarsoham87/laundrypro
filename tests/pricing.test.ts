import { describe, expect, it } from "vitest";
import type { Rates } from "@/db/schema";
import { qtyLabel, rupees } from "@/lib/money";
import { lineAmount, priceOrder } from "@/lib/pricing";

const rates: Rates = { expressPercent: 50, deliveryFee: 4000, freeDeliveryAbove: 50_000, taxRate: 0, pointValue: 100, memberPercent: 0, memberFreeDelivery: false, coupon: null };
const kg = (qty: number, price = 8000) => ({ unit: "kg" as const, price, minQty: 2000, qty });

describe("bill", () => {
  it("charges per kg with a smallest quantity, and per piece", () => {
    expect(lineAmount(kg(3250))).toBe(26_000);
    expect(lineAmount(kg(500))).toBe(16_000);
    expect(lineAmount({ unit: "piece", price: 1500, minQty: 1, qty: 4 })).toBe(6000);
  });
  it("adds the delivery fee below the free limit only", () => {
    expect(priceOrder({ lines: [kg(3000)], express: false, rates }).total).toBe(28_000);
    expect(priceOrder({ lines: [kg(7000)], express: false, rates }).deliveryFee).toBe(0);
  });
  it("applies express, member, coupon, points and tax in that order", () => {
    const b = priceOrder({ lines: [kg(5000)], express: true, points: 30, rates: { ...rates, taxRate: 18, memberPercent: 10, coupon: { kind: "percent", value: 20, maxDiscount: 5000 } } });
    expect(b).toMatchObject({ itemsTotal: 40_000, expressFee: 20_000, deliveryFee: 4000, memberDiscount: 4000, couponDiscount: 5000, pointsUsed: 30, pointsDiscount: 3000 });
    expect(b.tax).toBe(9360); // 18% of 520.00
    expect(b.total).toBe(61_400);
    expect(b.roundOff).toBe(b.total - 52_000 - b.tax);
  });
  it("never goes below zero, and uses only the points it needs", () => {
    const b = priceOrder({ lines: [kg(2000)], express: false, points: 9999, rates: { ...rates, coupon: { kind: "flat", value: 900_000, maxDiscount: null } } });
    expect(b.couponDiscount).toBe(16_000);
    expect(b.pointsUsed).toBe(40);
    expect(b.total).toBe(0);
  });
  it("writes rupees and weights the Indian way", () => {
    expect(rupees(12_345_600)).toBe("₹1,23,456");
    expect(rupees(1050)).toBe("₹10.50");
    expect(qtyLabel(2500, "kg")).toBe("2.5 kg");
    expect(qtyLabel(1, "piece")).toBe("1 piece");
  });
});

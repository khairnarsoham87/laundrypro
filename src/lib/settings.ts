import { z } from "zod";

export const settingsSchema = z.object({
  businessName: z.string().trim().min(2, "Enter the business name").max(60).default("LaundryPro"),
  tagline: z.string().trim().max(120).default("Fresh clothes, back at your door"),
  phone: z.string().trim().max(20).default(""),
  email: z.string().trim().max(120).default(""),
  address: z.string().trim().max(240).default(""),
  gstin: z.string().trim().max(20).default(""),
  upiId: z.string().trim().max(80).refine((v) => v === "" || /^[\w.\-]{2,}@[a-zA-Z][\w.]{1,}$/.test(v), "That UPI ID does not look right").default(""),
  taxRate: z.number().int().min(0).max(28).default(0),
  deliveryFee: z.number().int().min(0).max(100_000).default(4000),
  freeDeliveryAbove: z.number().int().min(0).max(10_000_000).default(50_000),
  expressPercent: z.number().int().min(0).max(200).default(50),
  pointsPer100: z.number().int().min(0).max(100).default(2),
  pointValue: z.number().int().min(0).max(1000).default(100),
  referralPoints: z.number().int().min(0).max(5000).default(50),
  autoAssign: z.boolean().default(true),
  slots: z.array(z.string().regex(/^\d{2}-\d{2}$/)).min(1, "Keep at least one time slot").default(["08-11", "11-14", "14-17", "17-20"]),
  closedDays: z.array(z.number().int().min(0).max(6)).max(6, "Stay open at least one day").default([]),
  pincodes: z.array(z.string().regex(/^\d{6}$/, "A pincode has 6 digits")).default([]),
});
export type Settings = z.infer<typeof settingsSchema>;

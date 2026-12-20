import {
  bigint, boolean, customType, date, index, integer, jsonb, pgSchema, text, timestamp, uniqueIndex, primaryKey,
} from "drizzle-orm/pg-core";

/** Own schema, not `public`, so a hosted database never exposes these tables through a public API. */
export const laundry = pgSchema("laundry");

const bytea = customType<{ data: Buffer; driverData: Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (v) => Buffer.from(v),
});

const id = () => integer("id").primaryKey().generatedAlwaysAsIdentity();
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const at = (name: string) => timestamp(name, { withTimezone: true });

export const users = laundry.table("users", {
  id: id(),
  role: text("role").$type<Role>().notNull(),
  name: text("name").notNull(),
  phone: text("phone").notNull().unique(),
  email: text("email"),
  passwordHash: text("password_hash").notNull(),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  active: boolean("active").notNull().default(true),
  demo: boolean("demo").notNull().default(false),
  referralCode: text("referral_code").notNull().unique(),
  referredBy: integer("referred_by"),
  points: integer("points").notNull().default(0),
  createdAt: created(),
});
export type Role = "owner" | "customer" | "delivery";

export const sessions = laundry.table("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: at("expires_at").notNull(),
  createdAt: created(),
});

export const loginAttempts = laundry.table("login_attempts", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: at("reset_at").notNull(),
});

export const staff = laundry.table("staff", {
  userId: integer("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  vehicle: text("vehicle").notNull().default(""),
  area: text("area").notNull().default(""),
  perTrip: integer("per_trip").notNull().default(3000),
  available: boolean("available").notNull().default(true),
});

export const addresses = laundry.table("addresses", {
  id: id(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  line1: text("line1").notNull(),
  landmark: text("landmark").notNull().default(""),
  city: text("city").notNull(),
  pincode: text("pincode").notNull(),
  lat: text("lat"),
  lng: text("lng"),
  isDefault: boolean("is_default").notNull().default(false),
  archived: boolean("archived").notNull().default(false),
});
export type AddressSnap = {
  label: string; line1: string; landmark: string; city: string; pincode: string; lat: string | null; lng: string | null;
};

export const categories = laundry.table("categories", {
  id: id(),
  name: text("name").notNull(),
  icon: text("icon").notNull().default("wash"),
  sort: integer("sort").notNull().default(0),
});

export const services = laundry.table("services", {
  id: id(),
  categoryId: integer("category_id").notNull().references(() => categories.id),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  unit: text("unit").$type<Unit>().notNull(),
  price: integer("price").notNull(),
  /** Smallest billable quantity: grams for kg services, pieces otherwise. */
  minQty: integer("min_qty").notNull().default(1),
  hours: integer("hours").notNull().default(48),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});
export type Unit = "kg" | "piece";

export const orders = laundry.table("orders", {
  id: id(),
  number: text("number").notNull().unique(),
  /** Sent by the booking screen, so a double tap cannot make two orders. */
  requestKey: text("request_key").notNull().unique(),
  customerId: integer("customer_id").notNull().references(() => users.id),
  status: text("status").$type<OrderStatus>().notNull().default("placed"),
  address: jsonb("address").$type<AddressSnap>().notNull(),
  pickupDate: date("pickup_date").notNull(),
  pickupSlot: text("pickup_slot").notNull(),
  deliveryDate: date("delivery_date").notNull(),
  deliverySlot: text("delivery_slot").notNull(),
  express: boolean("express").notNull().default(false),
  notes: text("notes").notNull().default(""),
  payMethod: text("pay_method").$type<PayMethod>().notNull(),
  couponId: integer("coupon_id"),
  couponCode: text("coupon_code"),
  itemsTotal: integer("items_total").notNull(),
  expressFee: integer("express_fee").notNull().default(0),
  deliveryFee: integer("delivery_fee").notNull().default(0),
  memberDiscount: integer("member_discount").notNull().default(0),
  couponDiscount: integer("coupon_discount").notNull().default(0),
  pointsUsed: integer("points_used").notNull().default(0),
  pointsDiscount: integer("points_discount").notNull().default(0),
  /** The charges that applied on the day of booking. A later change in settings never alters an old bill. */
  rates: jsonb("rates").$type<Rates>().notNull(),
  tax: integer("tax").notNull().default(0),
  total: integer("total").notNull(),
  paid: integer("paid").notNull().default(0),
  weighed: boolean("weighed").notNull().default(false),
  otp: text("otp").notNull(),
  otpTries: integer("otp_tries").notNull().default(0),
  cancelReason: text("cancel_reason"),
  pointsEarned: integer("points_earned").notNull().default(0),
  deliveredAt: at("delivered_at"),
  completedAt: at("completed_at"),
  createdAt: created(),
}, (t) => [index("orders_customer").on(t.customerId), index("orders_status").on(t.status), index("orders_created").on(t.createdAt)]);
export type OrderStatus =
  | "placed" | "pickup_assigned" | "picked_up" | "processing" | "ready"
  | "delivery_assigned" | "out_for_delivery" | "delivered" | "completed" | "cancelled";
export type Rates = {
  expressPercent: number; deliveryFee: number; freeDeliveryAbove: number; taxRate: number; pointValue: number;
  memberPercent: number; memberFreeDelivery: boolean;
  coupon: { kind: "percent" | "flat"; value: number; maxDiscount: number | null } | null;
};
export type PayMethod = "cash" | "upi" | "online";

export const orderItems = laundry.table("order_items", {
  id: id(),
  orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  serviceId: integer("service_id").notNull().references(() => services.id),
  name: text("name").notNull(),
  unit: text("unit").$type<Unit>().notNull(),
  price: integer("price").notNull(),
  minQty: integer("min_qty").notNull().default(1),
  /** Grams for kg, pieces otherwise. */
  qty: integer("qty").notNull(),
  actualQty: integer("actual_qty"),
  amount: integer("amount").notNull(),
}, (t) => [index("items_order").on(t.orderId)]);

export const orderEvents = laundry.table("order_events", {
  id: id(),
  orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  status: text("status").$type<OrderStatus>(),
  note: text("note").notNull(),
  actorId: integer("actor_id"),
  createdAt: created(),
}, (t) => [index("events_order").on(t.orderId)]);

export const tasks = laundry.table("tasks", {
  id: id(),
  orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  kind: text("kind").$type<TaskKind>().notNull(),
  staffId: integer("staff_id").notNull().references(() => users.id),
  status: text("status").$type<TaskStatus>().notNull().default("assigned"),
  reason: text("reason"),
  cash: integer("cash").notNull().default(0),
  earning: integer("earning").notNull().default(0),
  /** Where the delivery person is during a trip. Cleared when the trip ends. */
  lat: text("lat"),
  lng: text("lng"),
  locatedAt: at("located_at"),
  acceptedAt: at("accepted_at"),
  doneAt: at("done_at"),
  createdAt: created(),
}, (t) => [index("tasks_staff").on(t.staffId, t.status), index("tasks_order").on(t.orderId)]);
export type TaskKind = "pickup" | "delivery";
export type TaskStatus = "assigned" | "accepted" | "on_way" | "done" | "rejected" | "cancelled";

export const photos = laundry.table("photos", {
  id: id(),
  orderId: integer("order_id").references(() => orders.id, { onDelete: "cascade" }),
  kind: text("kind").$type<"pickup" | "delivery" | "payment">().notNull(),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  uploadedBy: integer("uploaded_by").notNull(),
  createdAt: created(),
}, (t) => [index("photos_order").on(t.orderId)]);

export const payments = laundry.table("payments", {
  id: id(),
  orderId: integer("order_id").references(() => orders.id),
  membershipId: integer("membership_id"),
  customerId: integer("customer_id").notNull().references(() => users.id),
  kind: text("kind").$type<"payment" | "refund">().notNull().default("payment"),
  method: text("method").$type<PayMethod>().notNull(),
  amount: integer("amount").notNull(),
  status: text("status").$type<"submitted" | "verified" | "rejected">().notNull(),
  reference: text("reference"),
  note: text("note").notNull().default(""),
  collectedBy: integer("collected_by"),
  verifiedBy: integer("verified_by"),
  createdAt: created(),
}, (t) => [index("payments_order").on(t.orderId), index("payments_created").on(t.createdAt), uniqueIndex("payments_reference").on(t.method, t.reference)]);

/** Cash handed over by delivery staff, and earnings paid out to them. */
export const staffLedger = laundry.table("staff_ledger", {
  id: id(),
  staffId: integer("staff_id").notNull().references(() => users.id),
  kind: text("kind").$type<"handover" | "payout">().notNull(),
  amount: integer("amount").notNull(),
  note: text("note").notNull().default(""),
  recordedBy: integer("recorded_by").notNull(),
  createdAt: created(),
});

export const expenses = laundry.table("expenses", {
  id: id(),
  category: text("category").notNull(),
  amount: integer("amount").notNull(),
  spentOn: date("spent_on").notNull(),
  note: text("note").notNull().default(""),
  createdAt: created(),
});

export const coupons = laundry.table("coupons", {
  id: id(),
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  kind: text("kind").$type<"percent" | "flat">().notNull(),
  /** Percent as a whole number, or paise. */
  value: integer("value").notNull(),
  minOrder: integer("min_order").notNull().default(0),
  maxDiscount: integer("max_discount"),
  startsOn: date("starts_on").notNull(),
  endsOn: date("ends_on").notNull(),
  usageLimit: integer("usage_limit"),
  perCustomer: integer("per_customer").notNull().default(1),
  firstOrderOnly: boolean("first_order_only").notNull().default(false),
  used: integer("used").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: created(),
});

export const reviews = laundry.table("reviews", {
  orderId: integer("order_id").primaryKey().references(() => orders.id, { onDelete: "cascade" }),
  customerId: integer("customer_id").notNull().references(() => users.id),
  staffId: integer("staff_id"),
  rating: integer("rating").notNull(),
  staffRating: integer("staff_rating"),
  comment: text("comment").notNull().default(""),
  reply: text("reply"),
  visible: boolean("visible").notNull().default(true),
  createdAt: created(),
});

export const pointsLedger = laundry.table("points_ledger", {
  id: id(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  orderId: integer("order_id"),
  delta: integer("delta").notNull(),
  reason: text("reason").notNull(),
  createdAt: created(),
}, (t) => [index("points_user").on(t.userId)]);

export const plans = laundry.table("plans", {
  id: id(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  price: integer("price").notNull(),
  days: integer("days").notNull(),
  discountPercent: integer("discount_percent").notNull().default(0),
  freeDelivery: boolean("free_delivery").notNull().default(false),
  pointsTimes: integer("points_times").notNull().default(1),
  active: boolean("active").notNull().default(true),
});

export const memberships = laundry.table("memberships", {
  id: id(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  planId: integer("plan_id").notNull().references(() => plans.id),
  status: text("status").$type<"pending" | "active" | "rejected" | "ended">().notNull().default("pending"),
  startsAt: at("starts_at"),
  endsAt: at("ends_at"),
  createdAt: created(),
}, (t) => [index("memberships_user").on(t.userId)]);

export const notifications = laundry.table("notifications", {
  id: id(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body").notNull(),
  url: text("url").notNull(),
  readAt: at("read_at"),
  createdAt: created(),
}, (t) => [index("notifications_user").on(t.userId, t.readAt)]);

export const pushSubscriptions = laundry.table("push_subscriptions", {
  endpoint: text("endpoint").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: created(),
});

export const activity = laundry.table("activity", {
  id: id(),
  actorId: integer("actor_id"),
  actorName: text("actor_name").notNull(),
  action: text("action").notNull(),
  detail: text("detail").notNull().default(""),
  url: text("url"),
  createdAt: created(),
}, (t) => [index("activity_created").on(t.createdAt)]);

export const tickets = laundry.table("tickets", {
  id: id(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  orderId: integer("order_id"),
  subject: text("subject").notNull(),
  status: text("status").$type<"open" | "answered" | "closed">().notNull().default("open"),
  updatedAt: at("updated_at").notNull().defaultNow(),
  createdAt: created(),
});

export const ticketMessages = laundry.table("ticket_messages", {
  id: id(),
  ticketId: integer("ticket_id").notNull().references(() => tickets.id, { onDelete: "cascade" }),
  senderId: integer("sender_id").notNull().references(() => users.id),
  body: text("body").notNull(),
  createdAt: created(),
});

export const settings = laundry.table("settings", {
  id: integer("id").primaryKey(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull(),
});

export const counters = laundry.table("counters", {
  name: text("name").notNull(),
  scope: text("scope").notNull(),
  value: bigint("value", { mode: "number" }).notNull().default(0),
}, (t) => [primaryKey({ columns: [t.name, t.scope] })]);

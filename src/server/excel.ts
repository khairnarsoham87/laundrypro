import { and, asc, eq, gte, lt, lte } from "drizzle-orm";
import ExcelJS from "exceljs";
import type { DB } from "@/db";
import { expenses, orders, payments, users } from "@/db/schema";
import { addDays, dayStart, today } from "@/lib/dates";
import { STATUS } from "@/lib/status";
import { report, type Range } from "./reports";

const MONEY = '"₹"#,##0.00';
/** The owner's books for a period. Amounts are real numbers, so sums and filters work in Excel. */
export async function reportExcel(db: DB, range: Range, business: string): Promise<ArrayBuffer> {
  const from = dayStart(range.from), to = dayStart(addDays(range.to, 1));
  const [r, orderRows, payRows, spent] = await Promise.all([
    report(db, range),
    db.select({ o: orders, name: users.name, phone: users.phone }).from(orders).innerJoin(users, eq(users.id, orders.customerId)).where(and(gte(orders.createdAt, from), lt(orders.createdAt, to))).orderBy(asc(orders.id)),
    db.select({ p: payments, name: users.name, number: orders.number }).from(payments).innerJoin(users, eq(users.id, payments.customerId)).leftJoin(orders, eq(orders.id, payments.orderId)).where(and(eq(payments.status, "verified"), gte(payments.createdAt, from), lt(payments.createdAt, to))).orderBy(asc(payments.id)),
    db.select().from(expenses).where(and(gte(expenses.spentOn, range.from), lte(expenses.spentOn, range.to))).orderBy(asc(expenses.spentOn)),
  ]);
  const book = new ExcelJS.Workbook();
  book.creator = business;
  type Col = [title: string, width: number, kind?: "money" | "date"];
  const sheet = (name: string, cols: Col[], rows: (string | number | Date | null)[][]) => {
    const s = book.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
    s.columns = cols.map(([header, width, kind]) => ({ header, width, style: kind === "money" ? { numFmt: MONEY } : kind === "date" ? { numFmt: "dd-mmm-yyyy" } : {} }));
    s.addRows(rows);
    const head = s.getRow(1);
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A35A3" } };
    if (rows.length) s.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: cols.length } };
  };
  const rs = (paise: number) => paise / 100;
  const day = (d: string | Date) => new Date(`${typeof d === "string" ? d : today(d)}T00:00:00Z`);

  sheet("Summary", [["Measure", 30], ["This period", 18], ["Period before", 18]], [
    ["From", range.from, addDays(range.from, -r.series.length)], ["To", range.to, addDays(range.from, -1)], ["Money collected (₹)", rs(r.now.revenue), rs(r.previous.revenue)], ["Expenses (₹)", rs(r.now.expenses), rs(r.previous.expenses)],
    ["Profit (₹)", rs(r.now.revenue - r.now.expenses), rs(r.previous.revenue - r.previous.expenses)], ["New orders", r.now.orders, r.previous.orders], ["Completed orders", r.now.completed, r.previous.completed], ["Cancelled orders", r.now.cancelled, r.previous.cancelled], ["GST on completed orders (₹)", rs(r.tax), null],
  ]);
  sheet("Orders", [["Order", 18], ["Booked", 14, "date"], ["Customer", 24], ["Mobile", 14], ["Pincode", 10], ["Status", 22], ["Pickup", 14, "date"], ["Delivery", 14, "date"], ["Clothes", 12, "money"], ["Express", 12, "money"], ["Delivery fee", 12, "money"], ["Discounts", 12, "money"], ["GST", 12, "money"], ["Total", 12, "money"], ["Paid", 12, "money"]],
    orderRows.map(({ o, name, phone }) => [o.number, day(o.createdAt), name, phone, o.address.pincode, STATUS[o.status].label, day(o.pickupDate), day(o.deliveryDate), rs(o.itemsTotal), rs(o.expressFee), rs(o.deliveryFee), rs(o.memberDiscount + o.couponDiscount + o.pointsDiscount), rs(o.tax), rs(o.total), rs(o.paid)]));
  sheet("Payments", [["Date", 14, "date"], ["Customer", 24], ["For", 20], ["Type", 12], ["Method", 12], ["Reference", 22], ["Amount", 14, "money"]],
    payRows.map(({ p, name, number }) => [day(p.createdAt), name, number ?? "Membership plan", p.kind === "refund" ? "Refund" : "Payment", p.method, p.reference, rs(p.kind === "refund" ? -p.amount : p.amount)]));
  sheet("Expenses", [["Date", 14, "date"], ["Type", 28], ["Note", 36], ["Amount", 14, "money"]], spent.map((e) => [day(e.spentOn), e.category, e.note, rs(e.amount)]));
  sheet("Services", [["Service", 32], ["Orders", 10], ["Quantity", 12], ["Unit", 10], ["Value", 14, "money"]], r.top.map((t) => [t.name, t.orders, t.unit === "kg" ? t.qty / 1000 : t.qty, t.unit, rs(t.amount)]));
  sheet("Staff", [["Name", 24], ["Trips", 10], ["Average minutes", 16], ["Rating", 10], ["Earned", 14, "money"]], r.team.map((t) => [t.name, t.trips, t.minutes === null ? null : Math.round(t.minutes), t.rating === null ? null : +t.rating.toFixed(1), rs(t.earned)]));
  return book.xlsx.writeBuffer() as Promise<ArrayBuffer>;
}

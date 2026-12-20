import "server-only";
import path from "node:path";
import PDFDocument from "pdfkit";
import { fmtDate } from "@/lib/dates";
import { qtyLabel, rupees } from "@/lib/money";
import type { Settings } from "@/lib/settings";
import { payState } from "@/lib/status";
import type { FullOrder } from "./read";

const FONTS = path.join(process.cwd(), "node_modules", "@expo-google-fonts", "anek-latin");
const INK = "#0f1d45", SOFT = "#4d5b84", LINE = "#d6dff0", NEEL = "#1a35a3", STITCH = "#e39a26";
const METHOD = { cash: "Cash", upi: "UPI", online: "Online" };

export async function invoicePdf(f: FullOrder, s: Settings): Promise<Buffer> {
  const { order: o, customer } = f;
  const font = path.join(FONTS, "400Regular", "AnekLatin_400Regular.ttf");
  const doc = new PDFDocument({ size: "A4", margin: 48, font, info: { Title: `${o.weighed ? "Invoice" : "Estimate"} ${o.number}`, Author: s.businessName } });
  const parts: Buffer[] = [];
  const finished = new Promise<Buffer>((ok, fail) => { doc.on("data", (d: Buffer) => parts.push(d)); doc.on("end", () => ok(Buffer.concat(parts))); doc.on("error", fail); });
  doc.registerFont("r", font).registerFont("b", path.join(FONTS, "600SemiBold", "AnekLatin_600SemiBold.ttf"));
  const L = 48, R = 547, W = R - L;

  doc.rect(0, 0, 595, 118).fill(NEEL);
  doc.moveTo(L, 104).lineTo(R, 104).dash(6, { space: 4 }).lineWidth(1.2).stroke(STITCH).undash();
  doc.fillColor("#fff").font("b").fontSize(22).text(s.businessName, L, 32, { width: 300, height: 28, ellipsis: true });
  doc.font("r").fontSize(10).text([s.address, [s.phone, s.email].filter(Boolean).join("  ")].filter(Boolean).join("\n"), L, 62, { width: 320, height: 38, ellipsis: true });
  doc.font("b").fontSize(18).text(o.status === "cancelled" ? "Cancelled order" : o.weighed ? "Invoice" : "Estimate", 340, 34, { width: R - 340, align: "right" });
  doc.font("r").fontSize(10).text(`${o.number}\n${fmtDate(o.deliveredAt ?? o.createdAt)}${s.gstin ? `\nGSTIN ${s.gstin}` : ""}`, 340, 58, { width: R - 340, align: "right" });

  doc.fillColor(SOFT).fontSize(10).text("Bill to", L, 142);
  doc.fillColor(INK).font("b").fontSize(12).text(customer.name, L, 156, { width: 300 });
  doc.font("r").fontSize(10).text(`${o.address.line1}${o.address.landmark ? `, ${o.address.landmark}` : ""}\n${o.address.city} ${o.address.pincode}\n${customer.phone}`, { width: 300 });

  let y = Math.max(doc.y + 22, 226);
  const X = { item: L, qty: 290, rate: 380, sum: 460 };
  const row = (a: string, b: string, c: string, d: string, bold = false) => {
    doc.font(bold ? "b" : "r").fontSize(10.5);
    const h = doc.heightOfString(a, { width: 230 });
    if (y + h > 760) { doc.addPage(); y = 60; }
    doc.text(a, X.item, y, { width: 230 }).text(b, X.qty, y, { width: 82, align: "right" }).text(c, X.rate, y, { width: 72, align: "right" }).text(d, X.sum, y, { width: R - X.sum, align: "right" });
    y += h + 7;
    doc.moveTo(L, y).lineTo(R, y).lineWidth(0.6).stroke(LINE);
    y += 8;
  };
  doc.fillColor(SOFT);
  row("Service", "Quantity", "Rate", "Amount");
  doc.fillColor(INK);
  for (const i of f.items) {
    const qty = i.actualQty ?? i.qty;
    const least = qty > 0 && qty < i.minQty;
    row(least ? `${i.name} (smallest load ${qtyLabel(i.minQty, i.unit)})` : i.name, qty ? qtyLabel(qty, i.unit) : "Not given", rupees(i.price), rupees(i.amount));
  }

  const gross = o.itemsTotal + o.expressFee + o.deliveryFee - o.memberDiscount - o.couponDiscount - o.pointsDiscount;
  const { due, refund } = payState(o);
  const sums: [string, string, boolean?][] = [["Clothes", rupees(o.itemsTotal)]];
  if (o.expressFee) sums.push([`Express, ${o.rates.expressPercent}%`, rupees(o.expressFee)]);
  sums.push(["Pickup and delivery", o.deliveryFee ? rupees(o.deliveryFee) : "Free"]);
  if (o.memberDiscount) sums.push(["Membership discount", `-${rupees(o.memberDiscount)}`]);
  if (o.couponDiscount) sums.push([`Coupon ${o.couponCode ?? ""}`, `-${rupees(o.couponDiscount)}`]);
  if (o.pointsDiscount) sums.push([`${o.pointsUsed} points`, `-${rupees(o.pointsDiscount)}`]);
  if (o.tax) sums.push([`GST ${o.rates.taxRate}% on ${rupees(gross)}`, rupees(o.tax)]);
  const off = o.total - gross - o.tax;
  if (off) sums.push(["Round off", `${off < 0 ? "-" : ""}${rupees(Math.abs(off))}`]);
  sums.push(["Total", rupees(o.total), true]);
  for (const p of f.payments.filter((x) => x.status === "verified")) sums.push([`${p.kind === "refund" ? "Refund" : "Paid"}, ${METHOD[p.method]}, ${fmtDate(p.createdAt)}`, `${p.kind === "refund" ? "-" : ""}${rupees(p.amount)}`]);
  sums.push(refund ? ["Refund due", rupees(refund), true] : ["Still to pay", rupees(due), true]);
  if (y + sums.length * 18 > 770) { doc.addPage(); y = 60; }
  y += 6;
  for (const [k, v, bold] of sums) {
    doc.font(bold ? "b" : "r").fontSize(bold ? 12.5 : 10.5).fillColor(bold ? INK : SOFT).text(k, 250, y, { width: 200 }).fillColor(INK).text(v, X.sum, y, { width: R - X.sum, align: "right" });
    y += bold ? 22 : 18;
  }
  doc.font("r").fontSize(10).fillColor(SOFT).text(o.weighed ? `Thank you for choosing ${s.businessName}.` : "This is an estimate. The weight at pickup sets the final bill.", L, Math.min(y + 24, 780), { width: W });
  doc.end();
  return finished;
}

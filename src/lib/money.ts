/** Money is held in paise. */
export function rupees(paise: number) {
  const whole = paise % 100 === 0;
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(paise / 100);
}
export function shortRupees(paise: number) {
  const r = paise / 100;
  if (Math.abs(r) >= 1e7) return `₹${+(r / 1e7).toFixed(1)}Cr`;
  if (Math.abs(r) >= 1e5) return `₹${+(r / 1e5).toFixed(1)}L`;
  if (Math.abs(r) >= 1e3) return `₹${+(r / 1e3).toFixed(1)}k`;
  return `₹${Math.round(r)}`;
}
export const toPaise = (r: number) => Math.round(r * 100);

/** Quantity is grams for kg services and whole pieces otherwise. */
export function qtyLabel(qty: number, unit: "kg" | "piece") {
  return unit === "kg" ? `${+(qty / 1000).toFixed(2)} kg` : `${qty} ${qty === 1 ? "piece" : "pieces"}`;
}

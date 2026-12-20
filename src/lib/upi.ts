import "server-only";
import QRCode from "qrcode";

type Pay = { upiId: string; name: string; amount: number; note: string };
/** Opens any UPI app with the amount already filled in. */
export const upiLink = (p: Pay) => `upi://pay?pa=${encodeURIComponent(p.upiId)}&pn=${encodeURIComponent(p.name)}&am=${(p.amount / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(p.note)}`;
export const upiQr = (p: Pay) => QRCode.toDataURL(upiLink(p), { margin: 1, width: 392, color: { dark: "#0f1d45", light: "#ffffff" } });

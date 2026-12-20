const ZONE = "Asia/Kolkata";
const OFFSET = "+05:30";

const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const hour = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", hourCycle: "h23" });

/** The date in India as YYYY-MM-DD, whatever the server's own clock zone is. */
export const today = (now = new Date()) => ymd.format(now);
export const hourNow = (now = new Date()) => Number(hour.format(now));

export function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
export const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && addDays(v, 0) === v;

/** The instant an India date begins. */
export const dayStart = (day: string) => new Date(`${day}T00:00:00${OFFSET}`);
export const monthStart = (day = today()) => `${day.slice(0, 7)}-01`;

export function fmtDay(day: string, long = false) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: long ? "long" : "short", ...(long ? { year: "numeric" } : {}) })
    .format(new Date(`${day}T00:00:00Z`));
}
export const fmtDate = (d: Date) => new Intl.DateTimeFormat("en-IN", { timeZone: ZONE, day: "numeric", month: "short", year: "numeric" }).format(d);
export const fmtTime = (d: Date) => new Intl.DateTimeFormat("en-IN", { timeZone: ZONE, hour: "numeric", minute: "2-digit" }).format(d);
export const fmtStamp = (d: Date) => `${new Intl.DateTimeFormat("en-IN", { timeZone: ZONE, day: "numeric", month: "short" }).format(d)}, ${fmtTime(d)}`;

/** "08-11" becomes "8 am to 11 am". */
export function slotLabel(slot: string) {
  const h = (v: string) => { const n = Number(v); return `${n % 12 || 12} ${n < 12 || n === 24 ? "am" : "pm"}`; };
  const [a, b] = slot.split("-");
  return `${h(a)} to ${h(b)}`;
}
/** A slot today can be booked until it begins. */
export const slotOpen = (day: string, slot: string, now = new Date()) =>
  day > today(now) || (day === today(now) && hourNow(now) < Number(slot.split("-")[0]));

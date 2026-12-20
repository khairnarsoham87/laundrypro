import { photos } from "@/db/schema";
import { UserError, type Ctx } from "./ctx";

const MAX = 900_000;
const kinds: [string, (b: Buffer) => boolean][] = [
  ["image/jpeg", (b) => b[0] === 0xff && b[1] === 0xd8],
  ["image/png", (b) => b.subarray(0, 4).toString("hex") === "89504e47"],
  ["image/webp", (b) => b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP"],
];
/** Takes the data URL made by the photo button. The real file type is read from the bytes, not from the label. */
export async function savePhoto(ctx: Ctx, dataUrl: string, kind: "pickup" | "delivery" | "payment", orderId?: number) {
  const data = Buffer.from(dataUrl.split(",")[1] ?? "", "base64");
  const mime = kinds.find(([, is]) => is(data))?.[0];
  if (!mime) throw new UserError("That file is not a photo. Use a JPG, PNG or WebP picture.");
  if (data.length > MAX) throw new UserError("That photo is too large. Take it again or choose a smaller one.");
  const [row] = await ctx.db.insert(photos).values({ orderId, kind, mime, data, uploadedBy: ctx.actor.id }).returning({ id: photos.id });
  return row.id;
}
